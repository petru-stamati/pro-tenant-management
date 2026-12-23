"use client";

import { useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon, SearchIcon, UploadIcon } from "lucide-react";
import type { ApartmentInvoice } from "@/hooks/use-apartment-invoices";
import { useDocuments } from "@/hooks/use-documents";
import { useScope } from "@/lib/scope-context";
import { MobileTopActions, TopBarButton } from "@/components/mobile/chrome-context";
import { mButton, mCard, mLabel, mTitle, mValue, ProgressBar } from "@/components/mobile/parts";
import { StatusChip, paymentStatusTone } from "@/components/status-chip";
import { dateFormatter, formatApartment, formatRON, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export type PaymentFilter = "ALL" | "OUTSTANDING" | "OVERDUE" | "NO_INVOICE";

export interface PaymentRow {
  id: string;
  /** The raw apartment name, as the dialogs expect it. */
  name: string;
  tenant: string | null;
  owner: string;
  invoices: ApartmentInvoice[];
  outstanding: number;
  overdue: number;
}

const FILTERS: { id: PaymentFilter; label: string }[] = [
  { id: "ALL", label: "All" },
  { id: "OUTSTANDING", label: "Outstanding" },
  { id: "OVERDUE", label: "Overdue" },
  { id: "NO_INVOICE", label: "No invoice" },
];

/** Payments on the phone: totals first, then one card per tenant. */
export function PaymentsMobile({
  role,
  canRecordPayments,
  typeLabel,
  monthTitle,
  onMonth,
  kpis,
  filter,
  onFilter,
  rows,
  isLoading,
  onRegister,
  onAssign,
  onUploadInvoices,
  onInvoice,
  onUpload,
  onRecord,
}: {
  role: "PM" | "OWNER";
  canRecordPayments: boolean;
  typeLabel: Record<string, string>;
  monthTitle: string;
  onMonth: (delta: number) => void;
  kpis: { invoicedTotal: number; invoicedCount: number; collectedTotal: number; outstandingAllMonths: number; overdueCount: number; standingCredit: number };
  filter: PaymentFilter;
  onFilter: (f: PaymentFilter) => void;
  rows: PaymentRow[];
  isLoading: boolean;
  onRegister: () => void;
  onAssign: () => void;
  onUploadInvoices: () => void;
  onInvoice: (invoice: ApartmentInvoice) => void;
  onUpload: (apartment: { id: string; name: string }) => void;
  onRecord: (apartment: { id: string; name: string }) => void;
}) {
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const scope = useScope();
  const { data: unassigned } = useDocuments({ category: "INVOICE", unassigned: true });
  const toAssign = unassigned?.data.filter((d) => !scope?.ownerId || d.ownerId === scope.ownerId).length ?? 0;

  const needle = query.trim().toLowerCase();
  const shown = needle ? rows.filter((r) => `${r.tenant ?? ""} ${r.name} ${formatApartment(r.name)} ${r.owner}`.toLowerCase().includes(needle)) : rows;
  const arrow = "flex h-11 w-9 items-center justify-center text-ink-2";

  return (
    <div className="flex flex-col gap-3.5">
      <MobileTopActions>
        <TopBarButton
          aria-label="Search payments"
          aria-expanded={searching}
          onClick={() => {
            setSearching((v) => !v);
            setQuery("");
          }}
        >
          <SearchIcon />
        </TopBarButton>
      </MobileTopActions>

      <div className="flex items-center justify-between gap-2">
        <h1 className={mTitle}>Payments</h1>
        <div className="flex shrink-0 items-center rounded-full border border-border bg-card">
          <button type="button" onClick={() => onMonth(-1)} aria-label="Previous month" className={arrow}>
            <ChevronLeftIcon className="h-4 w-4" />
          </button>
          <span className="min-w-[68px] text-center text-[13px] font-semibold whitespace-nowrap">{monthTitle}</span>
          <button type="button" onClick={() => onMonth(1)} aria-label="Next month" className={arrow}>
            <ChevronRightIcon className="h-4 w-4" />
          </button>
        </div>
      </div>

      {searching && (
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search tenant, apartment, owner"
          placeholder="Tenant, apartment, owner…"
          className="h-11 rounded-xl border border-line-strong bg-card px-3.5"
        />
      )}

      <div className={cn("grid gap-2.5", canRecordPayments && "grid-cols-[1.4fr_1fr]")}>
        {canRecordPayments && (
          <button type="button" onClick={onRegister} className={mButton("primary")}>
            + Register payment
          </button>
        )}
        {role === "PM" ? (
          <button type="button" onClick={onAssign} className={mButton("outline")}>
            To assign {toAssign}
          </button>
        ) : (
          <button type="button" onClick={onUploadInvoices} className={mButton("primary")}>
            + Upload invoices
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className={cn(mCard, "min-w-0 p-3.5")}>
          <div className={mLabel}>Invoiced</div>
          <div className={cn(mValue, "truncate text-[17px]")}>{formatRON(kpis.invoicedTotal)}</div>
          <div className="mt-0.5 text-[11.5px] text-muted-foreground">{kpis.invoicedCount} invoices</div>
        </div>
        <div className={cn(mCard, "min-w-0 p-3.5")}>
          <div className={mLabel}>Collected</div>
          <div className={cn(mValue, "truncate text-[17px]")}>{formatRON(kpis.collectedTotal)}</div>
          <ProgressBar value={kpis.collectedTotal} max={kpis.invoicedTotal} />
        </div>
        <div className={cn(mCard, "min-w-0 bg-danger-soft p-3.5")}>
          <div className={mLabel}>Outstanding</div>
          <div className={cn(mValue, "truncate text-[17px] text-destructive")}>{formatRON(kpis.outstandingAllMonths)}</div>
          <div className="mt-0.5 text-[11.5px] text-muted-foreground">{kpis.overdueCount} overdue · all months</div>
        </div>
        <div className={cn(mCard, "min-w-0 p-3.5")}>
          <div className={mLabel}>Credit</div>
          <div className={cn(mValue, "truncate text-[17px] text-primary")}>{formatRON(kpis.standingCredit)}</div>
        </div>
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none]">
        {FILTERS.map((f) => {
          const active = filter === f.id;
          const red = f.id === "OVERDUE";
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={active}
              onClick={() => onFilter(f.id)}
              className={cn(
                "relative h-[34px] shrink-0 rounded-full border px-3.5 text-[13px] font-medium whitespace-nowrap after:absolute after:-inset-y-1.5 after:inset-x-0",
                active
                  ? red
                    ? "border-destructive bg-danger-soft text-destructive"
                    : "border-foreground bg-foreground text-background"
                  : cn("border-line-strong bg-card", red ? "text-destructive" : "text-ink-2"),
              )}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {isLoading
        ? [0, 1, 2].map((i) => <div key={i} className="h-[150px] animate-pulse rounded-2xl border border-border bg-card" />)
        : shown.map((r) => {
            const apartment = { id: r.id, name: r.name };
            return (
              <article key={r.id} className={cn(mCard, "flex flex-col gap-2.5 p-3.5")}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate font-sans text-[14.5px] font-semibold">{r.tenant ?? formatApartment(r.name)}</h2>
                    <p className="mt-0.5 truncate text-[12.5px] text-muted-foreground">
                      {r.tenant ? `${formatApartment(r.name)} · ${r.owner}` : r.owner}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className={cn("font-mono-tabular font-mono text-[14.5px] font-semibold whitespace-nowrap", r.overdue > 0 && "text-destructive")}>
                      {r.outstanding > 0 ? formatRON(r.outstanding) : "—"}
                    </div>
                    <div className={cn("text-[11.5px]", r.overdue > 0 ? "text-destructive" : "text-muted-foreground")}>
                      {r.overdue > 0 ? `${r.overdue} overdue` : r.outstanding > 0 ? "not yet due" : "nothing owed"}
                    </div>
                  </div>
                </div>

                {r.invoices.length > 0 ? (
                  r.invoices.map((inv) => (
                    <button
                      key={inv.id}
                      type="button"
                      onClick={() => onInvoice(inv)}
                      className="flex min-h-12 w-full items-center gap-2.5 rounded-xl bg-background px-3 py-2 text-left"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold">{typeLabel[inv.type]}</span>
                        <span className="block text-[11.5px] whitespace-nowrap text-muted-foreground" title={dateFormatter.format(new Date(inv.dueDate))}>
                          due {shortDate(inv.dueDate)}
                        </span>
                      </span>
                      <span className="font-mono-tabular font-mono text-[13px] font-semibold whitespace-nowrap">{formatRON(inv.totalAmountRON)}</span>
                      <StatusChip tone={paymentStatusTone(inv.status)}>{inv.status.replace("_", " ").toLowerCase()}</StatusChip>
                    </button>
                  ))
                ) : (
                  <button
                    type="button"
                    onClick={() => onUpload(apartment)}
                    className="h-11 rounded-xl border border-dashed border-line-strong text-[13px] font-medium text-muted-foreground"
                  >
                    No invoice yet · Upload
                  </button>
                )}

                <div className={cn("grid gap-2", canRecordPayments && "grid-cols-[44px_1fr]")}>
                  <button
                    type="button"
                    onClick={() => onUpload(apartment)}
                    aria-label="Upload invoice"
                    className={cn(mButton("outline"), "px-0", !canRecordPayments && "w-11 justify-self-end")}
                  >
                    <UploadIcon className="h-4 w-4" />
                  </button>
                  {canRecordPayments && (
                    <button type="button" onClick={() => onRecord(apartment)} className={mButton("dark")}>
                      Record payment
                    </button>
                  )}
                </div>
              </article>
            );
          })}
      {!isLoading && shown.length === 0 && (
        <p className="rounded-2xl border border-border bg-card px-4 py-6 text-[14px] text-muted-foreground">No apartments match this filter.</p>
      )}
    </div>
  );
}
