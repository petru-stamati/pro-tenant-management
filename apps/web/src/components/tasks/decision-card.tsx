"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { FileTextIcon } from "lucide-react";
import { useTask, useUpdateTask, useCreateTaskComment, type AssignedToRole, type TaskStatus } from "@/hooks/use-tasks";
import { useCreateComment, useDecideProposal, type MaintenanceRequestSummary } from "@/hooks/use-maintenance";
import { useDocuments } from "@/hooks/use-documents";
import { openDocument } from "@/lib/document-viewer";
import { TaskTypeIcon } from "@/components/tasks/task-type-icon";
import { DecideQuoteDialog } from "@/components/repairs/approval-queue";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api-client";
import { calendarDaysBetween, dateFormatter, formatEUR, formatMoneyRON, unitFirst } from "@/lib/format";
import { latestProposal, type WorkItem } from "@/lib/work-items";

interface Fact {
  label: string;
  value: string;
}

interface Reply {
  /** Which button opened the text box. */
  id: string;
  placeholder: string;
  submit: string;
  required: boolean;
  send: (text: string) => Promise<void>;
}

const primaryButton = "h-11 rounded-[11px] bg-primary px-3 text-[14px] font-semibold whitespace-nowrap md:px-5 text-white hover:bg-primary/90 disabled:opacity-60 md:h-[42px] md:rounded-[10px]";
const outlineButton =
  "flex h-11 items-center justify-center rounded-[11px] border border-line-strong bg-card px-[18px] text-[14px] font-medium text-foreground hover:bg-muted/60 disabled:opacity-60 md:h-[42px] md:rounded-[10px]";
const declineButton = "h-[42px] rounded-[10px] px-3.5 text-[14px] font-medium text-destructive hover:bg-danger-soft disabled:opacity-60";

async function attempt(action: () => Promise<unknown>, done: string) {
  try {
    await action();
    toast.success(done);
    return true;
  } catch (err) {
    toast.error(err instanceof ApiError ? err.message : "Something went wrong.");
    return false;
  }
}

function CardShell({
  item,
  title,
  subject,
  waitingSince,
  description,
  facts,
  extra,
  buttons,
  compactButtons,
  link,
  reply,
  onCloseReply,
  busy,
}: {
  item: WorkItem;
  title: React.ReactNode;
  subject: string | null;
  waitingSince: string;
  description: string;
  facts: Fact[];
  extra?: React.ReactNode;
  buttons: React.ReactNode;
  compactButtons: React.ReactNode;
  link?: React.ReactNode;
  reply: Reply | null;
  onCloseReply: () => void;
  busy: boolean;
}) {
  const [text, setText] = useState("");
  const days = Math.max(0, calendarDaysBetween(waitingSince));

  async function handleReply(e: React.FormEvent) {
    e.preventDefault();
    if (!reply || (reply.required && !text.trim())) return;
    await reply.send(text.trim());
    setText("");
  }

  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-[0_2px_8px_rgba(20,23,15,.04)] md:gap-4 md:px-6 md:py-[22px]">
      <div className="flex items-start gap-3 md:gap-4">
        <TaskTypeIcon type={item.type} size={44} className="rounded-xl" />
        <div className="min-w-0 flex-1">
          <h3 className="text-[16px] font-semibold md:text-[19px] md:tracking-[-0.3px]">{title}</h3>
          <p className="mt-1 truncate text-[13px] text-muted-foreground md:text-[13.5px] md:font-medium md:text-ink-2">
            <span className="md:hidden">{unitFirst(item.apartment)}</span>
            <span className="max-md:hidden">{item.apartment}</span>
            {subject ? ` · ${subject}` : ""}
          </p>
        </div>
        <span className="hidden rounded-full bg-warning-soft px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap text-warning-ink md:inline-block">
          Waiting {days} {days === 1 ? "day" : "days"}
        </span>
      </div>

      {description && <p className="hidden text-[14px] leading-[1.55] whitespace-pre-line text-ink-2 md:block md:pl-[60px]">{description}</p>}

      {facts.length > 0 && (
        <>
          <dl className="ml-[60px] hidden grid-cols-3 gap-3 rounded-xl bg-background px-4 py-3.5 md:grid">
            {facts.map((f) => (
              <div key={f.label} className="min-w-0">
                <dt className="text-[10.5px] font-semibold tracking-[1.1px] text-muted-foreground uppercase">{f.label}</dt>
                <dd className="font-mono-tabular mt-1 truncate font-mono text-[15px] font-semibold">{f.value}</dd>
              </div>
            ))}
          </dl>
          <div className="flex items-center justify-between gap-3 rounded-[10px] bg-background px-3 py-2.5 md:hidden">
            <span className="text-[12.5px] font-medium text-muted-foreground">{facts[0].label}</span>
            <span className="font-mono-tabular font-mono text-[14px] font-semibold whitespace-nowrap">{facts[0].value}</span>
          </div>
        </>
      )}

      {extra && <div className="hidden md:block md:pl-[60px]">{extra}</div>}

      <div className="hidden flex-wrap items-center gap-2.5 md:flex md:pl-[60px]">
        {buttons}
        <span className="flex-1" />
        {link}
      </div>
      <div className="grid grid-cols-2 gap-2 md:hidden">{compactButtons}</div>

      {reply && (
        <form onSubmit={handleReply} className="flex flex-col gap-2 md:pl-[60px]">
          <Textarea
            autoFocus
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label={reply.placeholder}
            placeholder={reply.placeholder}
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onCloseReply} className="h-9 px-3 text-[13px] font-medium text-muted-foreground">
              Never mind
            </button>
            <button
              type="submit"
              disabled={busy || (reply.required && !text.trim())}
              className="h-9 rounded-[9px] bg-foreground px-3.5 text-[13px] font-semibold text-background disabled:opacity-50"
            >
              {reply.submit}
            </button>
          </div>
        </form>
      )}
    </article>
  );
}

function detailsLink(href: string) {
  return (
    <Link href={href} className="flex items-center gap-1.5 text-[13.5px] font-medium text-accent-foreground">
      <FileTextIcon className="h-[15px] w-[15px]" aria-hidden="true" />
      Details
    </Link>
  );
}

function RepairDecision({ item, request }: { item: WorkItem; request: MaintenanceRequestSummary }) {
  const proposal = latestProposal(request.proposals)!;
  const decide = useDecideProposal(request.id, proposal.id);
  const comment = useCreateComment(request.id);
  const [mode, setMode] = useState<"ask" | "decline" | null>(null);
  const [confirming, setConfirming] = useState(false);
  const href = `/owner/maintenance/${request.id}`;
  const cost = formatMoneyRON(proposal.costEUR);
  const lines = proposal.lineItems ?? [];
  const busy = decide.isPending || comment.isPending;

  const approve = () => attempt(() => decide.mutateAsync({ decision: "APPROVED" }), "Quote approved");

  const reply: Reply | null =
    mode === "ask"
      ? {
          id: "ask",
          placeholder: "Your question for the manager",
          submit: "Send question",
          required: true,
          send: async (text) => {
            if (await attempt(() => comment.mutateAsync({ body: text, proposalId: proposal.id }), "Question sent")) setMode(null);
          },
        }
      : mode === "decline"
        ? {
            id: "decline",
            placeholder: "Why are you declining? (optional)",
            submit: "Decline quote",
            required: false,
            send: async (text) => {
              if (await attempt(() => decide.mutateAsync({ decision: "REJECTED", comment: text || undefined }), "Quote declined"))
                setMode(null);
            },
          }
        : null;

  const facts: Fact[] = [{ label: "Cost", value: cost }];
  if (proposal.contractorName) facts.push({ label: "Contractor", value: proposal.contractorName });
  facts.push({ label: "Quote", value: `v${proposal.version} · ${dateFormatter.format(new Date(proposal.createdAt))}` });

  return (
    <>
      <CardShell
        item={item}
        title={
          <Link href={href} className="hover:underline">
            Approve repair quote
          </Link>
        }
        subject={item.title}
        waitingSince={proposal.createdAt}
        description={proposal.description}
        facts={facts}
        extra={
          lines.length > 0 && (
            <ul className="flex flex-col gap-1 text-[13px]">
              {lines.map((line) => (
                <li key={line.id} className="flex justify-between gap-4">
                  <span className="min-w-0 text-muted-foreground">{line.description}</span>
                  <span className="font-mono-tabular font-mono whitespace-nowrap">{formatMoneyRON(line.priceEUR)}</span>
                </li>
              ))}
            </ul>
          )
        }
        buttons={
          <>
            <button type="button" onClick={approve} disabled={busy} className={primaryButton}>
              Approve {cost}
            </button>
            <button type="button" onClick={() => setMode("ask")} disabled={busy} className={outlineButton}>
              Ask a question
            </button>
            <button type="button" onClick={() => setMode("decline")} disabled={busy} className={declineButton}>
              Decline
            </button>
          </>
        }
        compactButtons={
          <>
            {/* A thumb slips more easily than a mouse, so the phone asks first. */}
            <button type="button" onClick={() => setConfirming(true)} disabled={busy} className={primaryButton}>
              Approve
            </button>
            <Link href={href} className={outlineButton}>
              Details
            </Link>
          </>
        }
        link={detailsLink(href)}
        reply={reply}
        onCloseReply={() => setMode(null)}
        busy={busy}
      />
      {confirming && (
        <DecideQuoteDialog requestId={request.id} proposal={proposal} title={item.title} decision="APPROVED" onClose={() => setConfirming(false)} />
      )}
    </>
  );
}

function TaskDecision({ item, onOpen }: { item: WorkItem; onOpen: () => void }) {
  const listTask = item.task!;
  const { data: detail } = useTask(listTask.id);
  const task = detail ?? listTask;
  const update = useUpdateTask(task.id);
  const comment = useCreateTaskComment(task.id);
  const { data: documents } = useDocuments({ taskId: task.id });
  const [mode, setMode] = useState<"ask" | "changes" | "reply" | null>(null);
  const busy = update.isPending || comment.isPending;

  const isLease = task.kind === "LEASE_RENEWAL" || task.kind === "LEASE_SIGNING";
  const tenant = item.tenantName;
  const lastNote = [...(task.comments ?? [])].reverse()[0];
  const attachment = documents?.data[0];

  /** Hand the task back to the manager with an answer. */
  const answer = (status: TaskStatus, done: string, text?: string) =>
    attempt(async () => {
      if (text) await comment.mutateAsync(text);
      await update.mutateAsync({ assignedToRole: "ADMIN" satisfies AssignedToRole, status });
    }, done);

  const replyTo = (
    id: "ask" | "changes" | "reply",
    placeholder: string,
    submit: string,
    status: TaskStatus,
    done: string,
  ): Reply => ({
    id,
    placeholder,
    submit,
    required: true,
    send: async (text) => {
      if (await answer(status, done, text)) setMode(null);
    },
  });

  const reply =
    mode === "ask"
      ? replyTo("ask", "Your question for the manager", "Send question", "OPEN", "Question sent")
      : mode === "changes"
        ? replyTo("changes", "What should change?", "Send changes", "IN_PROGRESS", "Changes sent to your manager")
        : mode === "reply"
          ? replyTo("reply", "Your answer", "Send answer", "ANSWERED", "Answer sent")
          : null;

  const facts: Fact[] = [];
  if (task.lease) {
    facts.push({ label: "Current rent", value: `${formatEUR(task.lease.rentAmountEUR)} / mo` });
    facts.push({ label: "Lease ends", value: dateFormatter.format(new Date(task.lease.endDate)) });
    if (task.lease.termMonths) facts.push({ label: "Term", value: `${task.lease.termMonths} months` });
  }

  const title =
    task.kind === "LEASE_RENEWAL" ? "Confirm lease renewal" : task.kind === "LEASE_SIGNING" ? "Confirm new lease" : item.title;
  const description = isLease
    ? `Your manager sent you the ${task.kind === "LEASE_RENEWAL" ? "renewal" : "lease"}${tenant ? ` for ${tenant}` : ""}. Check the attached document, then confirm.`
    : task.description;

  const confirm = () => answer("ANSWERED", "Confirmed — your manager has been told");
  const markDone = () => attempt(() => update.mutateAsync({ status: "COMPLETED" }), "Marked done");
  const primary = isLease ? (
    <button type="button" onClick={confirm} disabled={busy} className={primaryButton}>
      {task.kind === "LEASE_RENEWAL" ? "Confirm renewal" : "Confirm"}
    </button>
  ) : (
    <button type="button" onClick={() => setMode("reply")} disabled={busy} className={primaryButton}>
      Reply
    </button>
  );

  return (
    <CardShell
      item={item}
      title={
        <button type="button" onClick={onOpen} className="text-left hover:underline">
          {title}
        </button>
      }
      subject={tenant}
      waitingSince={task.updatedAt}
      description={description}
      facts={facts}
      extra={
        lastNote && (
          <p className="rounded-xl border border-divider px-3.5 py-2.5 text-[13px] whitespace-pre-line">
            <span className="font-semibold">
              {lastNote.author ? `${lastNote.author.firstName} ${lastNote.author.lastName}` : "Note"}:
            </span>{" "}
            {lastNote.body}
          </p>
        )
      }
      buttons={
        <>
          {primary}
          {isLease ? (
            <>
              <button type="button" onClick={() => setMode("ask")} disabled={busy} className={outlineButton}>
                Ask a question
              </button>
              <button type="button" onClick={() => setMode("changes")} disabled={busy} className={declineButton}>
                Suggest changes
              </button>
            </>
          ) : (
            <button type="button" onClick={markDone} disabled={busy} className={outlineButton}>
              Mark done
            </button>
          )}
        </>
      }
      compactButtons={
        <>
          {primary}
          <button type="button" onClick={onOpen} className={outlineButton}>
            Details
          </button>
        </>
      }
      link={
        attachment && (
          <button
            type="button"
            onClick={() => openDocument(attachment.id, attachment.fileName)}
            className="flex max-w-[220px] items-center gap-1.5 text-[13.5px] font-medium text-accent-foreground"
          >
            <FileTextIcon className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />
            <span className="truncate">{task.kind === "LEASE_RENEWAL" ? "Signed addendum" : attachment.fileName}</span>
          </button>
        )
      }
      reply={reply}
      onCloseReply={() => setMode(null)}
      busy={busy}
    />
  );
}

/** One thing waiting on the Owner, decidable without leaving the list. */
export function DecisionCard({ item, onOpen }: { item: WorkItem; onOpen: () => void }) {
  if (item.request && latestProposal(item.request.proposals)) return <RepairDecision item={item} request={item.request} />;
  if (item.task) return <TaskDecision item={item} onOpen={onOpen} />;
  return null;
}
