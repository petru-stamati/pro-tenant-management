"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDownIcon, ChevronRightIcon, CircleCheckIcon } from "lucide-react";
import { useWorkItems } from "@/hooks/use-work-items";
import { useScope } from "@/lib/scope-context";
import { calendarDaysBetween, shortDate, splitUnit } from "@/lib/format";
import { approvedContractor, type WorkItem } from "@/lib/work-items";
import { Slash } from "@/components/ui/slash";
import { DecisionCard } from "@/components/tasks/decision-card";
import { NewTaskDialog } from "@/components/tasks/new-task-dialog";
import { TASK_TYPE } from "@/components/tasks/task-type-icon";
import { SkeletonRows } from "@/components/tasks/task-row";
import { TaskPanel } from "@/components/tasks/task-panel";
import { cn } from "@/lib/utils";

type Segment = "decide" | "progress" | "done";

const DONE_WINDOW_DAYS = 90;

/** What's happening with something the Owner doesn't have to act on, in plain words. */
function statusSentence(item: WorkItem): { text: string; dot: string } {
  const working = (text: string) => ({ text, dot: "bg-info" });
  if (item.request) {
    const contractor = approvedContractor(item.request.proposals);
    switch (item.request.status) {
      case "REPORTED":
        return working("Waiting to be inspected");
      case "TRIAGED":
      case "PROPOSAL_CREATED":
        return working("Your manager is preparing a quote");
      case "IN_PROGRESS":
        return working(contractor ? `${contractor} is working on it` : "Work in progress");
      case "REPAIRED":
        return working("Repaired, being checked");
      default:
        return working("With your manager");
    }
  }
  const task = item.task!;
  if (task.kind === "LEASE_RENEWAL") {
    return working(task.status === "ANSWERED" ? "You confirmed, being finalised" : "Your manager is preparing the renewal");
  }
  if (task.kind === "LEASE_SIGNING") return working("Gathering documents for signature");
  if (task.kind === "MOVE_OUT_INSPECTION") return working("Inspecting after move-out");
  if (task.status === "ANSWERED") return working("Answered, with your manager");
  return working(task.status === "IN_PROGRESS" ? "In progress" : "With your manager");
}

function SectionHeading({ slash, title, hint }: { slash: string; title: string; hint?: string }) {
  return (
    <div className="mt-1.5 flex items-center gap-2.5">
      <Slash height={15} className={slash} />
      <h2 className="text-[16px] font-semibold">{title}</h2>
      {hint && <span className="text-[13px] text-muted-foreground">{hint}</span>}
    </div>
  );
}

export function OwnerTasks() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const scope = useScope();
  const { items, isLoading } = useWorkItems("OWNER");
  const openTaskId = searchParams.get("task");

  const [segment, setSegment] = useState<Segment>("decide");
  const [doneExpanded, setDoneExpanded] = useState(false);
  const [showOlder, setShowOlder] = useState(false);

  const inScope = items.filter((i) => !scope?.apartmentId || i.apartmentId === scope.apartmentId);
  const open = inScope.filter((i) => i.state === "open");
  const oldestFirst = (a: WorkItem, b: WorkItem) => a.createdAt.localeCompare(b.createdAt);
  // Quotes awaiting approval lead the list; then the oldest first.
  const decide = open
    .filter((i) => i.party === "You")
    .sort((a, b) => Number(b.kind === "maintenance") - Number(a.kind === "maintenance") || oldestFirst(a, b));
  const handling = open.filter((i) => i.party !== "You").sort(oldestFirst);
  const closed = inScope
    .filter((i) => i.state !== "open")
    .sort((a, b) => (b.closedAt ?? "").localeCompare(a.closedAt ?? ""));
  const recent = closed.filter((i) => calendarDaysBetween(i.closedAt ?? i.createdAt) <= DONE_WINDOW_DAYS);
  const done = showOlder ? closed : recent;

  function setTask(id: string | null) {
    const params = new URLSearchParams(searchParams.toString());
    if (id) params.set("task", id);
    else params.delete("task");
    const qs = params.toString();
    router[id ? "push" : "replace"](qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  function openItem(item: WorkItem) {
    if (item.kind === "maintenance") router.push(`/owner/maintenance/${item.id}`);
    else setTask(item.id);
  }


  const readOnlyRow = (item: WorkItem) => {
    const Icon = TASK_TYPE[item.type].icon;
    const closedRow = item.state !== "open";
    const status = closedRow
      ? { text: item.state === "cancelled" ? "Cancelled" : "Done", dot: item.state === "cancelled" ? "bg-destructive" : "bg-primary" }
      : statusSentence(item);
    const date = shortDate(closedRow ? (item.closedAt ?? item.createdAt) : item.createdAt);
    return (
      <li key={item.key} className="border-b border-divider last:border-0">
        <button type="button" onClick={() => openItem(item)} className="block w-full text-left hover:bg-surface-2">
          {/* Phone */}
          <span className="flex items-center gap-3 px-3.5 py-3 md:hidden">
            <span className={cn("h-2 w-2 shrink-0 rounded-full", status.dot)} aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] font-semibold">
                {item.title}
                {item.apartmentId && ` · ${splitUnit(item.apartment).unit ?? item.apartment.split(" · ").pop()}`}
              </span>
              <span className="block truncate text-[12px] text-muted-foreground">{status.text}</span>
            </span>
            <ChevronRightIcon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </span>
          {/* Desktop */}
          <span className="hidden grid-cols-[32px_minmax(0,1fr)_minmax(0,1fr)_92px] items-center gap-x-3.5 px-5 py-3.5 md:grid">
            <span className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-secondary">
              <Icon className="h-[15px] w-[15px] text-ink-2" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[14px] font-semibold">{item.title}</span>
              <span className="mt-0.5 block truncate text-[12.5px] text-muted-foreground">{item.apartment}</span>
            </span>
            <span className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-ink-2">
              <span className={cn("h-2 w-2 shrink-0 rounded-full", status.dot)} aria-hidden="true" />
              <span className="truncate">{status.text}</span>
            </span>
            <span className="text-right font-mono text-[12.5px] font-medium whitespace-nowrap text-muted-foreground">{date}</span>
          </span>
        </button>
      </li>
    );
  };

  const olderToggle = closed.length > recent.length && (
    <button
      type="button"
      onClick={() => setShowOlder((v) => !v)}
      className="w-full border-t border-divider px-5 py-3 text-left text-[13px] font-medium text-accent-foreground"
    >
      {showOlder ? "Hide older" : `Show ${closed.length - recent.length} older`}
    </button>
  );

  const segments: { id: Segment; label: string }[] = [
    { id: "decide", label: `To decide · ${decide.length}` },
    { id: "progress", label: `In progress · ${handling.length}` },
    { id: "done", label: "Done" },
  ];

  return (
    <div className="max-w-[980px] md:flex md:flex-col md:gap-[22px] lg:px-2">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.6px] md:text-[34px] md:tracking-[-0.9px]">Tasks</h1>
          <p className="mt-1.5 hidden text-[15px] text-muted-foreground md:block">
            {decide.length === 0 ? (
              <>Nothing is waiting for you.</>
            ) : (
              <>
                <b className="font-semibold text-foreground">
                  {decide.length} {decide.length === 1 ? "decision" : "decisions"}
                </b>{" "}
                {decide.length === 1 ? "is" : "are"} waiting for you.
              </>
            )}{" "}
            {handling.length > 0 && <>Your manager is handling {decide.length ? "the other " : ""}{handling.length}.</>}
          </p>
        </div>
        <NewTaskDialog role="OWNER" triggerClassName="h-10 rounded-[10px] px-[18px] text-[13.5px] font-semibold" />
      </div>

      <div role="group" aria-label="Show" className="mt-3.5 grid grid-cols-3 gap-1 rounded-xl bg-muted p-1 md:hidden">
        {segments.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={segment === s.id}
            onClick={() => setSegment(s.id)}
            className={cn(
              "h-[34px] rounded-[9px] text-[13px] whitespace-nowrap",
              segment === s.id ? "bg-card font-semibold shadow-sm" : "font-medium text-ink-2",
            )}
          >
            {s.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="mt-3 overflow-hidden rounded-2xl border border-border bg-card md:mt-0">
          <SkeletonRows count={4} />
        </div>
      ) : (
        <>
          <section
            aria-label="Needs your decision"
            className={cn("mt-3 flex-col gap-3 md:mt-0 md:flex md:gap-[22px]", segment === "decide" ? "flex" : "hidden")}
          >
            <div className="hidden md:block">
              <SectionHeading slash="bg-primary" title="Needs your decision" />
            </div>
            {decide.map((item) => (
              <DecisionCard key={item.key} item={item} onOpen={() => openItem(item)} />
            ))}
            {decide.length === 0 && (
              <p className="rounded-2xl border border-border bg-card px-5 py-6 text-[14px] text-muted-foreground">
                Nothing needs your decision right now.
              </p>
            )}
          </section>

          <section
            aria-label="Your manager is on it"
            className={cn("mt-4 flex-col gap-2.5 md:mt-0 md:flex md:gap-[22px]", segment === "done" ? "hidden" : "flex")}
          >
            <div className="hidden md:block">
              <SectionHeading slash="bg-info" title="Your manager is on it" hint="Nothing to do, just so you know" />
            </div>
            <h2 className="px-1 text-[10.5px] font-semibold tracking-[1.2px] text-muted-foreground uppercase md:hidden">
              Your manager is on it
            </h2>
            <div className="overflow-hidden rounded-2xl border border-border bg-card">
              <ul>{handling.map(readOnlyRow)}</ul>
              {handling.length === 0 && <p className="px-5 py-5 text-[13px] text-muted-foreground">Nothing in progress.</p>}
              <div className="hidden md:block">
                <button
                  type="button"
                  aria-expanded={doneExpanded}
                  onClick={() => setDoneExpanded((v) => !v)}
                  className="flex w-full items-center gap-2.5 border-t border-divider bg-surface-2 px-5 py-3.5 text-left"
                >
                  <CircleCheckIcon className="h-4 w-4 text-accent-foreground" aria-hidden="true" />
                  <span className="text-[14px] font-semibold">Done recently</span>
                  <span className="rounded-full bg-muted px-2 py-px font-mono text-[11px] font-semibold text-ink-2">{recent.length}</span>
                  <span className="flex-1" />
                  <span className="text-[13px] font-medium text-accent-foreground">{doneExpanded ? "Hide" : "Show"}</span>
                  <ChevronDownIcon
                    className={cn("h-[15px] w-[15px] text-accent-foreground", doneExpanded && "rotate-180")}
                    aria-hidden="true"
                  />
                </button>
                {doneExpanded && (
                  <>
                    <ul className="border-t border-divider">{done.map(readOnlyRow)}</ul>
                    {olderToggle}
                  </>
                )}
              </div>
            </div>
          </section>

          <section
            aria-label="Done"
            className={cn("mt-3 overflow-hidden rounded-2xl border border-border bg-card md:hidden", segment !== "done" && "hidden")}
          >
            <ul>{done.map(readOnlyRow)}</ul>
            {done.length === 0 && <p className="px-5 py-5 text-[13px] text-muted-foreground">Nothing finished lately.</p>}
            {olderToggle}
          </section>
        </>
      )}

      <TaskPanel selection={openTaskId ? { kind: "task", id: openTaskId } : null} role="OWNER" onClose={() => setTask(null)} />
    </div>
  );
}
