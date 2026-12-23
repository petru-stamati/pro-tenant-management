"use client";

import Link from "next/link";
import { useRef } from "react";
import { CheckIcon } from "lucide-react";
import { TaskTypeIcon } from "@/components/tasks/task-type-icon";
import { WaitingOnChip } from "@/components/tasks/waiting-on-chip";
import { mButton, mCard } from "@/components/mobile/parts";
import type { NextAction, WorkItem } from "@/lib/work-items";
import { shortDate, taskAge, unitFirst } from "@/lib/format";
import { cn } from "@/lib/utils";

const LONG_PRESS_MS = 450;

/** One task as a card on the phone. Press and hold to start selecting several. */
export function TaskCard({
  item,
  href,
  selecting,
  selected,
  onToggle,
  onOpen,
  onAction,
  busy,
}: {
  item: WorkItem;
  href?: string;
  selecting: boolean;
  selected: boolean;
  /** Omit for rows that can't take part in bulk actions. */
  onToggle?: () => void;
  onOpen: () => void;
  onAction: () => void;
  busy?: boolean;
}) {
  const age = taskAge(item.createdAt);
  const open = item.state === "open";
  const action: NextAction | null = item.action ?? (open ? null : { label: "View", variant: "outline", kind: "panel" });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const held = useRef(false);
  const cancel = () => clearTimeout(timer.current);

  const title = "block w-full truncate text-left text-[14.5px] font-semibold";

  return (
    <article
      className={cn(mCard, "relative flex flex-col gap-2.5 overflow-hidden py-3.5 pr-3.5 pl-4 select-none", selected && "border-primary ring-1 ring-primary")}
      onPointerDown={() => {
        held.current = false;
        if (!onToggle) return;
        timer.current = setTimeout(() => {
          held.current = true;
          onToggle();
        }, LONG_PRESS_MS);
      }}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={(e) => onToggle && e.preventDefault()}
      onClickCapture={(e) => {
        // The finger lifting after a long press must not also open the task;
        // and while selecting, a tap anywhere picks or unpicks the card.
        if (held.current || (selecting && onToggle)) {
          e.preventDefault();
          e.stopPropagation();
          if (!held.current) onToggle?.();
          held.current = false;
        }
      }}
      onClick={onOpen}
    >
      {item.urgent && open && <span aria-label="Urgent" className="absolute top-3.5 left-0 h-[34px] w-1 rounded-r-[2px] bg-destructive" />}
      <div className="flex items-start gap-3">
        {selected ? (
          <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] bg-primary text-white">
            <CheckIcon className="h-4 w-4" aria-label="Selected" />
          </span>
        ) : (
          <TaskTypeIcon type={item.type} size={34} />
        )}
        <div className="min-w-0 flex-1">
          {href ? (
            <Link href={href} scroll={false} onClick={(e) => e.stopPropagation()} className={title}>
              {item.title}
            </Link>
          ) : (
            <button type="button" onClick={(e) => (e.stopPropagation(), onOpen())} className={title}>
              {item.title}
            </button>
          )}
          <div className="mt-0.5 truncate text-[13px] font-medium text-ink-2">{unitFirst(item.apartment)}</div>
          <div className="mt-px truncate text-[12px] text-muted-foreground">{item.subline}</div>
        </div>
        <span className={cn("font-mono text-[12.5px] font-semibold whitespace-nowrap", open && age.overdue && "text-destructive")}>
          {open ? age.label : shortDate(item.closedAt ?? item.createdAt)}
        </span>
      </div>
      <div className="flex items-center gap-2 pl-[46px]">
        {item.party ? (
          <WaitingOnChip party={item.party} />
        ) : (
          <span className="rounded-full bg-muted px-2.5 py-1 text-[12px] font-semibold text-ink-2">
            {item.state === "cancelled" ? "Cancelled" : "Done"}
          </span>
        )}
        <span className="flex-1" />
        {action && (
          <button
            type="button"
            disabled={busy}
            onClick={(e) => {
              e.stopPropagation();
              onAction();
            }}
            className={mButton(action.variant === "primary" ? "primary" : "outline", "sm")}
          >
            {action.label}
          </button>
        )}
      </div>
    </article>
  );
}

export function TaskCardSkeletons({ count = 4 }: { count?: number }) {
  return (
    <div role="status" aria-label="Loading" className="flex flex-col gap-3.5">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={cn(mCard, "h-[118px] animate-pulse p-4")}>
          <div className="flex gap-3">
            <span className="h-[34px] w-[34px] rounded-[10px] bg-muted" />
            <span className="mt-1 h-3.5 w-2/3 rounded bg-muted" />
          </div>
          <div className="mt-6 ml-[46px] h-[26px] w-24 rounded-full bg-muted" />
        </div>
      ))}
    </div>
  );
}
