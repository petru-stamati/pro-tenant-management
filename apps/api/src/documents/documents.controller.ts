import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { DocumentsService } from './documents.service';
import { CreateUploadUrlDto } from './dto/create-upload-url.dto';
import { ListDocumentsDto } from './dto/list-documents.dto';
import { AssignInvoiceDto } from './dto/assign-invoice.dto';
import { UpdateDocumentDto } from './dto/update-document.dto';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthenticatedUser } from '../common/types/authenticated-user';

/** Header values must be ASCII; Romanian file names (ș, ț) would otherwise fail the whole download. */
export function contentDisposition(fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7e]|["\\]/g, '_');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

@Controller('documents')
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get()
  @RequirePermission('documents:read')
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListDocumentsDto) {
    return this.documents.list(user, query);
  }

  @Get(':id')
  @RequirePermission('documents:read')
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.documents.findOne(user, id);
  }

  @Get(':id/download')
  @RequirePermission('documents:read')
  async download(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Query('size') size: string | undefined,
    @Res() res: Response,
  ) {
    const thumb = size === 'thumb';
    const { buffer, fileName, mimeType } = thumb
      ? await this.documents.downloadThumbnail(user, id)
      : await this.documents.downloadBuffer(user, id);
    res.set({
      'Content-Type': mimeType,
      'Content-Disposition': contentDisposition(fileName),
      // A stored file never changes under the same id, so previews can be kept by the browser.
      ...(thumb ? { 'Cache-Control': 'private, max-age=604800' } : {}),
    });
    res.send(buffer);
  }

  @Post('upload-url')
  @RequirePermission('documents:write')
  createUploadUrl(@Body() dto: CreateUploadUrlDto, @CurrentUser() user: AuthenticatedUser) {
    return this.documents.createUploadUrl(dto, user);
  }

  // Dev-only stand-in for a direct-to-S3 presigned PUT (see local-storage.service.ts).
  @Post(':id/raw-upload')
  @RequirePermission('documents:write')
  @UseInterceptors(FileInterceptor('file'))
  receiveUpload(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.documents.receiveUpload(user, id, file.buffer);
  }

  @Post(':id/complete')
  @RequirePermission('documents:write')
  complete(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.documents.complete(user, id);
  }

  @Post(':id/new-version')
  @RequirePermission('documents:write')
  newVersion(@Param('id') id: string, @Body() dto: CreateUploadUrlDto, @CurrentUser() user: AuthenticatedUser) {
    return this.documents.newVersion(id, dto, user);
  }

  @Patch(':id')
  @RequirePermission('documents:write')
  update(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() dto: UpdateDocumentDto) {
    return this.documents.update(user, id, dto);
  }

  @Delete(':id')
  @RequirePermission('documents:write')
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.documents.remove(user, id);
  }

  @Patch(':id/assign-invoice')
  @RequirePermission('invoices:write')
  assignInvoice(@Param('id') id: string, @Body() dto: AssignInvoiceDto, @CurrentUser() user: AuthenticatedUser) {
    return this.documents.assignInvoice(id, dto, user);
  }
}
