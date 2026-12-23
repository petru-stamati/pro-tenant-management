import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { PermissionsService } from '../common/permissions.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ApartmentInvoicesService } from '../apartment-invoices/apartment-invoices.service';
import { StorageService } from './storage.service';
import { AuthenticatedUser } from '../common/types/authenticated-user';
import { paginate, skipTake } from '../common/pagination';
import { CreateUploadUrlDto } from './dto/create-upload-url.dto';
import { ListDocumentsDto } from './dto/list-documents.dto';
import { AssignInvoiceDto } from './dto/assign-invoice.dto';
import { UpdateDocumentDto } from './dto/update-document.dto';
import { makeThumbnail, thumbnailKey } from './thumbnail';

@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionsService,
    private readonly storage: StorageService,
    private readonly notifications: NotificationsService,
    private readonly apartmentInvoices: ApartmentInvoicesService,
  ) {}

  async list(user: AuthenticatedUser, query: ListDocumentsDto) {
    const {
      page,
      pageSize,
      apartmentId,
      leaseId,
      category,
      utilityRecordId,
      apartmentInvoiceId,
      paymentConfirmationId,
      taskId,
      unassigned,
    } = query;
    const filters = {
      ...(apartmentId ? { apartmentId } : {}),
      ...(unassigned ? { apartmentId: null } : {}),
      ...(leaseId ? { leaseId } : {}),
      ...(category ? { category: category as never } : {}),
      ...(utilityRecordId ? { utilityRecordId } : {}),
      ...(apartmentInvoiceId ? { apartmentInvoiceId } : {}),
      ...(paymentConfirmationId ? { paymentConfirmationId } : {}),
      ...(taskId ? { taskId } : {}),
    };

    if (user.roleKey === 'TENANT') {
      const where = { ...filters, lease: { tenantId: user.tenantId ?? '__none__' } };
      const [data, total] = await Promise.all([
        this.prisma.client.document.findMany({
          where,
          include: { apartment: true, utilityRecord: true },
          orderBy: { createdAt: 'desc' },
          ...skipTake(page, pageSize),
        }),
        this.prisma.client.document.count({ where }),
      ]);
      return paginate(data, total, page, pageSize);
    }

    const allowedOwnerIds = await this.permissions.resolveAllowedOwnerIds(user);
    const scoped = this.prisma.forOwnerScope(allowedOwnerIds);
    const [data, total] = await Promise.all([
      scoped.document.findMany({
        where: filters,
        include: { apartment: true, utilityRecord: true },
        orderBy: { createdAt: 'desc' },
        ...skipTake(page, pageSize),
      }),
      scoped.document.count({ where: filters }),
    ]);
    return paginate(data, total, page, pageSize);
  }

  async createUploadUrl(dto: CreateUploadUrlDto, uploadedBy: AuthenticatedUser) {
    let { ownerId, apartmentId } = await this.resolveOwnerAndApartmentId(dto);

    // The Owner's bulk "upload this month's invoices" flow — no apartment
    // chosen yet, just a billing month. `ownerId` here is the caller's own
    // (never client-supplied), so this can't be used to upload into another
    // owner's unassigned pool.
    const isUnassignedOwnerInvoice =
      !ownerId && uploadedBy.roleKey === 'OWNER' && dto.category === 'INVOICE' && !!dto.periodMonth;
    if (isUnassignedOwnerInvoice) {
      ownerId = uploadedBy.ownerId ?? undefined;
    }

    if (!ownerId) {
      throw new BadRequestException(
        'Attach the document to an apartment, lease, utility record, invoice, payment confirmation, task, or maintenance request',
      );
    }

    await this.assertOwnerAccess(uploadedBy, ownerId);
    const s3Key = `${dto.category.toLowerCase()}/${randomBytes(8).toString('hex')}-${sanitize(dto.fileName)}`;

    const document = await this.prisma.client.document.create({
      data: {
        category: dto.category,
        ownerId,
        // Resolved transitively when only apartmentInvoiceId/paymentConfirmationId/etc
        // was given, so apartment-scoped filtering (Documents tab) still finds it —
        // otherwise every invoice/receipt upload would have a NULL apartmentId.
        apartmentId,
        leaseId: dto.leaseId,
        maintenanceRequestId: dto.maintenanceRequestId,
        utilityRecordId: dto.utilityRecordId,
        apartmentInvoiceId: dto.apartmentInvoiceId,
        paymentConfirmationId: dto.paymentConfirmationId,
        taskId: dto.taskId,
        periodMonth: dto.periodMonth ? new Date(`${dto.periodMonth}-01`) : undefined,
        fileName: dto.fileName,
        mimeType: dto.mimeType,
        sizeBytes: dto.sizeBytes,
        s3Key,
        uploadedById: uploadedBy.id,
      },
    });

    if (isUnassignedOwnerInvoice) {
      await this.notifications.notifyRole(
        ownerId,
        'ADMIN',
        'INVOICES_PENDING_ASSIGNMENT',
        'New invoice uploaded — needs assigning',
        `${dto.fileName} (${dto.periodMonth}) is waiting to be assigned to an apartment.`,
        'Document',
        document.id,
      );
    }

    // Real S3 would return a presigned PUT URL here instead (Phase 3 §11).
    return { documentId: document.id, uploadUrl: `/documents/${document.id}/raw-upload`, s3Key };
  }

  /** PM's triage action — turns an Owner's unassigned invoice upload into a real ApartmentInvoice. */
  async assignInvoice(id: string, dto: AssignInvoiceDto, user: AuthenticatedUser) {
    const document = await this.assertExistsScoped(user, id);
    if (document.category !== 'INVOICE' || document.apartmentId) {
      throw new BadRequestException('Only unassigned invoice uploads can be assigned');
    }

    const invoice = await this.apartmentInvoices.create(
      {
        apartmentId: dto.apartmentId,
        type: dto.type,
        invoiceNumber: dto.invoiceNumber,
        issueDate: dto.issueDate,
        dueDate: dto.dueDate,
        periodMonth: dto.periodMonth,
        totalAmountRON: dto.totalAmountRON,
      },
      user,
    );

    await this.prisma.client.document.update({
      where: { id },
      data: { apartmentId: dto.apartmentId, apartmentInvoiceId: (invoice as { id: string }).id },
    });

    return invoice;
  }

  async receiveUpload(user: AuthenticatedUser, id: string, buffer: Buffer) {
    const document = await this.assertExistsScoped(user, id);
    await this.storage.writeFile(document.s3Key, buffer);
    // Prepare the small version now so the first person to browse doesn't wait for it.
    if (document.mimeType?.startsWith('image/')) void this.buildThumbnail(document.s3Key, buffer);
    return this.prisma.client.document.update({ where: { id }, data: { sizeBytes: buffer.length } });
  }

  async complete(user: AuthenticatedUser, id: string) {
    const document = await this.assertExistsScoped(user, id);
    const exists = await this.storage.fileExists(document.s3Key);
    if (!exists) throw new BadRequestException('Upload has not finished — file not found in storage yet');
    return document;
  }

  async findOne(user: AuthenticatedUser, id: string) {
    const document = await this.scopedFind(user, id);
    if (!document) throw new NotFoundException('Document not found');
    return { ...document, downloadUrl: `/documents/${document.id}/download` };
  }

  async downloadBuffer(user: AuthenticatedUser, id: string) {
    const document = await this.scopedFind(user, id);
    if (!document) {
      this.logger.error(`downloadBuffer: document "${id}" not found in scope for user "${user.id}" (role ${user.roleKey})`);
      throw new NotFoundException('Document not found');
    }
    this.logger.log(`downloadBuffer: document "${id}" found, s3Key="${document.s3Key}" — reading from storage`);
    const buffer = await this.storage.readFile(document.s3Key);
    return { buffer, fileName: document.fileName, mimeType: document.mimeType };
  }

  /** A small preview of an image document. Same access rules as the download itself. */
  async downloadThumbnail(user: AuthenticatedUser, id: string) {
    const document = await this.scopedFind(user, id);
    if (!document) throw new NotFoundException('Document not found');
    if (!document.mimeType.startsWith('image/')) return this.downloadBuffer(user, id);

    const cached = await this.storage.readIfExists(thumbnailKey(document.s3Key));
    if (cached) return { buffer: cached, fileName: document.fileName, mimeType: 'image/webp' };

    const original = await this.storage.readFile(document.s3Key);
    const small = await this.buildThumbnail(document.s3Key, original);
    return { buffer: small ?? original, fileName: document.fileName, mimeType: small ? 'image/webp' : document.mimeType };
  }

  /** Writes the preview next to the original. The original is only ever read. */
  private async buildThumbnail(s3Key: string, original: Buffer): Promise<Buffer | null> {
    try {
      const small = await makeThumbnail(original);
      await this.storage.writeFile(thumbnailKey(s3Key), small);
      return small;
    } catch (err) {
      // e.g. a HEIC file the image library can't decode — show the original instead.
      this.logger.warn(`No thumbnail for "${s3Key}": ${(err as Error).message}`);
      return null;
    }
  }

  async newVersion(id: string, dto: CreateUploadUrlDto, uploadedBy: AuthenticatedUser) {
    const previous = await this.assertExistsScoped(uploadedBy, id);
    const { ownerId } = await this.resolveOwnerAndApartmentId({
      ...dto,
      apartmentId: dto.apartmentId ?? previous.apartmentId ?? undefined,
    });
    await this.assertOwnerAccess(uploadedBy, ownerId);
    const s3Key = `${previous.category.toLowerCase()}/${randomBytes(8).toString('hex')}-${sanitize(dto.fileName)}`;

    const document = await this.prisma.client.document.create({
      data: {
        category: previous.category,
        ownerId,
        apartmentId: previous.apartmentId,
        leaseId: previous.leaseId,
        maintenanceRequestId: previous.maintenanceRequestId,
        fileName: dto.fileName,
        mimeType: dto.mimeType,
        sizeBytes: dto.sizeBytes,
        s3Key,
        version: previous.version + 1,
        previousVersionId: previous.id,
        uploadedById: uploadedBy.id,
      },
    });
    return { documentId: document.id, uploadUrl: `/documents/${document.id}/raw-upload`, s3Key };
  }

  /**
   * The manager re-filing a document: a different type, or a different
   * apartment. A file attached to something specific (a lease, an invoice, a
   * repair …) stays with that apartment, otherwise the two would disagree.
   */
  async update(user: AuthenticatedUser, id: string, dto: UpdateDocumentDto) {
    if (user.roleKey !== 'ADMIN') throw new ForbiddenException('Only the property manager can re-file documents');
    const document = await this.assertExistsScoped(user, id);

    const data: { category?: UpdateDocumentDto['category']; apartmentId?: string; ownerId?: string } = {};
    if (dto.category) data.category = dto.category;
    if (dto.apartmentId && dto.apartmentId !== document.apartmentId) {
      const linked = [
        document.leaseId,
        document.apartmentInvoiceId,
        document.utilityRecordId,
        document.paymentConfirmationId,
        document.maintenanceRequestId,
        document.taskId,
      ].some(Boolean);
      if (linked) {
        throw new BadRequestException(
          'This file is attached to a lease, invoice, payment, task or repair, so it stays with that apartment',
        );
      }
      const apartment = await this.prisma.client.apartment.findFirst({ where: { id: dto.apartmentId } });
      if (!apartment) throw new BadRequestException('Apartment not found');
      data.apartmentId = apartment.id;
      data.ownerId = apartment.ownerId;
    }

    return this.prisma.client.document.update({ where: { id }, data });
  }

  async remove(user: AuthenticatedUser, id: string) {
    await this.assertExistsScoped(user, id);
    await this.prisma.client.document.delete({ where: { id } });
    return { success: true };
  }

  /**
   * Resolves both ownerId and apartmentId from whichever single FK the
   * caller gave us — every one of these entities is itself apartment-scoped,
   * so a document attached only via e.g. apartmentInvoiceId still belongs to
   * a real apartment and must carry that apartmentId directly (not just the
   * FK) or the Documents tab's "filter by apartment" can never find it.
   */
  private async resolveOwnerAndApartmentId(dto: {
    apartmentId?: string;
    leaseId?: string;
    maintenanceRequestId?: string;
    utilityRecordId?: string;
    apartmentInvoiceId?: string;
    paymentConfirmationId?: string;
    taskId?: string;
  }): Promise<{ ownerId: string | undefined; apartmentId: string | undefined }> {
    if (dto.apartmentId) {
      const apartment = await this.prisma.client.apartment.findFirst({ where: { id: dto.apartmentId } });
      if (!apartment) throw new BadRequestException('Apartment not found');
      return { ownerId: apartment.ownerId, apartmentId: apartment.id };
    }
    if (dto.leaseId) {
      const lease = await this.prisma.client.lease.findFirst({ where: { id: dto.leaseId } });
      if (!lease) throw new BadRequestException('Lease not found');
      return { ownerId: lease.ownerId, apartmentId: lease.apartmentId };
    }
    if (dto.maintenanceRequestId) {
      const request = await this.prisma.client.maintenanceRequest.findFirst({ where: { id: dto.maintenanceRequestId } });
      if (!request) throw new BadRequestException('Maintenance request not found');
      return { ownerId: request.ownerId, apartmentId: request.apartmentId };
    }
    if (dto.utilityRecordId) {
      const record = await this.prisma.client.utilityRecord.findFirst({ where: { id: dto.utilityRecordId } });
      if (!record) throw new BadRequestException('Utility record not found');
      return { ownerId: record.ownerId, apartmentId: record.apartmentId };
    }
    if (dto.apartmentInvoiceId) {
      const invoice = await this.prisma.client.apartmentInvoice.findFirst({ where: { id: dto.apartmentInvoiceId } });
      if (!invoice) throw new BadRequestException('Invoice not found');
      return { ownerId: invoice.ownerId, apartmentId: invoice.apartmentId };
    }
    if (dto.paymentConfirmationId) {
      const confirmation = await this.prisma.client.paymentConfirmation.findFirst({
        where: { id: dto.paymentConfirmationId },
      });
      if (!confirmation) throw new BadRequestException('Payment confirmation not found');
      return { ownerId: confirmation.ownerId, apartmentId: confirmation.apartmentId };
    }
    if (dto.taskId) {
      const task = await this.prisma.client.task.findFirst({ where: { id: dto.taskId } });
      if (!task) throw new BadRequestException('Task not found');
      return { ownerId: task.ownerId, apartmentId: task.apartmentId ?? undefined };
    }
    return { ownerId: undefined, apartmentId: undefined };
  }

  private async scopedFind(user: AuthenticatedUser, id: string) {
    if (user.roleKey === 'TENANT') {
      return this.prisma.client.document.findFirst({
        where: { id, lease: { tenantId: user.tenantId ?? '__none__' } },
      });
    }
    const allowedOwnerIds = await this.permissions.resolveAllowedOwnerIds(user);
    return this.prisma.forOwnerScope(allowedOwnerIds).document.findFirst({ where: { id } });
  }

  /**
   * Write-path scoping check: `documents:write` is granted to OWNER too (they
   * upload their own invoices/lease agreements/etc), so every write must
   * verify the target's ownerId is actually within the caller's allowed set
   * — otherwise an Owner could attach/overwrite/delete another owner's
   * documents by guessing an apartment/lease/invoice id. ADMIN is
   * unrestricted, matching the read-side scoping everywhere else.
   */
  private async assertOwnerAccess(user: AuthenticatedUser, ownerId: string | undefined) {
    if (!ownerId) return;
    const allowedOwnerIds = await this.permissions.resolveAllowedOwnerIds(user);
    if (allowedOwnerIds === 'all') return;
    if (!allowedOwnerIds.includes(ownerId)) throw new ForbiddenException('Not allowed to write documents for this owner');
  }

  /** Like `scopedFind`, but 404s instead of returning null — used by the write paths above. */
  private async assertExistsScoped(user: AuthenticatedUser, id: string) {
    const document = await this.scopedFind(user, id);
    if (!document) throw new NotFoundException('Document not found');
    return document;
  }
}

function sanitize(fileName: string): string {
  return fileName.replace(/[^a-zA-Z0-9_.-]/g, '_');
}
