"use client";

import Link from "next/link";
import { TaskTypeIcon } from "@/components/tasks/task-type-icon";
import { UrgentSlash } from "@/components/tasks/urgent-slash";
import { WaitingOnChip } from "@/components/tasks/waiting-on-chip";
import type { NextAction, WorkItem } from "@/lib/work-items";
import { shortDate, taskAge } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Columns of the PM list. The "Open for" column drops out when the list itself gets narrow. */
export const ROW_GRID =
  "grid-cols-[18px_6px_36px_minmax(0,1.45fr)_minmax(0,1.15fr)_132px_150px] @min-[980px]:grid-cols-[18px_6px_36px_minmax(0,1.45fr)_minmax(0,1.15fr)_112px_132px_150px] items-center gap-x-3.5 px-5";

export function ActionButton({
  action,
  onClick,
  disabled,
  className,
}: {
  action: NextAction;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={cn(
        "h-[34px] rounded-[9px] px-3 text-[13px] whitespace-nowrap transition-colors disabled:opacity-60",
        action.variant === "primary"
          ? "bg-primary font-semibold text-white hover:bg-primary/90"
          : "border border-line-strong bg-card font-medium text-ink-2 hover:bg-muted/60",
        className,
      )}
    >
      {action.label}
    </button>
  );
}

function ClosedTag({ cancelled }: { cancelled: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex h-[26px] items-center rounded-full px-2.5 text-[12px] font-semibold",
        cancelled ? "bg-danger-soft text-destructive" : "bg-muted text-ink-2",
      )}
    >
      {cancelled ? "Cancelled" : "Done"}
    </span>
  );
}

export function TaskRow({
  item,
  ownerName,
  selected,
  onSelect,
  href,
  onOpen,
  onAction,
  busy,
}: {
  item: WorkItem;
  ownerName: string;
  selected?: boolean;
  /** Omit for rows that can't take part in bulk actions. */
  onSelect?: (checked: boolean) => void;
  /** Where the title links to; rows without one open through onOpen. */
  href?: string;
  onOpen: () => void;
  onAction: () => void;
  busy?: boolean;
}) {
  const age = taskAge(item.createdAt);
  const open = item.state === "open";
  const overdue = open && age.overdue;
  const action: NextAction | null = item.action ?? (open ? null : { label: "View", variant: "outline", kind: "panel" });

  const checkbox = onSelect ? (
    <input
      type="checkbox"
      checked={!!selected}
      aria-label={`Select ${item.title}, ${item.apartment}`}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => onSelect(e.target.checked)}
      className="m-0 accent-primary"
    />
  ) : (
    <span />
  );

  const titleClass = "block max-w-full truncate text-left text-[14px] font-semibold text-foreground";
  const title = href ? (
    <Link href={href} scroll={false} onClick={(e) => e.stopPropagation()} className={titleClass}>
      {item.title}
    </Link>
  ) : (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
      className={titleClass}
    >
      {item.title}
    </button>
  );

  return (
    <div
      tabIndex={-1}
      onClick={(e) => {
        e.currentTarget.focus();
        onOpen();
      }}
      className="cursor-pointer border-t border-divider outline-none hover:bg-surface-2 focus-visible:bg-surface-2"
    >
      {/* Narrow: a card. */}
      <div className="flex gap-3 px-4 py-3.5 @min-[760px]:hidden">
        <UrgentSlash urgent={item.urgent && open} />
        <TaskTypeIcon type={item.type} />
        <div className="min-w-0 flex-1">
          {title}
          <div className="mt-0.5 truncate text-[12.5px] text-muted-foreground">{item.subline}</div>
          <div className="mt-1 truncate text-[13px] font-medium">{item.apartment}</div>
          <div className="truncate text-[12px] text-muted-foreground">{ownerName}</div>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {item.party ? <WaitingOnChip party={item.party} /> : <ClosedTag cancelled={item.state === "cancelled"} />}
            <span className={cn("font-mono-tabular font-mono text-[12.5px] font-semibold", overdue && "text-destructive")}>
              {open ? age.label : shortDate(item.closedAt ?? item.createdAt)}
            </span>
            <span className="flex-1" />
            {action && <ActionButton action={action} onClick={onAction} disabled={busy} className="h-11" />}
          </div>
        </div>
      </div>

      {/* Wide: one line per task. */}
      <div className={cn("hidden min-h-[62px] py-[11px] @min-[760px]:grid", ROW_GRID)}>
        {checkbox}
        <UrgentSlash urgent={item.urgent && open} />
        <TaskTypeIcon type={item.type} />
        <div className="min-w-0">
          {title}
          <div className="mt-0.5 truncate text-[12.5px] text-muted-foreground">
            {open && (
              <span className={cn("font-mono-tabular font-mono @min-[980px]:hidden", overdue && "text-destructive")}>
                {age.label} ·{" "}
              </span>
            )}
            {item.subline}
          </div>
        </div>
        <div className="min-w-0">
          <div className="truncate text-[13.5px] font-medium">{item.apartment}</div>
          <div className="mt-0.5 truncate text-[12px] text-muted-foreground">{ownerName}</div>
        </div>
        <div className="hidden whitespace-nowrap @min-[980px]:block">
          <div className={cn("font-mono-tabular font-mono text-[13px] font-semibold", overdue && "text-destructive")}>
            {open ? age.label : shortDate(item.closedAt ?? item.createdAt)}
          </div>
          <div className="mt-0.5 text-[11.5px] text-muted-foreground">{open ? age.since : "closed"}</div>
        </div>
        <div>{item.party ? <WaitingOnChip party={item.party} /> : <ClosedTag cancelled={item.state === "cancelled"} />}</div>
        {action ? <ActionButton action={action} onClick={onAction} disabled={busy} /> : <span />}
      </div>
    </div>
  );
}

export function SkeletonRows({ count = 5 }: { count?: number }) {
  return (
    <div role="status" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex min-h-[62px] animate-pulse items-center gap-4 border-t border-divider px-5">
          <span className="h-9 w-9 rounded-[10px] bg-muted" />
          <span className="h-3 w-[38%] rounded bg-muted" />
          <span className="flex-1" />
          <span className="h-[26px] w-24 rounded-full bg-muted" />
        </div>
      ))}
    </div>
  );
}
