"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRightIcon, FileSignatureIcon, UploadIcon } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useOwnerSummary } from "@/hooks/use-analytics";
import { useApartments } from "@/hooks/use-apartments";
import { useOwners } from "@/hooks/use-owners";
import { useApartmentInvoices, type ApartmentInvoice } from "@/hooks/use-apartment-invoices";
import { useWorkItems } from "@/hooks/use-work-items";
import { apartmentKeys, recordKeys, useInScope, useScoped } from "@/lib/scope-context";
import { OutstandingDrilldownDialog } from "@/components/outstanding-drilldown-dialog";
import { UploadInvoicesDialog } from "@/components/invoice-upload-review";
import { TaskTypeIcon } from "@/components/tasks/task-type-icon";
import { Slash } from "@/components/ui/slash";
import { MobileTopActions } from "@/components/mobile/chrome-context";
import { NotificationsButton } from "@/components/mobile/notifications-sheet";
import { SectionHeader, SeeAll, mButton, mCard, mLabel, mTitle, mValue } from "@/components/mobile/parts";
import { dateFormatter, formatApartment, formatEUR, formatMoneyRON, formatRON, shortDate } from "@/lib/format";
import { latestProposal } from "@/lib/work-items";
import { cn } from "@/lib/utils";

const monthShort = new Intl.DateTimeFormat("en-GB", { month: "short" });
const monthLong = new Intl.DateTimeFormat("en-GB", { month: "long" });
const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

const tenantName = (inv: ApartmentInvoice) => {
  const t = inv.apartment?.currentLease?.tenant;
  return t ? `${t.firstName} ${t.lastName}` : formatApartment(inv.apartment?.name);
};

export function OwnerHomeMobile() {
  const { user } = useAuth();
  const inScope = useInScope();
  const { data: summary } = useOwnerSummary(user?.ownerId ?? undefined);
  const { data: allApartments } = useApartments();
  const apartments = useScoped(allApartments, apartmentKeys);
  const { data: owners } = useOwners();
  const { data: allInvoices } = useApartmentInvoices({});
  const invoices = useScoped(allInvoices, recordKeys);
  const { items } = useWorkItems("OWNER");
  const [drilldown, setDrilldown] = useState(false);
  const [uploading, setUploading] = useState(false);

  const owner = owners?.data.find((o) => o.id === user?.ownerId);
  const firstName = owner?.contactName?.split(/\s+/)[0] || user?.firstName;
  const initials = `${user?.firstName[0] ?? ""}${user?.lastName[0] ?? ""}`.toUpperCase();
  const cities = new Set(apartments?.data.map((a) => a.city));
  const count = apartments?.data.length;

  const decisions = items
    .filter((i) => i.state === "open" && i.party === "You" && inScope(i))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const decision = decisions[0];
  const decisionCost = decision?.request ? latestProposal(decision.request.proposals)?.costEUR : undefined;
  const decisionHref = !decision
    ? ""
    : decision.kind === "maintenance"
      ? `/owner/maintenance/${decision.id}`
      : `/owner/tasks?task=${decision.id}`;
  const needsApproval = decision?.request?.status === "PENDING_OWNER_APPROVAL";

  const months = useMemo(() => {
    const byMonth = new Map<string, number>();
    for (const inv of invoices?.data ?? []) {
      const key = inv.periodMonth.slice(0, 7);
      byMonth.set(key, (byMonth.get(key) ?? 0) + Number(inv.totalAmountRON));
    }
    const now = new Date();
    return Array.from({ length: 12 }, (_, i) => {
      const date = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
      return { date, total: byMonth.get(monthKey(date)) ?? 0 };
    });
  }, [invoices]);
  const current = months[11];
  const previous = months[10];
  const delta = previous.total ? ((current.total - previous.total) / previous.total) * 100 : null;
  const max = Math.max(1, ...months.map((m) => m.total));

  const unpaid = (invoices?.data ?? [])
    .filter((i) => i.periodMonth.slice(0, 7) === monthKey(new Date()) && i.status !== "PAID")
    .sort((a, b) => Number(b.outstandingAmountRON) - Number(a.outstandingAmountRON));
  const balance = new Map<string, number>();
  for (const inv of invoices?.data ?? []) {
    if (inv.status !== "PAID") balance.set(inv.apartmentId, (balance.get(inv.apartmentId) ?? 0) + Number(inv.outstandingAmountRON));
  }
  const lease = summary?.nextLeaseExpiration;

  return (
    <div className="flex flex-col gap-3.5">
      <MobileTopActions>
        <NotificationsButton variant="bell" />
        <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-primary font-heading text-xs font-semibold text-white">
          {initials}
        </span>
      </MobileTopActions>

      <div>
        <h1 className={mTitle}>Welcome back, {firstName}</h1>
        <p className="mt-1 text-[13.5px] text-muted-foreground">
          {count ?? "…"} {count === 1 ? "apartment" : "apartments"}
          {cities.size === 1 && ` across ${[...cities][0]}`}
        </p>
      </div>

      {decision && (
        <section className="flex flex-col gap-2.5 rounded-2xl border border-[#c7e8d3] bg-accent px-4 py-3.5 dark:border-primary/30">
          <div className="flex items-center gap-2">
            <Slash height={14} />
            <h2 className="flex-1 text-[13px] font-semibold text-accent-foreground">
              {decisions.length} {decisions.length === 1 ? "decision needs" : "decisions need"} you
            </h2>
            {decisions.length > 1 && (
              <Link href="/owner/tasks" className="relative text-[13px] font-semibold text-accent-foreground underline after:absolute after:-inset-3">
                +{decisions.length - 1} more
              </Link>
            )}
          </div>
          <div className="flex items-center gap-3">
            <TaskTypeIcon type={decision.type} size={34} className="bg-card" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14.5px] font-semibold">{decision.title}</div>
              <div className="truncate text-[12.5px] text-ink-2">{decision.apartment}</div>
            </div>
            {decisionCost && <span className="font-mono text-[14px] font-semibold whitespace-nowrap">{formatMoneyRON(decisionCost)}</span>}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Link href={decisionHref} className={mButton("primary", "sm")}>
              {needsApproval ? "Review & approve" : "Review"}
            </Link>
            <Link href={decision.kind === "maintenance" ? `${decisionHref}#questions` : decisionHref} className={mButton("outline", "sm")}>
              Ask a question
            </Link>
          </div>
        </section>
      )}

      <section className={cn(mCard, "px-4 py-3.5")}>
        <div className="flex items-baseline justify-between">
          <h2 className="flex items-center gap-2 font-heading text-[15.5px] font-semibold">
            <Slash height={14} />
            Income · {monthLong.format(current.date)}
          </h2>
          {delta !== null && current.total > 0 && (
            <span className={cn("text-[12px] font-medium", delta >= 0 ? "text-accent-foreground" : "text-destructive")}>
              {delta >= 0 ? "+" : ""}
              {delta.toFixed(1)}%
            </span>
          )}
        </div>
        <div className="mt-1.5 font-mono text-[28px] font-semibold tracking-[-0.8px] whitespace-nowrap">
          {formatRON(Math.round(current.total))}
        </div>
        <div className="mt-2.5 flex h-14 items-end gap-[5px]" aria-hidden="true">
          {months.map((m, i) => (
            <span
              key={monthKey(m.date)}
              className={cn("flex-1 rounded-t-[3px]", i === 11 ? "bg-primary" : "bg-line-strong")}
              style={{ height: `${Math.max(4, (m.total / max) * 100)}%` }}
            />
          ))}
        </div>
        <div className="mt-1.5 flex justify-between font-mono text-[10px] font-medium text-muted-foreground uppercase">
          <span>{monthShort.format(months[0].date)}</span>
          <span>{monthShort.format(months[5].date)}</span>
          <span>{monthShort.format(current.date)}</span>
        </div>
      </section>

      <div className={cn(mCard, "grid grid-cols-3 overflow-hidden")}>
        <div className="min-w-0 px-3.5 py-3">
          <div className={mLabel}>Occupied</div>
          <div className={cn(mValue, "text-[17px]")}>{summary ? `${summary.occupancyRate}%` : "…"}</div>
        </div>
        <button type="button" onClick={() => setDrilldown(true)} className="min-w-0 border-l border-divider bg-danger-soft/50 px-3.5 py-3 text-left">
          <div className={cn(mLabel, "text-destructive")}>Unpaid</div>
          <div className={cn(mValue, "truncate text-[17px] text-destructive")}>
            {summary ? Math.round(summary.outstandingRON).toLocaleString() : "…"}
          </div>
        </button>
        <Link href="/owner/maintenance" className="min-w-0 border-l border-divider px-3.5 py-3">
          <div className={mLabel}>Repairs</div>
          <div className={cn(mValue, "text-[17px]")}>{summary?.openMaintenanceCount ?? "…"}</div>
        </Link>
      </div>

      {unpaid.length > 0 && (
        <section className={cn(mCard, "overflow-hidden")}>
          <SectionHeader title="Unpaid this month" count={unpaid.length} tone="red" />
          {unpaid.slice(0, 3).map((inv) => (
            <Link key={inv.id} href={`/owner/apartments/${inv.apartmentId}`} className="flex items-center gap-3 border-t border-divider px-4 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13.5px] font-semibold">{tenantName(inv)}</span>
                <span className="block truncate text-[12px] text-muted-foreground">{formatApartment(inv.apartment?.name)}</span>
              </span>
              <span className="text-right whitespace-nowrap">
                <span className="block font-mono text-[13.5px] font-semibold text-destructive">{formatRON(inv.outstandingAmountRON)}</span>
                <span className="block font-mono text-[11px] text-muted-foreground">due {shortDate(inv.dueDate)}</span>
              </span>
            </Link>
          ))}
          <SeeAll href="/owner/payments">See all {unpaid.length}</SeeAll>
        </section>
      )}

      <section className={cn(mCard, "overflow-hidden")}>
        <SectionHeader title="Your apartments" count={count} />
        {apartments?.data.slice(0, 4).map((apt) => {
          const due = balance.get(apt.id) ?? 0;
          const occupied = apt.status === "OCCUPIED";
          return (
            <Link key={apt.id} href={`/owner/apartments/${apt.id}`} className="flex items-center gap-3 border-t border-divider px-4 py-2.5">
              <span
                title={occupied ? "Occupied" : apt.status === "VACANT" ? "Vacant" : "Under maintenance"}
                className={cn("h-2 w-2 shrink-0 rounded-full", occupied ? "bg-primary" : apt.status === "VACANT" ? "bg-line-strong" : "bg-warning")}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13.5px] font-semibold">{formatApartment(apt.name)}</span>
                <span className="block truncate text-[12px] text-muted-foreground">
                  {apt.currentLease?.tenant ? `${apt.currentLease.tenant.firstName} ${apt.currentLease.tenant.lastName}` : "Vacant"}
                </span>
              </span>
              <span className="text-right font-mono whitespace-nowrap">
                <span className="block text-[13px] font-semibold">{apt.currentLease ? formatEUR(apt.currentLease.rentAmountEUR) : "—"}</span>
                <span className={cn("block text-[11px] font-medium", due > 0 ? "text-destructive" : "text-accent-foreground")}>
                  {due > 0 ? `${due.toLocaleString(undefined, { maximumFractionDigits: 2 })} due` : "paid"}
                </span>
              </span>
            </Link>
          );
        })}
        <SeeAll href="/owner/apartments">See all</SeeAll>
      </section>

      {lease && (
        <Link href="/owner/leases" className={cn(mCard, "flex min-h-11 items-center gap-3 px-4 py-3")}>
          <FileSignatureIcon className="h-[18px] w-[18px] shrink-0 text-info" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block text-[13.5px] font-semibold">Next lease ends in {lease.daysRemaining} days</span>
            <span className="block truncate text-[12px] text-muted-foreground">
              {formatApartment(lease.apartmentName)} · {dateFormatter.format(new Date(lease.endDate))}
            </span>
          </span>
          <ChevronRightIcon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Link>
      )}

      <button type="button" onClick={() => setUploading(true)} className={mButton("outline")}>
        <UploadIcon className="h-4 w-4" aria-hidden="true" />
        Upload invoices
      </button>

      {drilldown && <OutstandingDrilldownDialog basePath="/owner" onClose={() => setDrilldown(false)} />}
      {uploading && <UploadInvoicesDialog onClose={() => setUploading(false)} />}
    </div>
  );
}
