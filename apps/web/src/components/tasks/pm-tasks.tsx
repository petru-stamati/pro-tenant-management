"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowUpDownIcon,
  BriefcaseIcon,
  ChevronDownIcon,
  CircleCheckIcon,
  LayersIcon,
  PlusIcon,
  SearchIcon,
} from "lucide-react";
import { useIsMobile } from "@/hooks/use-is-mobile";
import { MobileTopActions, TopBarButton } from "@/components/mobile/chrome-context";
import { TaskCard, TaskCardSkeletons } from "@/components/mobile/task-card";
import { mButton, mTitle } from "@/components/mobile/parts";
import { useWorkItems } from "@/hooks/use-work-items";
import { useOwners } from "@/hooks/use-owners";
import { useSendReminder } from "@/hooks/use-send-reminder";
import { useScope } from "@/lib/scope-context";
import { apiFetch } from "@/lib/api-client";
import { calendarDaysBetween, shortDate, taskAge } from "@/lib/format";
import type { WorkItem, WorkType } from "@/lib/work-items";
import { Slash } from "@/components/ui/slash";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { NewTaskDialog } from "@/components/tasks/new-task-dialog";
import { ROW_GRID, SkeletonRows, TaskRow } from "@/components/tasks/task-row";
import { TASK_TYPE } from "@/components/tasks/task-type-icon";
import { TaskPanel, type PanelSelection } from "@/components/tasks/task-panel";
import { ReviewInvoicesDialog } from "@/components/invoice-upload-review";
import { cn } from "@/lib/utils";

type View = "mine" | "others" | "done";

const VIEWS: { id: View; label: string; hint: string; slash: string }[] = [
  { id: "mine", label: "Needs you", hint: "Your move", slash: "bg-primary" },
  { id: "others", label: "Waiting on others", hint: "Owner, tenant, contractor", slash: "bg-info" },
  { id: "done", label: "Done", hint: "Last 90 days", slash: "bg-line-strong" },
];

const TYPES: WorkType[] = ["lease", "repair", "utilities", "payment", "generic"];
const DONE_WINDOW_DAYS = 90;
const BATCH_MINIMUM = 3;

const toolButton =
  "flex h-8 items-center gap-2 rounded-lg border border-line-strong bg-card px-3 text-[13px] font-medium text-ink-2 hover:bg-muted/60";

export function PmTasks() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const scope = useScope();
  const { data: owners } = useOwners();
  const { items, isLoading } = useWorkItems("PM");
  const { send, remind, isPending: reminding } = useSendReminder();

  const viewParam = searchParams.get("view");
  const view: View | null = viewParam === "mine" || viewParam === "others" || viewParam === "done" ? viewParam : null;
  const taskParam = searchParams.get("task");
  const repairParam = searchParams.get("repair");
  const selection: PanelSelection | null = taskParam
    ? { kind: "task", id: taskParam }
    : repairParam
      ? { kind: "repair", id: repairParam }
      : null;

  const [query, setQuery] = useState("");
  const [type, setType] = useState<WorkType | "all">("all");
  const [newestFirst, setNewestFirst] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [doneExpanded, setDoneExpanded] = useState(false);
  const [showOlder, setShowOlder] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [searching, setSearching] = useState(false);
  const mobile = useIsMobile();

  function setParam(name: string, value: string | null, mode: "push" | "replace" = "replace") {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(name, value);
    else params.delete(name);
    const qs = params.toString();
    router[mode](qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  const ownerName = (ownerId: string | null) => owners?.data.find((o) => o.id === ownerId)?.companyName ?? "";

  const inScope = items.filter((i) => !scope?.ownerId || i.ownerId === scope.ownerId);
  const open = inScope.filter((i) => i.state === "open");
  const oldestDays = open.reduce((max, i) => Math.max(max, taskAge(i.createdAt).days), 0);

  const needle = query.trim().toLowerCase();
  const matches = (i: WorkItem) =>
    !needle ||
    [i.title, i.subline, i.apartment, i.tenantName, i.task?.apartment?.name, i.request?.apartment?.name, ownerName(i.ownerId)].some((v) =>
      v?.toLowerCase().includes(needle),
    );
  const searched = inScope.filter(matches);
  const searchedOpen = searched.filter((i) => i.state === "open");

  const ofType = (i: WorkItem) => type === "all" || i.type === type;
  const byAge = (a: WorkItem, b: WorkItem) =>
    newestFirst ? b.createdAt.localeCompare(a.createdAt) : a.createdAt.localeCompare(b.createdAt);

  const allMine = searchedOpen.filter((i) => i.party === "You");
  const allOthers = searchedOpen.filter((i) => i.party !== "You");
  const allClosed = searched
    .filter((i) => i.state !== "open")
    .sort((a, b) => (b.closedAt ?? "").localeCompare(a.closedAt ?? ""));
  const isRecent = (i: WorkItem) => calendarDaysBetween(i.closedAt ?? i.createdAt) <= DONE_WINDOW_DAYS;

  const mine = allMine.filter(ofType).sort(byAge);
  const others = allOthers.filter(ofType).sort(byAge);
  const recentDone = allClosed.filter(isRecent).filter(ofType);
  const olderDone = allClosed.filter((i) => !isRecent(i)).filter(ofType);
  const done = showOlder ? [...recentDone, ...olderDone] : recentDone;

  const counts: Record<View, number> = {
    mine: allMine.length,
    others: allOthers.length,
    done: allClosed.filter(isRecent).length,
  };

  const orderHint = newestFirst ? "Newest first" : "Oldest first";
  const groups = [
    { id: "mine" as const, title: "Needs you", hint: orderHint, slash: "bg-primary", rows: mine },
    { id: "others" as const, title: "Waiting on others", hint: "Nudge if it takes too long", slash: "bg-info", rows: others },
  ].filter((g) => (view === null || view === g.id) && g.rows.length > 0);

  const selectable = groups.flatMap((g) => g.rows).filter((i) => i.kind !== "invoices");
  const chosen = selectable.filter((i) => selected.has(i.key));
  const toRemind = chosen.filter((i) => i.action?.kind === "remind");
  // Lease tasks close by renewing or signing the lease, which needs its terms — never in bulk.
  // Repairs move through their own stages.
  const toComplete = chosen.filter((i) => i.kind === "task" && i.type !== "lease");

  // The batch hint: several open tasks of one kind that were opened the same day.
  const batches = new Map<string, WorkItem[]>();
  for (const item of searchedOpen) {
    if (item.kind === "invoices") continue;
    const key = `${item.task?.kind ?? item.type}|${new Date(item.createdAt).toDateString()}`;
    batches.set(key, [...(batches.get(key) ?? []), item]);
  }
  const batch = [...batches.values()].filter((b) => b.length >= BATCH_MINIMUM).sort((a, b) => b.length - a.length)[0];
  const batchNoun = batch?.[0].task?.kind === "LEASE_RENEWAL" ? "lease renewals" : batch ? TASK_TYPE[batch[0].type].noun : "";

  function toggle(key: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  const panelParam = (item: WorkItem) => (item.kind === "maintenance" ? "repair" : "task");

  function openItem(item: WorkItem) {
    if (item.kind === "invoices") setAssigning(true);
    else setParam(panelParam(item), item.id, "push");
  }

  function closePanel() {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("task");
    params.delete("repair");
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  function runAction(item: WorkItem) {
    if (item.action?.kind === "remind") remind(item);
    else if (item.action?.kind === "page") router.push(`/pm/maintenance/${item.id}`);
    else openItem(item);
  }

  const hrefFor = (item: WorkItem) => {
    if (item.kind === "invoices") return undefined;
    const params = new URLSearchParams(searchParams.toString());
    params.delete("task");
    params.delete("repair");
    params.set(panelParam(item), item.id);
    return `${pathname}?${params}`;
  };

  async function bulkRemind() {
    setBulkBusy(true);
    const results = await Promise.allSettled(toRemind.map(send));
    const sent = results.filter((r) => r.status === "fulfilled" && r.value > 0).length;
    const missed = results.length - sent;
    if (sent) toast.success(`${sent} ${sent === 1 ? "reminder" : "reminders"} sent`);
    if (missed) toast.error(`${missed} could not be sent`);
    setSelected(new Set());
    setBulkBusy(false);
  }

  async function bulkComplete() {
    const skipped = chosen.length - toComplete.length;
    const question = `Mark ${toComplete.length} ${toComplete.length === 1 ? "task" : "tasks"} done?${
      skipped ? ` ${skipped} lease or repair ${skipped === 1 ? "item stays" : "items stay"} open — those are closed one at a time.` : ""
    }`;
    if (!window.confirm(question)) return;
    setBulkBusy(true);
    const results = await Promise.allSettled(
      toComplete.map((i) => apiFetch(`/tasks/${i.id}`, { method: "PATCH", body: JSON.stringify({ status: "COMPLETED" }) })),
    );
    await queryClient.invalidateQueries({ queryKey: ["tasks"] });
    const failed = results.filter((r) => r.status === "rejected").length;
    if (failed) toast.error(`${failed} could not be updated`);
    else toast.success("Marked done");
    setSelected(new Set());
    setBulkBusy(false);
  }

  const row = (item: WorkItem, withSelect: boolean) => (
    <TaskRow
      key={item.key}
      item={item}
      ownerName={ownerName(item.ownerId)}
      selected={selected.has(item.key)}
      onSelect={withSelect && item.kind !== "invoices" ? (checked) => toggle(item.key, checked) : undefined}
      href={hrefFor(item)}
      onOpen={() => openItem(item)}
      onAction={() => (item.state === "open" ? runAction(item) : openItem(item))}
      busy={item.action?.kind === "remind" && reminding}
    />
  );

  const nothingForMe = !isLoading && (view === null || view === "mine") && mine.length === 0;
  const scopedOwner = scope?.ownerId ? ownerName(scope.ownerId) : "All owners";

  if (mobile) {
    // The phone always shows one of the three lists; "needs you" unless told otherwise.
    const tab: View = view ?? "mine";
    const rows = tab === "mine" ? mine : tab === "others" ? others : done;
    const card = (item: WorkItem) => (
      <TaskCard
        key={item.key}
        item={item}
        href={hrefFor(item)}
        selecting={chosen.length > 0}
        selected={selected.has(item.key)}
        onToggle={tab !== "done" && item.kind !== "invoices" ? () => toggle(item.key, !selected.has(item.key)) : undefined}
        onOpen={() => openItem(item)}
        onAction={() => (item.state === "open" ? runAction(item) : openItem(item))}
        busy={item.action?.kind === "remind" && reminding}
      />
    );
    const batchIn = batch && batch.filter((i) => (tab === "mine" ? i.party === "You" : i.party !== "You"));

    return (
      <div className={cn("flex flex-col gap-3.5", chosen.length > 0 && "pb-16")}>
        <MobileTopActions>
          <TopBarButton aria-label="Search tasks" aria-expanded={searching} onClick={() => setSearching((v) => (v ? (setQuery(""), false) : true))}>
            <SearchIcon />
          </TopBarButton>
          <NewTaskDialog
            role="PM"
            trigger={
              <TopBarButton aria-label="New task" className="!bg-primary !text-white">
                <PlusIcon />
              </TopBarButton>
            }
          />
        </MobileTopActions>

        <div>
          <h1 className={mTitle}>Tasks</h1>
          <p className="mt-1 text-[13.5px] text-muted-foreground">
            {open.length} open · <b className="font-semibold text-foreground">{open.filter((i) => i.party === "You").length} need you</b>
            {open.length > 0 && <> · oldest {oldestDays} days</>}
          </p>
        </div>

        {searching && (
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search task, apartment, tenant"
            placeholder="Task, apartment, tenant…"
            className="h-11 rounded-xl border border-line-strong bg-card px-3.5"
          />
        )}

        <div role="tablist" className="grid grid-cols-3 gap-1 rounded-[13px] bg-[#e8eae5] p-1 dark:bg-muted">
          {(
            [
              ["mine", `Needs you · ${counts.mine}`],
              ["others", `Waiting · ${counts.others}`],
              ["done", "Done"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => {
                setSelected(new Set());
                setParam("view", id);
              }}
              className={cn(
                "relative h-9 rounded-[10px] text-[13px] whitespace-nowrap after:absolute after:-inset-y-1 after:inset-x-0",
                tab === id ? "bg-card font-semibold shadow-sm" : "font-medium text-ink-2",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {/* The one row that is allowed to scroll sideways. */}
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none]">
          {(["all", ...TYPES] as const).map((t) => {
            const inTab = (i: WorkItem) => (tab === "done" ? i.state !== "open" && isRecent(i) : i.state === "open" && (tab === "mine") === (i.party === "You"));
            const n = searched.filter((i) => inTab(i) && (t === "all" || i.type === t)).length;
            if (t === "generic" && n === 0 && type !== t) return null;
            return (
              <button
                key={t}
                type="button"
                aria-pressed={type === t}
                onClick={() => setType(t)}
                className={cn(
                  "relative flex h-[34px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium whitespace-nowrap after:absolute after:-inset-y-1.5 after:inset-x-0",
                  type === t ? "border-foreground bg-foreground text-background" : "border-line-strong bg-card text-ink-2",
                )}
              >
                {t === "all" ? "All" : TASK_TYPE[t].plural}
                <span className={cn("font-mono text-[11px]", type === t ? "text-background/70" : "text-muted-foreground")}>{n}</span>
              </button>
            );
          })}
        </div>

        {batchIn && batchIn.length >= BATCH_MINIMUM && tab !== "done" && type === "all" && (
          <div className="flex items-center gap-2.5 rounded-xl border border-[#f1dcc2] bg-warning-soft py-2.5 pr-3 pl-3.5 text-[13px] leading-[1.35] text-[#5c3a10] dark:border-warning-ink/30 dark:text-warning-ink">
            <LayersIcon className="h-[17px] w-[17px] shrink-0 text-warning-ink" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <b className="font-semibold">
                {batchIn.length} {batchNoun}
              </b>
              , all {taskAge(batchIn[0].createdAt).days} days old
            </span>
            <button
              type="button"
              onClick={() => setSelected(new Set(batchIn.map((i) => i.key)))}
              className={cn(mButton("outline", "sm"), "border-warning-ink text-[#7a4510] dark:text-warning-ink")}
            >
              Select {batchIn.length}
            </button>
          </div>
        )}

        {isLoading ? (
          <TaskCardSkeletons />
        ) : (
          <>
            {rows.map(card)}
            {rows.length === 0 && (
              <p className="rounded-2xl border border-border bg-card px-4 py-6 text-[14px] text-muted-foreground">
                {tab === "mine" ? "Nothing needs you right now." : tab === "others" ? "Nothing is waiting on anyone else." : "Nothing finished lately."}
              </p>
            )}
            {tab === "done" && olderDone.length > 0 && (
              <button type="button" onClick={() => setShowOlder((v) => !v)} className={mButton("outline")}>
                {showOlder ? "Hide older" : `Show ${olderDone.length} older`}
              </button>
            )}
          </>
        )}

        {chosen.length > 0 && (
          <div className="fixed inset-x-0 bottom-[var(--tabbar-h)] z-30 flex items-center gap-2 bg-foreground px-4 py-2.5 text-background">
            <span className="flex-1 text-[13px] font-semibold whitespace-nowrap">{chosen.length} selected</span>
            <button type="button" disabled={bulkBusy || toRemind.length === 0} onClick={bulkRemind} className="h-11 rounded-lg border border-background/25 px-3 text-[13px] font-medium disabled:opacity-40">
              Remind
            </button>
            <button type="button" disabled={bulkBusy || toComplete.length === 0} onClick={bulkComplete} className="h-11 rounded-lg border border-background/25 px-3 text-[13px] font-medium disabled:opacity-40">
              Mark done
            </button>
            <button type="button" onClick={() => setSelected(new Set())} className="h-11 px-1.5 text-[13px] font-medium underline">
              Clear
            </button>
          </div>
        )}

        <TaskPanel selection={selection} role="PM" onClose={closePanel} />
        {assigning && <ReviewInvoicesDialog onClose={() => setAssigning(false)} />}
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-[1400px] flex-col gap-5 lg:px-2">
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-[240px] flex-1">
          <h1 className="text-[34px] leading-tight font-semibold tracking-[-0.9px]">Tasks</h1>
          <p className="mt-1.5 text-[14px] text-muted-foreground">
            {open.length} open · <b className="font-semibold text-foreground">{open.filter((i) => i.party === "You").length} need you</b>
            {open.length > 0 && <> · oldest {oldestDays} days</>}
          </p>
        </div>
        <label className="flex h-10 w-full items-center gap-2.5 rounded-[10px] border border-border bg-card px-3 sm:w-[300px]">
          <SearchIcon className="h-[15px] w-[15px] shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search task, apartment, tenant"
            placeholder="Search task, apartment, tenant…"
            className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted-foreground"
          />
        </label>
        <NewTaskDialog role="PM" triggerClassName="h-10 rounded-[10px] px-[18px] text-[13.5px] font-semibold" />
      </div>

      <div className="grid grid-cols-3 overflow-hidden rounded-[14px] border border-border bg-card">
        {VIEWS.map((v, i) => {
          // With no view picked the list shows everything, led by what needs you.
          const active = view === v.id || (view === null && v.id === "mine");
          return (
            <button
              key={v.id}
              type="button"
              aria-pressed={active}
              onClick={() => setParam("view", view === v.id ? null : v.id)}
              className={cn(
                "flex items-center gap-3.5 px-3 py-4 text-left sm:px-5",
                i > 0 && "border-l border-divider",
                active ? "bg-foreground text-background" : "hover:bg-surface-2",
              )}
            >
              <Slash width={5} height={30} className={cn("hidden sm:inline-block", v.slash)} />
              <span className="min-w-0 flex-1">
                <span
                  className={cn(
                    "block text-[10.5px] font-semibold tracking-[1.2px] uppercase",
                    active ? "text-background/70" : "text-muted-foreground",
                  )}
                >
                  {v.label}
                </span>
                <span className={cn("mt-0.5 hidden truncate text-[13px] font-medium md:block", active ? "text-background/85" : "text-muted-foreground")}>
                  {v.hint}
                </span>
              </span>
              <span
                className={cn(
                  "font-mono-tabular font-mono text-[22px] font-semibold sm:text-[28px]",
                  v.id === "done" && !active && "text-muted-foreground",
                )}
              >
                {isLoading ? "–" : counts[v.id]}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(["all", ...TYPES] as const).map((t) => {
          const n = t === "all" ? searchedOpen.length : searchedOpen.filter((i) => i.type === t).length;
          if (t === "generic" && n === 0 && type !== t) return null;
          const Icon = t === "all" ? null : TASK_TYPE[t].icon;
          const active = type === t;
          return (
            <button
              key={t}
              type="button"
              aria-pressed={active}
              onClick={() => setType(t)}
              className={cn(
                "flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium",
                active ? "border-foreground bg-foreground text-background" : "border-line-strong bg-card text-ink-2 hover:bg-muted/60",
              )}
            >
              {Icon && !active && <Icon className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />}
              {t === "all" ? "All" : TASK_TYPE[t].plural}
              <span className={cn("font-mono text-[11.5px]", active ? "text-background/70" : "text-muted-foreground")}>{n}</span>
            </button>
          );
        })}
        <span className="flex-1" />
        <DropdownMenu>
          <DropdownMenuTrigger render={<button type="button" className={toolButton} />}>
            <BriefcaseIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="max-w-[180px] truncate">{scopedOwner}</span>
            <ChevronDownIcon className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-auto min-w-56">
            <DropdownMenuItem onClick={() => scope?.setOwnerId(null)}>All owners</DropdownMenuItem>
            {owners?.data.map((o) => (
              <DropdownMenuItem key={o.id} onClick={() => scope?.setOwnerId(o.id)}>
                {o.companyName}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <button type="button" onClick={() => setNewestFirst((v) => !v)} className={toolButton}>
          <ArrowUpDownIcon className="h-3.5 w-3.5" aria-hidden="true" />
          {orderHint}
        </button>
      </div>

      {batch && view !== "done" && (
        <div className="flex flex-wrap items-center gap-3.5 rounded-xl border border-[#f1dcc2] bg-warning-soft px-[18px] py-3.5 dark:border-warning-ink/30">
          <LayersIcon className="h-[18px] w-[18px] shrink-0 text-warning-ink" aria-hidden="true" />
          <p className="min-w-[220px] flex-1 text-[13.5px] leading-[1.45] text-[#5c3a10] dark:text-warning-ink">
            <b className="font-semibold">
              {batch.length} {batchNoun}
            </b>{" "}
            were all opened on {shortDate(batch[0].createdAt)} and have waited {taskAge(batch[0].createdAt).days} days. Handle them
            together instead of one by one.
          </p>
          <button
            type="button"
            onClick={() => {
              setType("all");
              if (view) setParam("view", null);
              setSelected(new Set(batch.map((i) => i.key)));
            }}
            className="h-[34px] rounded-[9px] border border-warning-ink bg-card px-3.5 text-[13px] font-semibold text-[#7a4510] dark:text-warning-ink"
          >
            Select all {batch.length}
          </button>
        </div>
      )}

      <div className="@container overflow-hidden rounded-2xl border border-border bg-card">
        <div
          className={cn(
            "hidden bg-surface-2 py-3 text-[10.5px] font-semibold tracking-[1.1px] text-muted-foreground uppercase @min-[760px]:grid",
            ROW_GRID,
          )}
        >
          <input
            type="checkbox"
            aria-label="Select all tasks"
            disabled={selectable.length === 0}
            checked={selectable.length > 0 && chosen.length === selectable.length}
            onChange={(e) => setSelected(new Set(e.target.checked ? selectable.map((i) => i.key) : []))}
            className="m-0 accent-primary"
          />
          <span />
          <span />
          <span>Task</span>
          <span>Apartment</span>
          <span className="hidden @min-[980px]:block">Open for</span>
          <span>Waiting on</span>
          <span />
        </div>

        {isLoading ? (
          <SkeletonRows />
        ) : (
          <>
            {nothingForMe && (
              <div className="flex flex-wrap items-center gap-3 border-t border-divider px-5 py-8">
                <p className="text-[14px] font-medium">Nothing needs you right now</p>
                {others.length > 0 && (
                  <button type="button" onClick={() => setParam("view", "others")} className="text-[13px] font-medium text-accent-foreground underline">
                    See what you are waiting on ({others.length})
                  </button>
                )}
              </div>
            )}
            {view === "others" && others.length === 0 && (
              <p className="border-t border-divider px-5 py-8 text-[14px] text-muted-foreground">Nothing is waiting on anyone else.</p>
            )}

            {groups.map((g) => (
              <section key={g.id} aria-label={g.title}>
                <div className="flex items-center gap-2.5 border-t border-divider px-5 pt-[18px] pb-2">
                  <Slash height={14} className={g.slash} />
                  <h2 className="text-[14px] font-semibold">{g.title}</h2>
                  <span className="rounded-full bg-muted px-2 py-px font-mono text-[11px] font-semibold text-ink-2">{g.rows.length}</span>
                  <span className="truncate text-[12.5px] text-muted-foreground">{g.hint}</span>
                </div>
                {g.rows.map((item) => row(item, true))}
              </section>
            ))}

            {(view === null || view === "done") && (
              <section aria-label="Done">
                {view === null && (
                  <button
                    type="button"
                    aria-expanded={doneExpanded}
                    onClick={() => setDoneExpanded((v) => !v)}
                    className="flex w-full items-center gap-2.5 border-t border-divider bg-surface-2 px-5 py-4 text-left"
                  >
                    <CircleCheckIcon className="h-4 w-4 shrink-0 text-accent-foreground" aria-hidden="true" />
                    <span className="font-heading text-[14px] font-semibold">Done</span>
                    <span className="rounded-full bg-muted px-2 py-px font-mono text-[11px] font-semibold text-ink-2">{done.length}</span>
                    <span className="min-w-0 flex-1 truncate text-[12.5px] text-muted-foreground">
                      {!doneExpanded &&
                        done
                          .slice(0, 3)
                          .map((i) => i.title)
                          .join(" · ")}
                      {!doneExpanded && done.length > 3 && ` · and ${done.length - 3} more`}
                    </span>
                    <span className="text-[13px] font-medium text-accent-foreground">{doneExpanded ? "Hide" : "Show"}</span>
                    <ChevronDownIcon
                      className={cn("h-[15px] w-[15px] text-accent-foreground", doneExpanded && "rotate-180")}
                      aria-hidden="true"
                    />
                  </button>
                )}
                {(view === "done" || doneExpanded) && (
                  <>
                    {done.map((item) => row(item, false))}
                    {done.length === 0 && (
                      <p className="border-t border-divider px-5 py-6 text-[13px] text-muted-foreground">
                        Nothing finished in the last {DONE_WINDOW_DAYS} days.
                      </p>
                    )}
                    {olderDone.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowOlder((v) => !v)}
                        className="w-full border-t border-divider px-5 py-3 text-left text-[13px] font-medium text-accent-foreground"
                      >
                        {showOlder ? "Hide older" : `Show ${olderDone.length} older`}
                      </button>
                    )}
                  </>
                )}
              </section>
            )}
          </>
        )}
      </div>

      {chosen.length > 0 && (
        <div className="sticky bottom-4 z-20 mx-auto flex flex-wrap items-center gap-3 rounded-xl bg-foreground px-4 py-2.5 text-background shadow-xl">
          <span className="text-[13px] font-semibold">{chosen.length} selected</span>
          <button
            type="button"
            disabled={bulkBusy || toRemind.length === 0}
            onClick={bulkRemind}
            title={toRemind.length === 0 ? "Only items waiting on the owner can be reminded" : undefined}
            className="h-8 rounded-lg border border-background/25 px-3 text-[13px] font-medium disabled:opacity-40"
          >
            Send reminders
          </button>
          <button
            type="button"
            disabled={bulkBusy || toComplete.length === 0}
            onClick={bulkComplete}
            title={toComplete.length === 0 ? "Lease and repair items are closed one at a time" : undefined}
            className="h-8 rounded-lg border border-background/25 px-3 text-[13px] font-medium disabled:opacity-40"
          >
            Mark done
          </button>
          <button type="button" onClick={() => setSelected(new Set())} className="h-8 px-2 text-[13px] font-medium underline">
            Clear
          </button>
        </div>
      )}

      <TaskPanel selection={selection} role="PM" onClose={closePanel} />
      {assigning && <ReviewInvoicesDialog onClose={() => setAssigning(false)} />}
    </div>
  );
}
