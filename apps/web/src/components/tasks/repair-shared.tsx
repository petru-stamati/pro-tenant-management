"use client";

import { useState } from "react";
import { toast } from "sonner";
import { CheckIcon } from "lucide-react";
import {
  useCancelMaintenanceRequest,
  useChangeMaintenanceStatus,
  useCreateProposal,
  useRecordApproval,
  type MaintenanceRequestDetail,
  type MaintenanceStatus,
  type MaintenanceStatusEvent,
} from "@/hooks/use-maintenance";
import { useSendReminder } from "@/hooks/use-send-reminder";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { LineItemsEditor, draftsToLineItems, type LineItemDraft } from "@/components/line-items-editor";
import { ApiError } from "@/lib/api-client";
import { calendarDaysBetween, dateFormatter, formatMoneyRON, shortDate } from "@/lib/format";
import { approvedContractor, latestProposal, type Party } from "@/lib/work-items";
import { cn } from "@/lib/utils";

/** Everything the PM repair screens share: the stages, whose turn it is, and the actions that move it on. */

const STAGES = ["Reported", "Inspected", "Quote", "Owner approval", "In progress", "Repaired", "Completed"];

/** Index of the stage the repair is in now. Everything before it is done. */
const CURRENT_STAGE: Record<MaintenanceStatus, number> = {
  REPORTED: 1,
  TRIAGED: 2,
  PROPOSAL_CREATED: 2,
  PENDING_OWNER_APPROVAL: 3,
  IN_PROGRESS: 4,
  REPAIRED: 6,
  COMPLETED: 7,
  CANCELLED: -1,
};

/** For the phone's progress bars and list rows; null once cancelled. */
export function repairStage(status: MaintenanceStatus) {
  const done = CURRENT_STAGE[status];
  if (done < 0) return null;
  const at = Math.min(done, STAGES.length - 1);
  return { done, step: at + 1, total: STAGES.length, label: STAGES[at] };
}

export function RepairStepper({ status, vertical = false }: { status: MaintenanceStatus; vertical?: boolean }) {
  const current = CURRENT_STAGE[status];
  if (current < 0) return <p className="text-[13px] font-medium text-destructive">This repair was cancelled.</p>;
  return (
    <ol className={cn("flex", vertical ? "flex-col" : "items-center overflow-x-auto")}>
      {STAGES.map((label, i) => {
        const done = i < current;
        const active = i === current;
        const last = i === STAGES.length - 1;
        return (
          <li
            key={label}
            aria-current={active ? "step" : undefined}
            className={cn("flex", vertical ? "gap-3.5" : cn("items-center", !last && "flex-1"))}
          >
            <span className={cn("flex", vertical ? "flex-col items-center" : "items-center gap-2")}>
              <span
                aria-hidden="true"
                className={cn(
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-semibold",
                  done && "bg-primary text-white",
                  active && "bg-foreground text-background",
                  !done && !active && "text-muted-foreground shadow-[inset_0_0_0_1.5px_var(--line-strong)]",
                )}
              >
                {done ? <CheckIcon className="h-3 w-3" /> : i + 1}
              </span>
              {vertical && !last && <span className={cn("my-1 h-3 w-0.5", done ? "bg-primary" : "bg-border")} />}
            </span>
            <span
              className={cn(
                "text-[12.5px] font-semibold whitespace-nowrap",
                vertical && "pt-1",
                !done && !active && "text-muted-foreground",
              )}
            >
              {label}
              {done && <span className="sr-only"> (done)</span>}
            </span>
            {!vertical && !last && <span className={cn("mx-3 h-0.5 min-w-4 flex-1", done ? "bg-primary" : "bg-border")} />}
          </li>
        );
      })}
    </ol>
  );
}

export type RepairAction = "inspect" | "quote" | "remind" | "record" | "repaired" | "completed";

export interface RepairStep {
  party: Party | null;
  /** The status pill: the stage and who it's waiting on, in plain words. */
  status: string;
  headline: string;
  primary: { label: string; action: RepairAction } | null;
  secondary: { label: string; action: RepairAction } | null;
}

export function repairStep(request: MaintenanceRequestDetail): RepairStep {
  const owner = request.owner?.companyName ?? "The owner";
  const proposal = latestProposal(request.proposals);
  const contractor = approvedContractor(request.proposals);
  const step = (
    party: Party | null,
    status: string,
    headline: string,
    primary: RepairStep["primary"] = null,
    secondary: RepairStep["secondary"] = null,
  ): RepairStep => ({ party, status, headline, primary, secondary });

  switch (request.status) {
    case "REPORTED":
      return step("You", "Waiting on you to inspect", "Inspect the apartment", { label: "Mark as inspected", action: "inspect" });
    case "TRIAGED":
    case "PROPOSAL_CREATED":
      return step(
        "You",
        "Waiting on you to send a quote",
        proposal?.status === "REJECTED" ? `${owner} declined the quote — send a new one` : `Send ${owner} a quote`,
        { label: "Send quote", action: "quote" },
      );
    case "PENDING_OWNER_APPROVAL":
      return step(
        "Owner",
        "Waiting on owner approval",
        `${owner} needs to approve ${proposal ? formatMoneyRON(proposal.costEUR) : "the quote"}`,
        { label: "Send a reminder", action: "remind" },
        proposal ? { label: "Approved by phone? Record it", action: "record" } : null,
      );
    case "IN_PROGRESS":
      return step(
        contractor ? "Contractor" : "You",
        contractor ? "Waiting on the contractor" : "Work in progress",
        contractor ? `${contractor} is working on it` : "The repair is under way",
        { label: "Mark repaired", action: "repaired" },
      );
    case "REPAIRED":
      return step("You", "Waiting on you to close it", "Confirm and close", { label: "Mark completed", action: "completed" });
    case "COMPLETED":
      return step(null, "Completed", "This repair is complete");
    default:
      return step(null, "Cancelled", request.cancelReason ? `Cancelled: ${request.cancelReason}` : "Cancelled");
  }
}

/** When the repair entered its current stage. */
export function inStageSince(request: MaintenanceRequestDetail) {
  return request.statusEvents?.at(-1)?.createdAt ?? request.createdAt;
}

export function waitingSince(request: MaintenanceRequestDetail) {
  const since = inStageSince(request);
  const days = Math.max(0, calendarDaysBetween(since));
  return `Waiting since ${shortDate(since)} · ${days} ${days === 1 ? "day" : "days"}`;
}

export function reportedBy(request: MaintenanceRequestDetail) {
  const role = request.reportedBy?.role.key;
  return role === "TENANT" ? "the tenant" : role === "OWNER" ? "the owner" : role === "ADMIN" ? "the property manager" : null;
}

const eventTime = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export function repairEvents(request: MaintenanceRequestDetail) {
  const describe = (e: MaintenanceStatusEvent): { text: string; dot: string } => {
    const by = reportedBy(request);
    if (!e.fromStatus) {
      const quoted = e.toStatus === "PENDING_OWNER_APPROVAL" ? ", quote sent to owner" : "";
      return { text: `Reported${by ? ` by ${by}` : ""}${quoted}`, dot: "bg-warning" };
    }
    switch (e.toStatus) {
      case "TRIAGED":
        return e.fromStatus === "PENDING_OWNER_APPROVAL"
          ? { text: "Quote declined by owner", dot: "bg-destructive" }
          : { text: "Inspected", dot: "bg-primary" };
      case "PROPOSAL_CREATED":
        return { text: "Quote being prepared", dot: "bg-info" };
      case "PENDING_OWNER_APPROVAL":
        return { text: `${e.note ?? "Quote"} — sent to owner`, dot: "bg-info" };
      case "IN_PROGRESS":
        return { text: e.note?.startsWith("Approval recorded") ? e.note : "Approved by owner", dot: "bg-primary" };
      case "REPAIRED":
        return { text: "Marked repaired", dot: "bg-primary" };
      case "COMPLETED":
        return { text: "Completed", dot: "bg-primary" };
      default:
        return { text: e.note ? `Cancelled — ${e.note}` : "Cancelled", dot: "bg-destructive" };
    }
  };
  return [...(request.statusEvents ?? [])]
    .reverse()
    .map((e) => ({ id: e.id, at: eventTime.format(new Date(e.createdAt)).replace(",", " ·").toUpperCase(), ...describe(e) }));
}

const errorText = (err: unknown) => (err instanceof ApiError ? err.message : "Something went wrong.");

/**
 * The actions behind the buttons. `run` performs one; the ones that need input
 * open a dialog, so render `dialogs` somewhere inside the same view.
 */
export function useRepairActions(request: MaintenanceRequestDetail) {
  const changeStatus = useChangeMaintenanceStatus(request.id);
  const { remind, isPending: reminding } = useSendReminder();
  const [dialog, setDialog] = useState<"quote" | "record" | "cancel" | null>(null);

  async function move(toStatus: MaintenanceStatus, done: string) {
    try {
      await changeStatus.mutateAsync({ toStatus });
      toast.success(done);
    } catch (err) {
      toast.error(errorText(err));
    }
  }

  function run(action: RepairAction | "cancel") {
    if (action === "inspect") move("TRIAGED", "Marked as inspected");
    else if (action === "repaired") move("REPAIRED", "Marked as repaired");
    else if (action === "completed") move("COMPLETED", "Marked as completed");
    else if (action === "remind") remind({ kind: "maintenance", id: request.id });
    else setDialog(action);
  }

  const close = () => setDialog(null);
  const dialogs = (
    <>
      {dialog === "quote" && <QuoteDialog request={request} onClose={close} />}
      {dialog === "record" && <RecordApprovalDialog request={request} onClose={close} />}
      {dialog === "cancel" && <CancelRepairDialog requestId={request.id} onClose={close} />}
    </>
  );

  return { run, dialogs, busy: changeStatus.isPending || reminding };
}

function QuoteDialog({ request, onClose }: { request: MaintenanceRequestDetail; onClose: () => void }) {
  const createProposal = useCreateProposal(request.id);
  const previous = latestProposal(request.proposals);
  // A new version starts from the last one, so only the changes need typing.
  const [lineItems, setLineItems] = useState<LineItemDraft[]>(
    () => previous?.lineItems?.map((l) => ({ description: l.description, priceEUR: String(Number(l.priceEUR)) })) ?? [],
  );
  const [form, setForm] = useState({
    contractorName: previous?.contractorName ?? "",
    costEUR: previous && !previous.lineItems?.length ? String(Number(previous.costEUR)) : "",
    description: previous?.description ?? "",
  });
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const resolved = draftsToLineItems(lineItems);
    try {
      await createProposal.mutateAsync(
        resolved.length
          ? { description: form.description, lineItems: resolved }
          : { contractorName: form.contractorName, costEUR: Number(form.costEUR), description: form.description },
      );
      toast.success("Quote sent for owner approval");
      onClose();
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{previous ? `New quote version (v${previous.version + 1})` : "Repair quote"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="quote-description">Description</Label>
            <Textarea
              id="quote-description"
              required
              rows={3}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </div>
          <LineItemsEditor items={lineItems} onChange={setLineItems} label="Itemized quote — optional" />
          {lineItems.length === 0 && (
            <>
              <div className="flex flex-col gap-2">
                <Label htmlFor="quote-contractor">Or: single contractor — Contractor</Label>
                <Input
                  id="quote-contractor"
                  value={form.contractorName}
                  onChange={(e) => setForm((f) => ({ ...f, contractorName: e.target.value }))}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="quote-cost">Cost (RON)</Label>
                <Input
                  id="quote-cost"
                  type="number"
                  step="0.01"
                  value={form.costEUR}
                  onChange={(e) => setForm((f) => ({ ...f, costEUR: e.target.value }))}
                />
              </div>
            </>
          )}
          {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button
              type="submit"
              disabled={createProposal.isPending || (lineItems.length === 0 && (!form.contractorName || !form.costEUR))}
            >
              {createProposal.isPending ? "Sending…" : "Send to owner"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RecordApprovalDialog({ request, onClose }: { request: MaintenanceRequestDetail; onClose: () => void }) {
  const record = useRecordApproval(request.id);
  const proposal = latestProposal(request.proposals)!;
  const [note, setNote] = useState("");
  const owner = request.owner?.companyName ?? "the owner";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await record.mutateAsync({ proposalId: proposal.id, note: note.trim() || undefined });
      toast.success("Approval recorded");
      onClose();
    } catch (err) {
      toast.error(errorText(err));
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Record {owner}&rsquo;s approval</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <p className="text-[13px] text-muted-foreground">
            This approves quote v{proposal.version} ({formatMoneyRON(proposal.costEUR)}, {dateFormatter.format(new Date(proposal.createdAt))})
            and starts the work. It is logged as recorded by you on their behalf, and they are notified.
          </p>
          <div className="flex flex-col gap-2">
            <Label htmlFor="approval-note">How did they approve? — optional</Label>
            <Input id="approval-note" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. phone call today" />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={record.isPending}>
              {record.isPending ? "Recording…" : "Record approval"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CancelRepairDialog({ requestId, onClose }: { requestId: string; onClose: () => void }) {
  const cancel = useCancelMaintenanceRequest(requestId);
  const [reason, setReason] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await cancel.mutateAsync(reason);
      toast.success("Repair cancelled");
      onClose();
    } catch (err) {
      toast.error(errorText(err));
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Cancel this repair</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="cancel-reason">Reason</Label>
            <Textarea id="cancel-reason" required rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="submit" variant="destructive" disabled={cancel.isPending}>
              {cancel.isPending ? "Cancelling…" : "Cancel repair"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
