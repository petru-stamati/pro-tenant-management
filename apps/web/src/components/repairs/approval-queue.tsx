"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, XIcon } from "lucide-react";
import {
  useCreateComment,
  useDecideProposal,
  useMaintenanceRequests,
  type MaintenanceProposal,
  type MaintenanceRequestSummary,
} from "@/hooks/use-maintenance";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api-client";
import { calendarDaysBetween, formatApartment, formatMoneyRON } from "@/lib/format";
import { recordKeys, useScoped } from "@/lib/scope-context";
import { cleanTitle, latestProposal } from "@/lib/work-items";
import { cn } from "@/lib/utils";

/** Everything about moving through several quotes that are waiting for an answer. */

export function pendingProposal(request: MaintenanceRequestSummary): MaintenanceProposal | undefined {
  if (request.status !== "PENDING_OWNER_APPROVAL") return undefined;
  const latest = latestProposal(request.proposals);
  return latest?.status === "PENDING" ? latest : undefined;
}

/** Urgent first, then whichever has waited longest. */
export function approvalOrder(a: MaintenanceRequestSummary, b: MaintenanceRequestSummary) {
  if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
  const sentAt = (r: MaintenanceRequestSummary) => pendingProposal(r)?.createdAt ?? r.createdAt;
  return sentAt(a).localeCompare(sentAt(b));
}

export function useApprovalQueue() {
  const { data } = useMaintenanceRequests();
  const scoped = useScoped(data, recordKeys);
  return useMemo(() => (scoped?.data ?? []).filter((r) => pendingProposal(r)).sort(approvalOrder), [scoped]);
}

export type Decision = "APPROVED" | "REJECTED";

/** "Are you sure", with room for a note. A bottom sheet on the phone. */
export function DecideQuoteDialog({
  requestId,
  proposal,
  title,
  decision,
  onClose,
  onDecided,
}: {
  requestId: string;
  proposal: MaintenanceProposal;
  title: string;
  decision: Decision;
  onClose: () => void;
  onDecided?: () => void;
}) {
  const decide = useDecideProposal(requestId, proposal.id);
  const [note, setNote] = useState("");
  const approving = decision === "APPROVED";
  const cost = formatMoneyRON(proposal.costEUR);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await decide.mutateAsync({ decision, comment: note.trim() || undefined });
      toast.success(approving ? "Quote approved" : "Quote declined");
      onClose();
      onDecided?.();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Something went wrong.");
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{approving ? `Approve ${cost}?` : "Decline this quote?"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <p className="text-[13.5px] text-muted-foreground">
            {title} · {cost}. {approving ? "Work can start and your manager is told." : "Your manager will be asked for a new one."}
          </p>
          <Textarea
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            aria-label={approving ? "Note (optional)" : "Reason (optional)"}
            placeholder={approving ? "Add a note (optional)…" : "Why? This helps your manager send a better one."}
          />
          <DialogFooter>
            <button
              type="submit"
              disabled={decide.isPending}
              className={cn(
                "h-12 rounded-xl px-5 text-[15px] font-semibold text-white disabled:opacity-60 md:h-10 md:text-[14px]",
                approving ? "bg-primary hover:bg-primary/90" : "bg-destructive hover:bg-destructive/90",
              )}
            >
              {decide.isPending ? "Saving…" : approving ? `Approve ${cost}` : "Decline quote"}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** "Quote 1 of 3" with arrows, shown on a repair that is one of several waiting. */
export function QueueNav({ queue, currentId }: { queue: MaintenanceRequestSummary[]; currentId: string }) {
  const router = useRouter();
  const index = queue.findIndex((r) => r.id === currentId);
  if (index < 0 || queue.length < 2) return null;
  const go = (by: number) => router.replace(`/owner/maintenance/${queue[(index + by + queue.length) % queue.length].id}`);
  const arrow =
    "flex h-11 w-11 items-center justify-center rounded-[10px] border border-line-strong bg-card text-ink-2 hover:bg-muted/60 md:h-9 md:w-9";
  return (
    <nav aria-label="Quotes waiting for you" className="flex items-center gap-2.5 rounded-xl bg-warning-soft px-2 py-1.5">
      <button type="button" onClick={() => go(-1)} aria-label="Previous quote" className={arrow}>
        <ChevronLeftIcon className="h-4 w-4" aria-hidden="true" />
      </button>
      <span className="flex-1 text-center text-[13px] font-semibold text-warning-ink">
        Quote {index + 1} of {queue.length} waiting for you
      </span>
      <button type="button" onClick={() => go(1)} aria-label="Next quote" className={arrow}>
        <ChevronRightIcon className="h-4 w-4" aria-hidden="true" />
      </button>
    </nav>
  );
}

const SWIPE_AT = 90;
const LINES_SHOWN = 3;

/** One waiting quote, answerable where it is: swipe on a touch screen, or use the buttons. */
function ApprovalCard({ request }: { request: MaintenanceRequestSummary }) {
  const proposal = pendingProposal(request)!;
  const comment = useCreateComment(request.id);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [asking, setAsking] = useState(false);
  const [question, setQuestion] = useState("");
  const [allLines, setAllLines] = useState(false);
  const [dx, setDx] = useState(0);
  const start = useRef<{ x: number; y: number; sideways: boolean } | null>(null);

  const href = `/owner/maintenance/${request.id}`;
  const title = cleanTitle(request.title, request.apartment?.name);
  const lines = proposal.lineItems ?? [];
  const shown = allLines ? lines : lines.slice(0, LINES_SHOWN);
  const days = Math.max(0, calendarDaysBetween(proposal.createdAt));

  function release() {
    if (start.current?.sideways && Math.abs(dx) >= SWIPE_AT) setDecision(dx > 0 ? "APPROVED" : "REJECTED");
    start.current = null;
    setDx(0);
  }

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    try {
      await comment.mutateAsync({ body: question.trim(), proposalId: proposal.id });
      toast.success("Question sent");
      setQuestion("");
      setAsking(false);
    } catch {
      toast.error("Could not send the question");
    }
  }

  return (
    <li className="relative overflow-hidden rounded-2xl">
      {/* What the swipe will do, revealed behind the card. */}
      <div
        aria-hidden="true"
        className={cn(
          "absolute inset-0 flex items-center px-5 text-[14px] font-semibold text-white",
          dx > 0 ? "justify-start bg-primary" : "justify-end bg-destructive",
          dx === 0 && "invisible",
        )}
      >
        {dx > 0 ? (
          <>
            <CheckIcon className="mr-1.5 h-5 w-5" /> Approve
          </>
        ) : (
          <>
            Decline <XIcon className="ml-1.5 h-5 w-5" />
          </>
        )}
      </div>

      <article
        aria-label={`${title}, ${formatMoneyRON(proposal.costEUR)}`}
        style={{ transform: dx ? `translateX(${dx}px)` : undefined }}
        className={cn(
          "relative flex touch-pan-y flex-col gap-3 rounded-2xl border border-border bg-card p-4",
          dx === 0 && "transition-transform",
        )}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" || (e.target as HTMLElement).closest("button, a, textarea")) return;
          start.current = { x: e.clientX, y: e.clientY, sideways: false };
        }}
        onPointerMove={(e) => {
          const from = start.current;
          if (!from) return;
          const moveX = e.clientX - from.x;
          if (!from.sideways) {
            if (Math.abs(moveX) < 12 || Math.abs(moveX) < Math.abs(e.clientY - from.y)) return;
            from.sideways = true;
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          setDx(Math.max(-150, Math.min(150, moveX)));
        }}
        onPointerUp={release}
        onPointerCancel={() => {
          start.current = null;
          setDx(0);
        }}
      >
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <Link href={href} className="block truncate text-[15px] font-semibold hover:underline">
              {title}
            </Link>
            <p className="mt-0.5 truncate text-[13px] font-medium text-ink-2">{formatApartment(request.apartment?.name)}</p>
            <p className="mt-px truncate text-[12px] text-muted-foreground">
              {request.urgent && <span className="font-semibold text-destructive">Urgent · </span>}
              {proposal.contractorName ? `${proposal.contractorName} · ` : ""}
              {days === 0 ? "sent today" : `waiting ${days} ${days === 1 ? "day" : "days"}`}
            </p>
          </div>
          <span className="font-mono-tabular font-mono text-[18px] font-semibold whitespace-nowrap">{formatMoneyRON(proposal.costEUR)}</span>
        </div>

        {lines.length > 0 ? (
          <ul className="flex flex-col gap-1 border-t border-divider pt-2.5 text-[13px]">
            {shown.map((line) => (
              <li key={line.id} className="flex justify-between gap-3">
                <span className="min-w-0 break-words text-muted-foreground">{line.description}</span>
                <span className="font-mono-tabular font-mono whitespace-nowrap">{formatMoneyRON(line.priceEUR)}</span>
              </li>
            ))}
            {lines.length > LINES_SHOWN && (
              <li>
                <button type="button" onClick={() => setAllLines((v) => !v)} className="h-9 text-[12.5px] font-semibold text-accent-foreground">
                  {allLines ? "Show fewer" : `Show all ${lines.length} items`}
                </button>
              </li>
            )}
          </ul>
        ) : (
          proposal.description && (
            <p className="line-clamp-3 border-t border-divider pt-2.5 text-[13px] break-words text-muted-foreground">{proposal.description}</p>
          )
        )}

        <div className="grid grid-cols-[1fr_1.8fr] gap-2 md:flex md:justify-end">
          <button
            type="button"
            onClick={() => setDecision("REJECTED")}
            className="h-11 rounded-xl border border-[#efc9c5] px-4 text-[14px] font-semibold text-destructive hover:bg-danger-soft md:h-10 dark:border-destructive/40"
          >
            Decline
          </button>
          <button
            type="button"
            onClick={() => setDecision("APPROVED")}
            className="h-11 rounded-xl bg-primary px-5 text-[14px] font-semibold text-white hover:bg-primary/90 md:order-last md:h-10"
          >
            Approve
          </button>
          <button
            type="button"
            aria-expanded={asking}
            onClick={() => setAsking((v) => !v)}
            className="col-span-2 h-11 text-[13.5px] font-semibold text-accent-foreground md:order-first md:mr-auto md:h-10"
          >
            Ask a question
          </button>
        </div>

        {asking && (
          <form onSubmit={ask} className="flex flex-col gap-2">
            <Textarea
              autoFocus
              rows={3}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              aria-label="Your question for the manager"
              placeholder="Your question for the manager"
            />
            <button
              type="submit"
              disabled={comment.isPending || !question.trim()}
              className="h-11 self-end rounded-xl bg-foreground px-4 text-[13.5px] font-semibold text-background disabled:opacity-50 md:h-9"
            >
              Send question
            </button>
          </form>
        )}
      </article>

      {decision && (
        <DecideQuoteDialog requestId={request.id} proposal={proposal} title={title} decision={decision} onClose={() => setDecision(null)} />
      )}
    </li>
  );
}

/** Pinned above the Owner's repairs: every quote that needs an answer, without opening any. */
export function ApprovalQueue({ queue }: { queue: MaintenanceRequestSummary[] }) {
  if (queue.length === 0) return null;
  const total = queue.reduce((sum, r) => sum + Number(pendingProposal(r)!.costEUR), 0);
  return (
    <section aria-label="Waiting for your approval" className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="text-[16px] font-semibold">Waiting for your approval · {queue.length}</h2>
        <span className="font-mono-tabular font-mono text-[13px] font-semibold whitespace-nowrap text-muted-foreground">
          {formatMoneyRON(total)}
        </span>
      </div>
      {queue.length > 1 && <p className="text-[12.5px] text-muted-foreground md:hidden">Swipe right to approve, left to decline.</p>}
      <ul className="flex flex-col gap-3">
        {queue.map((r) => (
          <ApprovalCard key={r.id} request={r} />
        ))}
      </ul>
    </section>
  );
}
