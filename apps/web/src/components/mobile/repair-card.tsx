import Link from "next/link";
import { ChevronRightIcon } from "lucide-react";
import { repairStage } from "@/components/tasks/repair-shared";
import { mCard } from "@/components/mobile/parts";
import type { MaintenanceRequestSummary } from "@/hooks/use-maintenance";
import { calendarDaysBetween, formatMoneyRON, shortDate, unitFirst } from "@/lib/format";
import { cleanTitle, latestProposal } from "@/lib/work-items";
import { cn } from "@/lib/utils";

/** One repair in a phone list. */
export function RepairCard({ request, href }: { request: MaintenanceRequestSummary; href: string }) {
  const stage = repairStage(request.status);
  const open = request.status !== "COMPLETED" && request.status !== "CANCELLED";
  const cost = latestProposal(request.proposals)?.costEUR;
  const days = Math.max(0, calendarDaysBetween(request.createdAt));
  return (
    <Link href={href} className={cn(mCard, "relative flex items-center gap-3 overflow-hidden py-3.5 pr-3 pl-4")}>
      {request.urgent && open && (
        <span aria-label="Urgent" className="absolute top-3.5 left-0 h-[34px] w-1 rounded-r-[2px] bg-destructive" />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14.5px] font-semibold">{cleanTitle(request.title, request.apartment?.name)}</span>
        <span className="mt-0.5 block truncate text-[13px] font-medium text-ink-2">{unitFirst(request.apartment?.name)}</span>
        <span className="mt-1 flex items-baseline justify-between gap-2">
          <span className="min-w-0 truncate text-[12px] text-muted-foreground">
            {request.status === "CANCELLED" ? "Cancelled" : stage?.label}
            {" · "}
            {open ? (days === 0 ? "today" : `${days} ${days === 1 ? "day" : "days"}`) : shortDate(request.completedAt ?? request.createdAt)}
          </span>
          {cost && <span className="font-mono-tabular font-mono text-[13.5px] font-semibold whitespace-nowrap">{formatMoneyRON(cost)}</span>}
        </span>
      </span>
      <ChevronRightIcon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </Link>
  );
}
