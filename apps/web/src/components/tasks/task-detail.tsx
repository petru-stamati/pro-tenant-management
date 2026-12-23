"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckIcon, EllipsisIcon, FileTextIcon, Trash2Icon, XIcon } from "lucide-react";
import {
  useTask,
  useUpdateTask,
  useCreateTaskComment,
  useCompleteLeaseSigning,
  type Task,
  type TaskStatus,
} from "@/hooks/use-tasks";
import { useRenewLease } from "@/hooks/use-leases";
import { useOwners } from "@/hooks/use-owners";
import { useDocuments, useUploadDocument, useDeleteDocument } from "@/hooks/use-documents";
import { openDocument } from "@/lib/document-viewer";
import { useSendReminder } from "@/hooks/use-send-reminder";
import { useAuth } from "@/lib/auth-context";
import { useIsMobile } from "@/hooks/use-is-mobile";
import { TASK_STATUS_LABEL } from "@/hooks/use-open-items";
import { CreateMaintenanceRequestDialog } from "@/components/create-maintenance-request-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SheetTitle } from "@/components/ui/sheet";
import { DropZone } from "@/components/tasks/drop-zone";
import { TASK_TYPE } from "@/components/tasks/task-type-icon";
import { WaitingOnChip } from "@/components/tasks/waiting-on-chip";
import {
  Activity,
  FactStrip,
  PanelBody,
  PanelFooter,
  PanelHeader,
  footerPrimaryClass,
  moreButtonClass,
  panelTitleClass,
  type PanelFact,
} from "@/components/tasks/panel-parts";
import { ApiError } from "@/lib/api-client";
import { calendarDaysBetween, dateFormatter, formatApartment, formatEUR, relativeDays, shortDate, taskAge } from "@/lib/format";
import { cleanTitle, taskType } from "@/lib/work-items";
import { cn } from "@/lib/utils";

export interface TaskDetailProps {
  taskId: string;
  role: "PM" | "OWNER";
  /** "sheet" sits inside the side panel; "page" is the full page. */
  variant: "sheet" | "page";
  onClose: () => void;
}

export function TaskDetail(props: TaskDetailProps) {
  const { data: task, isError } = useTask(props.taskId);
  if (task) return <TaskDetailBody key={task.id} task={task} {...props} />;
  return (
    <div className="flex items-center justify-between gap-3 p-7">
      <p className="text-[13.5px] text-muted-foreground">{isError ? "This task could not be loaded." : "Loading…"}</p>
      <button type="button" onClick={props.onClose} aria-label="Close" className="rounded-md p-1.5 hover:bg-muted">
        <XIcon className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

const addDays = (date: Date, days: number) => {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
};
const addMonths = (date: Date, months: number) => {
  const copy = new Date(date);
  copy.setMonth(copy.getMonth() + months);
  return copy;
};
const toDateInput = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

const fileSize = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

const errorText = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

const KIND_LABEL: Record<Task["kind"], string> = {
  GENERAL: "Task",
  LEASE_RENEWAL: "Lease renewal",
  LEASE_SIGNING: "Lease signing",
  MOVE_OUT_INSPECTION: "Move-out inspection",
};

function TaskDetailBody({ task, role, variant, onClose }: TaskDetailProps & { task: Task }) {
  const { user } = useAuth();
  const mobile = useIsMobile();
  const queryClient = useQueryClient();
  const { data: owners } = useOwners();
  const update = useUpdateTask(task.id);
  const createComment = useCreateTaskComment(task.id);
  const { data: documents } = useDocuments({ taskId: task.id });
  const upload = useUploadDocument();
  const deleteDocument = useDeleteDocument();
  const renew = useRenewLease(task.leaseId ?? "__none__");
  const completeSigning = useCompleteLeaseSigning(task.id);
  const { remind, isPending: reminding } = useSendReminder();

  const [form, setForm] = useState<"renew" | "sign" | null>(null);
  const [dialog, setDialog] = useState<"status" | "cancel" | "repair" | null>(null);
  const [renewForm, setRenewForm] = useState({ startDate: "", endDate: "", rentAmountEUR: "" });
  const [signForm, setSignForm] = useState({
    startDate: "",
    endDate: "",
    rentAmountEUR: "",
    rentVatIncluded: true,
    termMonths: "12",
    autoRenewal: false,
    depositAmountEUR: "",
  });
  const [signedFile, setSignedFile] = useState<File | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const isRenewal = task.kind === "LEASE_RENEWAL" && !!task.leaseId;
  const isSigning = task.kind === "LEASE_SIGNING";
  const isLease = isRenewal || isSigning;
  const closed = task.status === "COMPLETED" || task.status === "CANCELLED";
  const mine = task.assignedToRole === (role === "PM" ? "ADMIN" : "OWNER");
  const ownerName = owners?.data.find((o) => o.id === task.ownerId)?.companyName ?? "the owner";
  const files = documents?.data ?? [];
  const tenant = task.tenant ? `${task.tenant.firstName} ${task.tenant.lastName}` : null;
  const busy = update.isPending || reminding;

  const apartmentLabel = formatApartment(task.apartment?.name);
  const parts = apartmentLabel.split(" · ");
  const unit = task.apartment ? parts[parts.length - 1] : null;
  const building = task.apartment && parts.length > 1 ? parts.slice(0, -1).join(" · ") : apartmentLabel;
  const title = isLease
    ? `${isRenewal ? "Renew" : "Sign"} lease${unit ? ` · ${unit}` : ""}`
    : cleanTitle(task.title, task.apartment?.name);
  const subline = `${isLease ? building : apartmentLabel} · ${ownerName}`;

  const refreshList = () => queryClient.invalidateQueries({ queryKey: ["tasks"] });

  async function patch(input: Parameters<typeof update.mutateAsync>[0], done: string) {
    try {
      await update.mutateAsync(input);
      toast.success(done);
      return true;
    } catch (err) {
      toast.error(errorText(err, "Could not update the task"));
      return false;
    }
  }

  function openForm() {
    setFormError(null);
    if (isRenewal) {
      if (task.lease) {
        const start = addDays(new Date(task.lease.endDate), 1);
        setRenewForm({
          startDate: toDateInput(start),
          endDate: toDateInput(addMonths(start, task.lease.termMonths ?? 12)),
          rentAmountEUR: task.lease.rentAmountEUR,
        });
      }
      setForm("renew");
    } else {
      const start = new Date();
      setSignForm((f) => ({ ...f, startDate: toDateInput(start), endDate: toDateInput(addMonths(start, 12)) }));
      setForm("sign");
    }
  }

  /** "Completed" on a lease task IS the renewal or the signing, so it goes through the form. */
  function changeStatus(status: TaskStatus) {
    setDialog(null);
    if (status === "COMPLETED" && isLease) openForm();
    else patch({ status }, "Status updated");
  }

  async function submitRenewal(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    try {
      const renewed = await renew.mutateAsync({
        startDate: renewForm.startDate,
        endDate: renewForm.endDate,
        rentAmountEUR: Number(renewForm.rentAmountEUR),
      });
      if (signedFile) await upload.mutateAsync({ file: signedFile, category: "RENEWAL", leaseId: renewed.id });
      refreshList();
      queryClient.invalidateQueries({ queryKey: ["tasks", "detail", task.id] });
      toast.success("Lease renewed — task completed");
      setForm(null);
      setSignedFile(null);
    } catch (err) {
      setFormError(errorText(err, "Could not renew the lease."));
    }
  }

  async function submitSigning(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    try {
      const lease = await completeSigning.mutateAsync({
        startDate: signForm.startDate,
        endDate: signForm.endDate,
        rentAmountEUR: Number(signForm.rentAmountEUR),
        rentVatIncluded: signForm.rentVatIncluded,
        termMonths: signForm.termMonths ? Number(signForm.termMonths) : undefined,
        autoRenewal: signForm.autoRenewal,
        depositAmountEUR: Number(signForm.depositAmountEUR),
      });
      if (signedFile) await upload.mutateAsync({ file: signedFile, category: "CONTRACT", leaseId: lease.id });
      refreshList();
      toast.success("Lease signed — apartment is now rented");
      setForm(null);
      setSignedFile(null);
    } catch (err) {
      setFormError(errorText(err, "Could not finalize the lease."));
    }
  }

  async function addFiles(list: File[]) {
    // RENEWAL files follow the renewal onto the new lease (the API links them); nothing else does.
    const category = isRenewal ? "RENEWAL" : "OTHER";
    try {
      for (const file of list) await upload.mutateAsync({ file, category, taskId: task.id });
      toast.success(list.length > 1 ? "Files attached" : "File attached");
    } catch {
      toast.error("Upload failed");
    } finally {
      refreshList();
    }
  }

  async function removeFile(id: string, fileName: string) {
    if (!window.confirm(`Remove "${fileName}"? This deletes the file.`)) return;
    try {
      await deleteDocument.mutateAsync(id);
      refreshList();
    } catch {
      toast.error("Could not remove the file");
    }
  }

  async function sendComment(text: string) {
    try {
      await createComment.mutateAsync(text);
      return true;
    } catch {
      toast.error("Could not post comment");
      return false;
    }
  }

  // ── The one button that moves the task forward ──
  let primary: { label: string; run: () => void; disabled?: boolean; hint?: string } | null = null;
  if (!closed) {
    if (!mine) {
      if (role === "PM") primary = { label: "Send reminder", run: () => remind({ kind: "task", id: task.id }) };
    } else if (role === "OWNER") {
      primary = isLease
        ? {
            label: isRenewal ? "Confirm renewal" : "Confirm",
            run: () => patch({ assignedToRole: "ADMIN", status: "ANSWERED" }, "Confirmed — your manager has been told"),
          }
        : { label: "Mark done", run: () => patch({ status: "COMPLETED" }, "Marked done") };
    } else if (isLease) {
      primary =
        task.status === "ANSWERED"
          ? { label: isRenewal ? "Mark renewed" : "Mark signed", run: openForm }
          : {
              label: "Send to owner →",
              run: () => patch({ assignedToRole: "OWNER", status: "OPEN" }, "Sent to Owner"),
              disabled: files.length === 0,
              hint: files.length === 0 ? `Upload the ${isRenewal ? "signed addendum" : "documents"} first` : undefined,
            };
    } else {
      primary = { label: "Mark done", run: () => patch({ status: "COMPLETED" }, "Marked done") };
    }
  }

  const canAddRepair = role === "PM" && user?.role === "ADMIN" && !!task.apartmentId;
  const lastComment = task.comments?.at(-1);
  const otherSide = role === "PM" ? "owner" : "manager";

  // ── Facts ──
  const facts: PanelFact[] = [];
  if (isRenewal && task.lease) {
    const endsIn = calendarDaysBetween(new Date(), task.lease.endDate);
    if (tenant) facts.push({ label: "Tenant", value: tenant });
    facts.push({
      label: endsIn < 0 ? "Lease ended" : "Lease ends",
      value: dateFormatter.format(new Date(task.lease.endDate)),
      note: relativeDays(task.lease.endDate),
      alert: !closed && endsIn < 30,
      mono: true,
    });
    facts.push({ label: "Current rent", value: `${formatEUR(task.lease.rentAmountEUR)} / mo`, mono: true });
  } else {
    if (tenant) facts.push({ label: "Tenant", value: tenant });
    facts.push({ label: "Opened", value: dateFormatter.format(new Date(task.createdAt)), note: relativeDays(task.createdAt), mono: true });
    if (!closed) facts.push({ label: "Open for", value: taskAge(task.createdAt).label, mono: true });
  }

  // ── Steps (lease tasks) ──
  const ownerAnswered = task.status === "ANSWERED" && task.assignedToRole === "ADMIN";
  const current =
    task.status === "COMPLETED"
      ? 3
      : task.status === "CANCELLED"
        ? -1
        : task.assignedToRole === "OWNER"
          ? 1
          : ownerAnswered
            ? 2
            : files.length > 0
              ? 1
              : 0;
  const steps = [
    {
      title: role === "OWNER" ? (isRenewal ? "Signed addendum" : "Documents") : isRenewal ? "Upload the signed addendum" : "Upload the documents",
      body: isRenewal ? "The renewal or extension signed by the tenant." : "The tenant's ID and the contract to sign.",
    },
    {
      title: role === "PM" ? "Owner confirms" : "You confirm",
      body: role === "PM" ? `We send it to ${ownerName} with one Approve button.` : "Check the document, then confirm it.",
    },
    {
      title: isRenewal ? "Lease renewed" : "Lease signed",
      body: isRenewal ? "The new end date is saved on the lease automatically." : "The lease is created and the apartment marked rented.",
    },
  ];

  const attachments = (
    <div className="flex flex-col gap-2">
      {files.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {files.map((d) => (
            <li key={d.id} className="flex items-center gap-2.5 rounded-[10px] border border-border px-3 py-2">
              <FileTextIcon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <button
                type="button"
                onClick={() => openDocument(d.id, d.fileName, files)}
                className="min-w-0 flex-1 truncate text-left text-[13px] font-medium hover:underline"
              >
                {d.fileName}
              </button>
              <span className="font-mono text-[11.5px] whitespace-nowrap text-muted-foreground">{fileSize(d.sizeBytes)}</span>
              <button
                type="button"
                onClick={() => removeFile(d.id, d.fileName)}
                aria-label={`Remove ${d.fileName}`}
                className="rounded-md p-1 text-muted-foreground hover:bg-danger-soft hover:text-destructive max-md:flex max-md:h-11 max-md:w-9 max-md:items-center max-md:justify-center"
              >
                <Trash2Icon className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {!closed && (
        <DropZone
          label={isRenewal ? "Drop the PDF here or" : "Drop files here or"}
          hint="PDF, JPG or PNG · up to 10 MB"
          // On a phone this also offers the camera.
          accept={mobile ? "application/pdf,image/*" : "application/pdf,image/jpeg,image/png"}
          disabled={upload.isPending}
          onFiles={addFiles}
        />
      )}
    </div>
  );

  // Offer the signed copy here unless one will already end up on the lease.
  const signedFileInput = !(isRenewal && files.some((d) => d.category === "RENEWAL")) && (
    <div className="flex flex-col gap-2">
      <Label htmlFor="signed-file">{isRenewal ? "Signed addendum / extension" : "Signed contract"} — optional</Label>
      <Input id="signed-file" type="file" accept="image/*,application/pdf" onChange={(e) => setSignedFile(e.target.files?.[0] ?? null)} />
    </div>
  );
  const formClass = "flex flex-col gap-3 rounded-[14px] border border-primary/40 bg-accent/40 p-4";
  const formButtons = (pending: boolean, submit: string) => (
    <div className="flex justify-end gap-2">
      <Button type="button" variant="outline" size="sm" onClick={() => setForm(null)}>
        Not yet
      </Button>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Saving…" : submit}
      </Button>
    </div>
  );

  const Title = variant === "sheet" ? SheetTitle : "h1";

  return (
    <>
      <PanelHeader
        chips={
          <>
            <span className={cn("inline-flex h-6 items-center gap-1.5 rounded-[7px] px-[9px] text-[11.5px] font-semibold", TASK_TYPE[taskType(task)].tone)}>
              {(() => {
                const Icon = TASK_TYPE[taskType(task)].icon;
                return <Icon className="h-[13px] w-[13px]" aria-hidden="true" />;
              })()}
              {KIND_LABEL[task.kind]}
            </span>
            {closed ? (
              <span className="inline-flex h-6 items-center rounded-[7px] bg-muted px-[9px] text-[11.5px] font-semibold text-ink-2">
                {TASK_STATUS_LABEL[task.status]}
              </span>
            ) : (
              <WaitingOnChip
                party={mine ? "You" : role === "PM" ? "Owner" : "Manager"}
                label={mine ? "Waiting on you" : `Waiting on ${otherSide}`}
                className="h-6 rounded-[7px] px-[9px] text-[11.5px]"
              />
            )}
            {task.urgent && !closed && (
              <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-destructive">
                <span aria-hidden="true" className="h-3.5 w-1 rounded-[1px] bg-destructive" style={{ transform: "skewX(-16deg)" }} />
                Urgent
              </span>
            )}
          </>
        }
        title={<Title className={panelTitleClass}>{title}</Title>}
        subline={subline}
        fullPageHref={variant === "sheet" ? `/${role === "PM" ? "pm" : "owner"}/tasks/${task.id}` : undefined}
        onClose={onClose}
      />

      <PanelBody>
        <FactStrip facts={facts} />

        {form === "renew" && (
          <form onSubmit={submitRenewal} className={formClass}>
            <p className="text-[13.5px] font-semibold">New lease terms</p>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor="renew-start">Start date</Label>
                <Input id="renew-start" type="date" required autoFocus value={renewForm.startDate} onChange={(e) => setRenewForm((f) => ({ ...f, startDate: e.target.value }))} />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="renew-end">End date</Label>
                <Input id="renew-end" type="date" required value={renewForm.endDate} onChange={(e) => setRenewForm((f) => ({ ...f, endDate: e.target.value }))} />
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="renew-rent">Rent (EUR, VAT incl.)</Label>
              <Input id="renew-rent" type="number" required value={renewForm.rentAmountEUR} onChange={(e) => setRenewForm((f) => ({ ...f, rentAmountEUR: e.target.value }))} />
            </div>
            {signedFileInput}
            {formError && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{formError}</p>}
            {formButtons(renew.isPending || upload.isPending, "Renew & complete")}
          </form>
        )}

        {form === "sign" && (
          <form onSubmit={submitSigning} className={formClass}>
            <p className="text-[13.5px] font-semibold">Signed lease terms</p>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor="sign-start">Start date</Label>
                <Input id="sign-start" type="date" required autoFocus value={signForm.startDate} onChange={(e) => setSignForm((f) => ({ ...f, startDate: e.target.value }))} />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="sign-end">End date</Label>
                <Input id="sign-end" type="date" required value={signForm.endDate} onChange={(e) => setSignForm((f) => ({ ...f, endDate: e.target.value }))} />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="sign-rent">Rent (EUR)</Label>
                <Input id="sign-rent" type="number" required value={signForm.rentAmountEUR} onChange={(e) => setSignForm((f) => ({ ...f, rentAmountEUR: e.target.value }))} />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="sign-deposit">Deposit (EUR)</Label>
                <Input id="sign-deposit" type="number" required value={signForm.depositAmountEUR} onChange={(e) => setSignForm((f) => ({ ...f, depositAmountEUR: e.target.value }))} />
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="sign-term">Term (months)</Label>
              <Input id="sign-term" type="number" min={1} value={signForm.termMonths} onChange={(e) => setSignForm((f) => ({ ...f, termMonths: e.target.value }))} />
            </div>
            <label className="flex items-center gap-1.5 text-[12.5px]">
              <input type="checkbox" checked={signForm.rentVatIncluded} onChange={(e) => setSignForm((f) => ({ ...f, rentVatIncluded: e.target.checked }))} />
              Rent amount is VAT incl.
            </label>
            <label className="flex items-center gap-1.5 text-[12.5px]">
              <input type="checkbox" checked={signForm.autoRenewal} onChange={(e) => setSignForm((f) => ({ ...f, autoRenewal: e.target.checked }))} />
              Auto-renewal clause
            </label>
            {signedFileInput}
            {formError && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{formError}</p>}
            {formButtons(completeSigning.isPending || upload.isPending, "Sign & complete")}
          </form>
        )}

        {isLease ? (
          <section aria-label="Steps">
            <h3 className="mb-3 text-[15px] font-semibold">3 steps to {isRenewal ? "renew" : "sign"}</h3>
            <ol className="flex flex-col">
              {steps.map((step, i) => {
                // Step 1 is only ticked when a file is really there.
                const done = i === 0 ? task.status === "COMPLETED" || (files.length > 0 && current > 0) : i < current;
                const active = i === current;
                return (
                  <li key={step.title} aria-current={active ? "step" : undefined} className="flex gap-3.5">
                    <div aria-hidden="true" className="flex flex-col items-center">
                      <span
                        className={cn(
                          "flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-[12px] font-semibold",
                          done && "bg-primary text-white",
                          active && "bg-foreground text-background",
                          !done && !active && "text-muted-foreground shadow-[inset_0_0_0_1.5px_var(--line-strong)]",
                        )}
                      >
                        {done ? <CheckIcon className="h-3.5 w-3.5" /> : i + 1}
                      </span>
                      {i < 2 && <span className="my-1 w-0.5 flex-1 bg-border" />}
                    </div>
                    <div className={cn("min-w-0 flex-1", i < 2 && "pb-[18px]")}>
                      <p className={cn("text-[14px] font-semibold", !done && !active && "text-ink-2")}>
                        {step.title}
                        {done && <span className="sr-only"> (done)</span>}
                      </p>
                      <p className="mt-0.5 text-[13px] text-muted-foreground">{step.body}</p>
                      {i === 0 && <div className="mt-2.5">{attachments}</div>}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        ) : (
          <>
            {task.description && <p className="text-[14px] leading-[1.55] break-words whitespace-pre-line text-ink-2">{task.description}</p>}
            {task.kind === "MOVE_OUT_INSPECTION" && canAddRepair && (
              <p className="rounded-xl bg-warning-soft px-4 py-3 text-[13px] text-[#5c3a10] dark:text-warning-ink">
                Found repairs or cleaning needed?{" "}
                <button type="button" onClick={() => setDialog("repair")} className="font-semibold underline">
                  Add a repair
                </button>{" "}
                — your last note here goes along with it for the owner to approve.
              </p>
            )}
            <section aria-label="Attachments">
              <h3 className="mb-2.5 text-[15px] font-semibold">Attachments</h3>
              {attachments}
              {closed && files.length === 0 && <p className="text-[13px] text-muted-foreground">Nothing was attached.</p>}
            </section>
          </>
        )}

        <Activity
          openedLine={`Opened ${shortDate(task.createdAt)} by ${
            task.kind === "LEASE_RENEWAL" ? "system" : task.createdBy ? `${task.createdBy.firstName} ${task.createdBy.lastName}` : "—"
          }`}
          comments={task.comments ?? []}
          initials={`${user?.firstName[0] ?? ""}${user?.lastName[0] ?? ""}`.toUpperCase()}
          placeholder={`Write a note for the ${otherSide}…`}
          onSend={sendComment}
          sending={createComment.isPending}
        />
      </PanelBody>

      <PanelFooter>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<button type="button" aria-label="More actions" className={cn(moreButtonClass, "max-md:h-12 max-md:w-12 max-md:justify-center max-md:px-0")} />}
          >
            <EllipsisIcon className="h-4 w-4" aria-hidden="true" />
            <span className="max-md:hidden">More</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" className="w-auto min-w-48">
            {canAddRepair && <DropdownMenuItem onClick={() => setDialog("repair")}>Add a repair</DropdownMenuItem>}
            {!closed && mine && !isLease && (
              <DropdownMenuItem
                onClick={() =>
                  patch({ assignedToRole: role === "PM" ? "OWNER" : "ADMIN" }, role === "PM" ? "Sent to Owner" : "Sent to your manager")
                }
              >
                Send to {otherSide}
              </DropdownMenuItem>
            )}
            {!closed && mine && isLease && role === "OWNER" && (
              <DropdownMenuItem onClick={() => patch({ assignedToRole: "ADMIN", status: "IN_PROGRESS" }, "Sent back to your manager")}>
                Send back to manager
              </DropdownMenuItem>
            )}
            {!closed && !mine && !isLease && (
              <DropdownMenuItem onClick={() => patch({ status: "COMPLETED" }, "Marked done")}>Mark done</DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => setDialog("status")}>Change status…</DropdownMenuItem>
            {!closed && (
              <DropdownMenuItem variant="destructive" onClick={() => setDialog("cancel")}>
                Cancel task
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        <span id="primary-hint" className="min-w-0 flex-1 text-right text-[12px] text-muted-foreground max-md:hidden">
          {primary?.hint}
        </span>
        {primary && (
          <span title={primary.hint} className="max-md:min-w-0 max-md:flex-1">
            <button
              type="button"
              onClick={primary.run}
              disabled={primary.disabled || busy}
              aria-describedby={primary.hint ? "primary-hint" : undefined}
              className={cn(footerPrimaryClass, "max-md:h-12 max-md:w-full max-md:rounded-xl")}
            >
              {/* On the phone a button that can't be used yet says what is missing. */}
              {mobile ? (primary.hint ?? primary.label) : primary.label}
            </button>
          </span>
        )}
      </PanelFooter>

      {dialog === "status" && (
        <Dialog open onOpenChange={(o) => !o && setDialog(null)}>
          <DialogContent className="sm:max-w-xs">
            <DialogHeader>
              <DialogTitle>Change status</DialogTitle>
            </DialogHeader>
            <Select value={task.status} onValueChange={(v) => v && changeStatus(v as TaskStatus)}>
              <SelectTrigger className="w-full" aria-label="Status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(TASK_STATUS_LABEL) as TaskStatus[]).map((s) => (
                  <SelectItem key={s} value={s}>
                    {TASK_STATUS_LABEL[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {isLease && !closed && (
              <p className="text-[12px] text-muted-foreground">
                Completed {isRenewal ? "renews the lease" : "creates the lease"} — you will be asked for its terms.
              </p>
            )}
          </DialogContent>
        </Dialog>
      )}

      {dialog === "cancel" && (
        <Dialog open onOpenChange={(o) => !o && setDialog(null)}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle>Cancel this task?</DialogTitle>
            </DialogHeader>
            <p className="text-[13px] text-muted-foreground">
              It moves to Done, marked Cancelled. Comments and files are kept.
              {isRenewal && " The system won't open another renewal task for this lease."}
            </p>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialog(null)}>
                Keep it
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={update.isPending}
                onClick={async () => {
                  if (await patch({ status: "CANCELLED" }, "Task cancelled")) setDialog(null);
                }}
              >
                Cancel task
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {dialog === "repair" && task.apartmentId && (
        <CreateMaintenanceRequestDialog
          open
          onOpenChange={(o) => !o && setDialog(null)}
          apartmentId={task.apartmentId}
          initialTitle="Repairs + cleaning"
          initialDescription={lastComment?.body || task.description}
        />
      )}
    </>
  );
}
