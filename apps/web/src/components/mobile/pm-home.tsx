"use client";

import { useState } from "react";
import Link from "next/link";
import { PlusIcon, SearchIcon } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useInScope, useScope } from "@/lib/scope-context";
import { useAdminSummary, useLeaseExpirations } from "@/hooks/use-analytics";
import { useApartmentInvoices } from "@/hooks/use-apartment-invoices";
import { useDocuments } from "@/hooks/use-documents";
import { useWorkItems } from "@/hooks/use-work-items";
import { RegisterPaymentDialog } from "@/components/payments-board";
import { OutstandingDrilldownDialog } from "@/components/outstanding-drilldown-dialog";
import { ReviewInvoicesDialog } from "@/components/invoice-upload-review";
import { NewTaskDialog } from "@/components/tasks/new-task-dialog";
import { TaskTypeIcon } from "@/components/tasks/task-type-icon";
import { Slash } from "@/components/ui/slash";
import { MobileTopActions, TopBarButton, useMobileChrome } from "@/components/mobile/chrome-context";
import { NotificationsButton } from "@/components/mobile/notifications-sheet";
import { ProgressBar, SectionHeader, SeeAll, mButton, mCard, mLabel, mTitle, mValue } from "@/components/mobile/parts";
import { formatApartment, formatRON, shortDate, taskAge } from "@/lib/format";
import type { WorkItem } from "@/lib/work-items";
import { cn } from "@/lib/utils";

const eyebrow = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "2-digit", month: "short" });
const NEEDS_YOU_ROWS = 4;

export function PmHomeMobile({ greeting }: { greeting: string }) {
  const { user } = useAuth();
  const scope = useScope();
  const inScope = useInScope();
  const { openSearch } = useMobileChrome();
  const { data: summary } = useAdminSummary(scope?.ownerId ?? undefined);
  const { data: expirations } = useLeaseExpirations(90, scope?.ownerId ?? undefined);
  const { data: outstanding } = useApartmentInvoices({ outstandingOnly: true });
  const { data: unassigned } = useDocuments({ category: "INVOICE", unassigned: true });
  const { items, isLoading } = useWorkItems("PM");
  const [paying, setPaying] = useState(false);
  const [drilldown, setDrilldown] = useState(false);
  const [assigning, setAssigning] = useState(false);

  const open = items.filter((i) => i.state === "open" && inScope(i));
  const mine = open.filter((i) => i.party === "You").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const urgentRepairs = open.filter((i) => i.kind === "maintenance" && i.urgent).length;
  const [now] = useState(() => Date.now());
  const overdue = (outstanding?.data ?? []).filter(
    (i) => inScope({ ownerId: i.apartment?.ownerId ?? i.ownerId, apartmentId: i.apartmentId }) && new Date(i.dueDate).getTime() < now,
  ).length;
  const toAssign = unassigned?.data.filter((d) => !scope?.ownerId || d.ownerId === scope.ownerId).length ?? 0;
  const maxRevenue = Math.max(1, ...(summary?.revenueByOwner.map((o) => o.monthlyRevenueEUR) ?? [1]));
  const money = (n: number | undefined) => (n === undefined ? "…" : formatRON(Math.round(n)));

  return (
    <div className="flex flex-col gap-3.5">
      <MobileTopActions>
        <TopBarButton aria-label="Search" onClick={openSearch}>
          <SearchIcon />
        </TopBarButton>
        <NotificationsButton variant="bell" />
      </MobileTopActions>

      <div>
        <div className="font-mono text-[11px] font-medium text-muted-foreground uppercase">
          {eyebrow.format(new Date())} · {summary ? `${summary.totalApartments} apartments` : "…"}
        </div>
        <h1 className={cn(mTitle, "mt-1.5")}>
          {greeting}, {user?.firstName}
        </h1>
      </div>

      <div className="grid grid-cols-[1.2fr_1fr_1fr] gap-2">
        <button type="button" onClick={() => setPaying(true)} className={mButton("primary", "sm")}>
          <PlusIcon className="h-4 w-4" aria-hidden="true" />
          Payment
        </button>
        <NewTaskDialog
          role="PM"
          trigger={
            <button type="button" className={mButton("outline", "sm")}>
              <PlusIcon className="h-4 w-4" aria-hidden="true" />
              Task
            </button>
          }
        />
        <button type="button" onClick={() => setAssigning(true)} className={mButton("outline", "sm")}>
          Invoices
          {toAssign > 0 && (
            <span className="rounded-full bg-warning-soft px-1.5 font-mono text-[11px] font-semibold text-warning-ink">{toAssign}</span>
          )}
        </button>
      </div>

      <div className={cn(mCard, "grid grid-cols-2 overflow-hidden")}>
        <div className="min-w-0 px-4 py-3.5">
          <div className={mLabel}>Revenue / mo</div>
          <div className={mValue}>{summary ? `€${summary.monthlyRevenueEUR.toLocaleString()}` : "…"}</div>
        </div>
        <button type="button" onClick={() => setDrilldown(true)} className="min-w-0 border-l border-divider bg-danger-soft/50 px-4 py-3.5 text-left">
          <div className={cn(mLabel, "text-destructive")}>Outstanding</div>
          <div className={cn(mValue, "text-destructive")}>{money(summary?.outstandingRON)}</div>
          <div className="mt-0.5 text-[11.5px] font-medium text-destructive">{overdue} overdue</div>
        </button>
        <div className="min-w-0 border-t border-divider px-4 py-3.5">
          <div className={mLabel}>Paid this month</div>
          <div className={mValue}>{money(summary?.paidRON)}</div>
          <ProgressBar value={summary?.paidRON ?? 0} max={summary?.invoicedRON ?? 0} />
        </div>
        <Link href="/pm/maintenance" className="min-w-0 border-t border-l border-divider px-4 py-3.5">
          <div className={mLabel}>Open repairs</div>
          <div className={mValue}>{summary?.openMaintenanceCount ?? "…"}</div>
          {urgentRepairs > 0 && <div className="mt-0.5 text-[11.5px] font-medium text-destructive">{urgentRepairs} urgent</div>}
        </Link>
        <div className="col-span-2 flex items-center gap-2.5 border-t border-divider px-4 py-3">
          <span className={mLabel}>Occupancy</span>
          <span className="font-mono text-[14px] font-semibold">{summary ? `${summary.occupancyRate}%` : "…"}</span>
          <span className="flex min-w-0 flex-1 justify-end gap-[2px] overflow-hidden" aria-hidden="true">
            {Array.from({ length: Math.min(summary?.totalApartments ?? 0, 40) }, (_, i) => (
              <Slash key={i} width={4} height={12} className={i < (summary?.occupiedApartments ?? 0) ? "bg-primary" : "bg-line-strong"} />
            ))}
          </span>
        </div>
      </div>

      <section className={cn(mCard, "overflow-hidden")}>
        <SectionHeader title="Needs you" count={mine.length} />
        {isLoading ? (
          <p className="border-t border-divider px-4 py-4 text-[13px] text-muted-foreground">Loading…</p>
        ) : mine.length === 0 ? (
          <p className="border-t border-divider px-4 py-4 text-[13.5px] font-medium">Nothing needs you right now.</p>
        ) : (
          mine.slice(0, NEEDS_YOU_ROWS).map((item) => <NeedsRow key={item.key} item={item} onAssign={() => setAssigning(true)} />)
        )}
        <SeeAll href="/pm/tasks">All {open.length} tasks</SeeAll>
      </section>

      {!!summary?.revenueByOwner.length && (
        <section className={cn(mCard, "flex flex-col gap-3 px-4 py-3.5")}>
          <h2 className="flex items-center gap-2 font-heading text-[15.5px] font-semibold">
            <Slash height={14} />
            Revenue by owner
          </h2>
          {summary.revenueByOwner.map((o) => (
            <div key={o.ownerId}>
              <div className="flex justify-between gap-2.5 text-[13px] font-medium">
                <span className="min-w-0 truncate">{o.ownerName}</span>
                <span className="font-mono whitespace-nowrap">€{o.monthlyRevenueEUR.toLocaleString()}</span>
              </div>
              <div className="mt-1.5 h-1.5 rounded-full bg-muted">
                <div className="h-full rounded-full bg-foreground" style={{ width: `${(o.monthlyRevenueEUR / maxRevenue) * 100}%` }} />
              </div>
            </div>
          ))}
        </section>
      )}

      {!!expirations?.length && (
        <section className={cn(mCard, "overflow-hidden")}>
          <SectionHeader title="Leases ending soon" count={expirations.length} />
          {expirations.slice(0, 3).map((lease) => (
            <Link key={lease.id} href={`/pm/apartments/${lease.apartment.id}`} className="flex min-h-11 items-center gap-3 border-t border-divider px-4 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13.5px] font-semibold">{formatApartment(lease.apartment.name)}</span>
                <span className="block truncate text-[12px] text-muted-foreground">
                  {lease.tenant.firstName} {lease.tenant.lastName}
                </span>
              </span>
              <span className="font-mono text-[12.5px] font-semibold whitespace-nowrap">{shortDate(lease.endDate)}</span>
            </Link>
          ))}
          {expirations.length > 3 && <SeeAll href="/pm/leases">All leases</SeeAll>}
        </section>
      )}

      <NotificationsButton variant="row" />

      {paying && <RegisterPaymentDialog onClose={() => setPaying(false)} />}
      {drilldown && <OutstandingDrilldownDialog basePath="/pm" onClose={() => setDrilldown(false)} />}
      {assigning && <ReviewInvoicesDialog onClose={() => setAssigning(false)} />}
    </div>
  );
}

function NeedsRow({ item, onAssign }: { item: WorkItem; onAssign: () => void }) {
  const age = taskAge(item.createdAt);
  const body = (
    <>
      {item.urgent && <span aria-label="Urgent" className="absolute left-1 h-[26px] w-[3px] -skew-x-[16deg] rounded-[1px] bg-destructive" />}
      <TaskTypeIcon type={item.type} size={34} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-semibold">{item.title}</span>
        <span className="mt-0.5 block truncate text-[12.5px] text-muted-foreground">{item.apartment}</span>
      </span>
      <span className={cn("font-mono text-[12.5px] font-semibold whitespace-nowrap", age.overdue && "text-destructive")}>{age.label}</span>
    </>
  );
  const row = "relative flex w-full items-center gap-3 border-t border-divider px-4 py-2.5 text-left";

  if (item.kind === "invoices") {
    return (
      <button type="button" onClick={onAssign} className={row}>
        {body}
      </button>
    );
  }
  return (
    <Link href={item.kind === "maintenance" ? `/pm/maintenance/${item.id}` : `/pm/tasks?task=${item.id}`} className={row}>
      {body}
    </Link>
  );
}
