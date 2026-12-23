"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { Building2Icon, ChevronRightIcon, CircleXIcon, EllipsisIcon, WrenchIcon } from "lucide-react";
import { useIsMobile } from "@/hooks/use-is-mobile";
import { MobileTopActions, TopBarButton } from "@/components/mobile/chrome-context";
import { mCard, mLabel } from "@/components/mobile/parts";
import { RepairProgress } from "@/components/mobile/repair-progress";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
  useCreateComment,
  useMaintenanceComments,
  useMaintenanceRequest,
  type MaintenanceRequestDetail,
  type MaintenanceProposal,
} from "@/hooks/use-maintenance";
import { Slash } from "@/components/ui/slash";
import { Textarea } from "@/components/ui/textarea";
import { RepairPhotos } from "@/components/tasks/repair-photos";
import {
  RepairStepper,
  inStageSince,
  repairEvents,
  repairStage,
  repairStep,
  reportedBy,
  useRepairActions,
  waitingSince,
  type RepairAction,
} from "@/components/tasks/repair-shared";
import { calendarDaysBetween, dateFormatter, formatApartment, formatMoneyRON, shortDate } from "@/lib/format";
import { approvedContractor, cleanTitle, latestProposal, type Party } from "@/lib/work-items";
import { cn } from "@/lib/utils";

export default function MaintenanceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data: request, isError } = useMaintenanceRequest(id);

  if (!request) {
    return <p className="text-sm text-muted-foreground">{isError ? "This repair could not be loaded." : "Loading…"}</p>;
  }
  return <RepairDetail key={request.id} request={request} />;
}

const PILL_TONE: Record<Party, string> = {
  You: "bg-accent text-accent-foreground",
  Owner: "bg-info-soft text-info",
  Manager: "bg-info-soft text-info",
  Tenant: "bg-warning-soft text-warning-ink",
  Contractor: "bg-muted text-ink-2",
};

const card = "rounded-2xl border border-border bg-card";
const eyebrow = "text-[10.5px] font-semibold tracking-[1.2px] text-muted-foreground uppercase";

function RepairDetail({ request }: { request: MaintenanceRequestDetail }) {
  const { run, dialogs, busy } = useRepairActions(request);
  const mobile = useIsMobile();
  const step = repairStep(request);
  const open = request.status !== "COMPLETED" && request.status !== "CANCELLED";
  const title = cleanTitle(request.title, request.apartment.name);
  const by = reportedBy(request);
  const proposal = latestProposal(request.proposals);
  const contractor = approvedContractor(request.proposals) ?? proposal?.contractorName;
  const tenant = request.apartment.currentLease?.tenant;
  const events = repairEvents(request);
  const pill = step.party
    ? PILL_TONE[step.party]
    : request.status === "CANCELLED"
      ? "bg-danger-soft text-destructive"
      : "bg-accent text-accent-foreground";

  const facts = [
    request.owner && { label: "Owner", value: request.owner.companyName },
    tenant && { label: "Tenant", value: `${tenant.firstName} ${tenant.lastName}` },
    contractor && { label: "Contractor", value: contractor },
    { label: "Reported", value: dateFormatter.format(new Date(request.createdAt)) },
  ].filter((f): f is { label: string; value: string } => !!f);

  const activity = (
    <section className={cn(card, "px-4 py-4 md:px-5 md:py-[18px]")}>
      <h2 className="mb-3 text-[15px] font-semibold">Activity</h2>
      <ol>
        {events.map((e) => (
          <li key={e.id} className="flex gap-2.5 py-1.5">
            <span aria-hidden="true" className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", e.dot)} />
            <div className="min-w-0">
              <p className="text-[13px] font-medium break-words">{e.text}</p>
              <p className="font-mono text-[12px] text-muted-foreground">{e.at}</p>
            </div>
          </li>
        ))}
        {events.length === 0 && <li className="text-[13px] text-muted-foreground">Opened {shortDate(inStageSince(request))}</li>}
      </ol>
    </section>
  );

  if (mobile) {
    const since = Math.max(0, calendarDaysBetween(inStageSince(request)));
    const canQuote = ["TRIAGED", "PROPOSAL_CREATED", "PENDING_OWNER_APPROVAL"].includes(request.status);
    return (
      <div className="flex flex-col gap-3.5">
        {open && (
          <MobileTopActions>
            <DropdownMenu>
              <DropdownMenuTrigger render={<TopBarButton aria-label="More actions" />}>
                <EllipsisIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-auto min-w-48">
                {canQuote && <DropdownMenuItem onClick={() => run("quote")}>{proposal ? "New quote version" : "Send quote"}</DropdownMenuItem>}
                <DropdownMenuItem variant="destructive" onClick={() => run("cancel")}>
                  Cancel this repair
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </MobileTopActions>
        )}

        <div>
          {request.urgent && open && (
            <span className="mb-1.5 inline-block rounded-md bg-danger-soft px-2 py-0.5 text-[11px] font-semibold tracking-wide text-destructive uppercase">
              Urgent
            </span>
          )}
          <h1 className="font-heading text-[24px] leading-tight font-semibold tracking-[-0.5px] break-words">{title}</h1>
          <p className="mt-1 text-[13.5px] text-muted-foreground">
            {formatApartment(request.apartment.name)} · Reported {shortDate(request.createdAt)}
          </p>
        </div>

        <RepairProgress
          status={request.status}
          label={repairStage(request.status)?.label}
          note={open ? (since === 0 ? "today" : `${since} ${since === 1 ? "day" : "days"}`) : undefined}
        />

        <section className="rounded-2xl bg-[#14170f] p-4 text-white dark:border dark:border-border">
          <p className="text-[10px] font-semibold tracking-[1.2px] text-[#b5bab2] uppercase">Next step</p>
          <h2 className="mt-1.5 text-[17px] leading-[1.3] font-semibold">{step.headline}</h2>
          {open && <p className="mt-1 text-[12.5px] text-[#b5bab2]">{waitingSince(request)}</p>}
          {step.primary && (
            <div className={cn("mt-3.5 grid gap-2", step.secondary && "grid-cols-2")}>
              <NextButton action={step.primary} onRun={run} disabled={busy} primary />
              {step.secondary && (
                <NextButton action={{ ...step.secondary, label: "Record approval" }} onRun={run} disabled={busy} />
              )}
            </div>
          )}
        </section>

        <section className={cn(mCard, "p-4")}>
          <h2 className={cn(mLabel, "mb-1.5 font-sans")}>What happened</h2>
          <p className="text-[14.5px] leading-[1.55] break-words whitespace-pre-line">{request.description}</p>
          <dl className="mt-3 border-t border-divider pt-1">
            {facts
              .filter((f) => f.label !== "Reported")
              .map((f) => (
                <div key={f.label} className="flex justify-between gap-3 py-1.5 text-[13px]">
                  <dt className="text-muted-foreground">{f.label}</dt>
                  <dd className="min-w-0 truncate text-right font-medium">{f.value}</dd>
                </div>
              ))}
          </dl>
        </section>

        {proposal && <QuoteCard request={request} proposal={proposal} onNewVersion={() => run("quote")} />}
        <RepairPhotos request={request} />
        {activity}
        <Discussion requestId={request.id} />

        {open && (
          <button type="button" onClick={() => run("cancel")} className="flex h-11 items-center justify-center gap-1.5 text-[13.5px] font-medium text-destructive">
            <CircleXIcon className="h-4 w-4" aria-hidden="true" />
            Cancel this repair
          </button>
        )}
        {dialogs}
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-[22px] lg:px-2">
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-muted-foreground">
        <Link href="/pm/tasks" className="text-accent-foreground">
          Tasks
        </Link>
        <ChevronRightIcon className="h-[13px] w-[13px] shrink-0" aria-hidden="true" />
        <Link href="/pm/maintenance" className="hover:underline">
          Repairs
        </Link>
        <ChevronRightIcon className="h-[13px] w-[13px] shrink-0" aria-hidden="true" />
        <span aria-current="page" className="truncate text-foreground">
          {title}
        </span>
      </nav>

      <div className="flex flex-wrap items-start gap-5">
        <span aria-hidden="true" className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-[14px] bg-warning-soft text-warning-ink">
          <WrenchIcon className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-[32px] leading-tight font-semibold tracking-[-0.8px]">{title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[14px] text-muted-foreground">
            <span className="flex items-center gap-1.5 font-medium whitespace-nowrap text-foreground">
              <Building2Icon className="h-[15px] w-[15px]" aria-hidden="true" />
              {formatApartment(request.apartment.name)}
            </span>
            <span>
              Reported {dateFormatter.format(new Date(request.createdAt))}
              {by ? ` by ${by}` : ""}
            </span>
            {request.owner && <span>{request.owner.companyName}</span>}
            {request.urgent && open && (
              <span className="flex items-center gap-1.5 font-semibold text-destructive">
                <Slash width={4} height={14} className="bg-destructive" />
                Urgent
              </span>
            )}
          </div>
        </div>
        <span className={cn("inline-flex h-[34px] items-center gap-2 rounded-full px-3.5 text-[13px] font-semibold whitespace-nowrap", pill)}>
          <span aria-hidden="true" className="h-[7px] w-[7px] rounded-full bg-current" />
          {step.status}
        </span>
      </div>

      <div className="rounded-[14px] border border-border bg-card px-6 py-[18px]">
        <RepairStepper status={request.status} />
      </div>

      <div className="grid grid-cols-1 items-start gap-[22px] lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="order-2 flex min-w-0 flex-col gap-[22px] lg:order-1">
          <section className={cn(card, "px-6 py-[22px]")}>
            <h2 className={cn(eyebrow, "mb-2 font-sans")}>What happened</h2>
            <p className="text-[15px] leading-[1.6] break-words whitespace-pre-line">{request.description}</p>
          </section>

          {proposal && <QuoteCard request={request} proposal={proposal} onNewVersion={() => run("quote")} />}

          <RepairPhotos request={request} />

          <Discussion requestId={request.id} />
        </div>

        <div className="order-1 flex flex-col gap-4 lg:order-2">
          <section className="relative overflow-hidden rounded-2xl bg-[#14170f] px-[22px] py-5 text-white dark:border dark:border-border">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-10 -right-5 h-[200px] w-10 bg-primary opacity-35"
              style={{ transform: "skewX(-16deg)" }}
            />
            <p className="text-[10.5px] font-semibold tracking-[1.2px] text-[#b5bab2] uppercase">Next step</p>
            <h2 className="relative mt-2 text-[18px] leading-[1.3] font-semibold">{step.headline}</h2>
            {open && <p className="relative mt-1.5 text-[13px] text-[#b5bab2]">{waitingSince(request)}</p>}
            {step.primary && (
              <div className="relative mt-4 flex flex-col gap-2">
                <NextButton action={step.primary} onRun={run} disabled={busy} primary />
                {step.secondary && <NextButton action={step.secondary} onRun={run} disabled={busy} />}
              </div>
            )}
          </section>

          <dl className={cn(card, "px-5 py-1.5")}>
            {facts.map((f) => (
              <div key={f.label} className="flex justify-between gap-3 border-b border-divider py-3 text-[13.5px] last:border-0">
                <dt className="text-muted-foreground">{f.label}</dt>
                <dd className="min-w-0 text-right font-medium">{f.value}</dd>
              </div>
            ))}
          </dl>

          {activity}

          {open && (
            <button
              type="button"
              onClick={() => run("cancel")}
              className="flex h-[34px] items-center gap-1.5 self-start px-1 text-[13px] font-medium text-destructive"
            >
              <CircleXIcon className="h-[15px] w-[15px]" aria-hidden="true" />
              Cancel this repair
            </button>
          )}
        </div>
      </div>
      {dialogs}
    </div>
  );
}

function NextButton({
  action,
  onRun,
  disabled,
  primary,
}: {
  action: { label: string; action: RepairAction };
  onRun: (a: RepairAction) => void;
  disabled: boolean;
  primary?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onRun(action.action)}
      className={cn(
        "h-[42px] rounded-[10px] text-[14px] text-white disabled:opacity-60 max-md:h-11 max-md:rounded-xl max-md:px-2",
        primary ? "bg-primary font-semibold hover:bg-primary/90" : "border border-[#3a403b] font-medium hover:bg-white/5",
      )}
    >
      {action.label}
    </button>
  );
}

const PROPOSAL_STATUS: Record<MaintenanceProposal["status"], { label: string; tone: string }> = {
  PENDING: { label: "Sent to owner", tone: "bg-warning-soft text-warning-ink" },
  APPROVED: { label: "Approved", tone: "bg-accent text-accent-foreground" },
  REJECTED: { label: "Declined", tone: "bg-danger-soft text-destructive" },
  SUPERSEDED: { label: "Replaced", tone: "bg-muted text-ink-2" },
};

function QuoteCard({
  request,
  proposal,
  onNewVersion,
}: {
  request: MaintenanceRequestDetail;
  proposal: MaintenanceProposal;
  onNewVersion: () => void;
}) {
  const status = PROPOSAL_STATUS[proposal.status];
  const days = Math.max(0, calendarDaysBetween(proposal.createdAt));
  const older = (request.proposals ?? []).filter((p) => p.id !== proposal.id).sort((a, b) => b.version - a.version);
  const canRevise = ["TRIAGED", "PROPOSAL_CREATED", "PENDING_OWNER_APPROVAL"].includes(request.status);
  const lines = proposal.lineItems?.length
    ? proposal.lineItems
    : [{ id: proposal.id, description: proposal.contractorName ? `Work by ${proposal.contractorName}` : "Quoted work", priceEUR: proposal.costEUR }];
  // The request description is already shown above; only print the quote's own note if it says something else.
  const note = proposal.description.trim() !== request.description.trim() ? proposal.description : null;
  const mobile = useIsMobile();
  const cell = "px-6 py-3.5 border-t border-divider";
  const amount = "text-right font-mono font-medium font-mono-tabular whitespace-nowrap";

  return (
    <section className={cn(card, "overflow-hidden")}>
      <div className="flex flex-wrap items-center gap-2.5 border-b border-divider px-4 py-3.5 md:gap-3 md:px-6 md:py-[18px]">
        <h2 className="text-[17px] font-semibold">Quote</h2>
        <span className="rounded-md bg-muted px-[7px] py-0.5 font-mono text-[11px] font-semibold text-ink-2">v{proposal.version}</span>
        <span className={cn("rounded-full px-2.5 py-[3px] text-[12px] font-semibold", status.tone)}>
          {status.label}
          {proposal.status === "PENDING" && ` · ${days === 0 ? "today" : `${days} ${days === 1 ? "day" : "days"} ago`}`}
        </span>
        <span className="flex-1" />
        {canRevise && (
          <button
            type="button"
            onClick={onNewVersion}
            className="h-[34px] rounded-[9px] border border-line-strong bg-card px-3 text-[13px] font-medium text-ink-2 hover:bg-muted/60"
          >
            + New version
          </button>
        )}
      </div>
      {note && <p className="px-4 py-3 text-[13.5px] break-words whitespace-pre-line text-muted-foreground md:px-6">{note}</p>}
      {mobile ? (
        <ul className="px-4 text-[14px]">
          {lines.map((line) => (
            <li key={line.id} className="flex justify-between gap-3 border-t border-divider py-3 first:border-t-0">
              <span className="min-w-0 break-words">{line.description}</span>
              <span className={amount}>{formatMoneyRON(line.priceEUR)}</span>
            </li>
          ))}
          <li className="flex items-center justify-between gap-3 border-t border-border py-3.5 font-semibold">
            Total
            <span className={cn(amount, "text-[19px] font-semibold")}>{formatMoneyRON(proposal.costEUR)}</span>
          </li>
        </ul>
      ) : (
      <table className="w-full border-collapse text-[14px]">
        <thead>
          <tr className="bg-surface-2">
            <th scope="col" className={cn(eyebrow, "px-6 py-2.5 text-left")}>
              Item
            </th>
            <th scope="col" className={cn(eyebrow, "px-6 py-2.5 text-right")}>
              Amount
            </th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => (
            <tr key={line.id}>
              <td className={cn(cell, "break-words")}>{line.description}</td>
              <td className={cn(cell, amount)}>{formatMoneyRON(line.priceEUR)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td className="border-t border-border px-6 py-4 font-semibold">Total</td>
            <td className="font-mono-tabular border-t border-border px-6 py-4 text-right font-mono text-[20px] font-semibold whitespace-nowrap">
              {formatMoneyRON(proposal.costEUR)}
            </td>
          </tr>
        </tfoot>
      </table>
      )}
      {older.length > 0 && (
        <details className="border-t border-divider px-4 py-3 md:px-6">
          <summary className="cursor-pointer text-[13px] font-medium text-accent-foreground">
            {older.length} earlier {older.length === 1 ? "version" : "versions"}
          </summary>
          <ul className="mt-2 flex flex-col gap-2">
            {older.map((p) => {
              const difference = Number(p.costEUR) - Number(proposal.costEUR);
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px]">
                  <span className="font-mono font-semibold">v{p.version}</span>
                  <span className="text-muted-foreground">
                    {dateFormatter.format(new Date(p.createdAt))} · {PROPOSAL_STATUS[p.status].label}
                    {p.contractorName ? ` · ${p.contractorName}` : ""}
                  </span>
                  <span className="flex-1" />
                  <span className="font-mono-tabular font-mono whitespace-nowrap">{formatMoneyRON(p.costEUR)}</span>
                  {difference !== 0 && (
                    <span className="font-mono-tabular font-mono whitespace-nowrap text-muted-foreground">
                      {difference > 0 ? "+" : "−"}
                      {formatMoneyRON(Math.abs(difference))} vs v{proposal.version}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </section>
  );
}

function Discussion({ requestId }: { requestId: string }) {
  const { data: comments } = useMaintenanceComments(requestId);
  const createComment = useCreateComment(requestId);
  const [body, setBody] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    try {
      await createComment.mutateAsync({ body });
      setBody("");
    } catch {
      toast.error("Could not post comment");
    }
  }

  return (
    <section className={cn(card, "p-4 md:px-6 md:py-5")}>
      <h2 className="mb-3 text-[17px] font-semibold">Comments</h2>
      <ul className="mb-3 flex flex-col gap-2">
        {comments?.map((c) => (
          <li key={c.id} className="rounded-xl bg-background px-3.5 py-2.5 text-[13px]">
            <p className="break-words whitespace-pre-line">{c.body}</p>
            <p className="mt-1 text-[12px] text-muted-foreground">
              {c.author ? `${c.author.firstName} ${c.author.lastName} · ` : ""}
              {dateFormatter.format(new Date(c.createdAt))}
              {c.visibleToTenant && " · visible to tenant"}
            </p>
          </li>
        ))}
        {comments?.length === 0 && <li className="text-[13px] text-muted-foreground">No comments yet.</li>}
      </ul>
      <form onSubmit={submit} className="flex flex-col gap-2">
        <Textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          aria-label="Add a comment"
          placeholder="e.g. Cleaning scheduled for the 14th, paint job still remaining…"
          rows={3}
        />
        <button
          type="submit"
          disabled={createComment.isPending || !body.trim()}
          className="h-9 self-end rounded-[9px] bg-foreground px-3.5 text-[13px] font-semibold text-background disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </section>
  );
}
