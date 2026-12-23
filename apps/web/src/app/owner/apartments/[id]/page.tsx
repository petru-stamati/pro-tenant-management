"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { useApartment, useTenantHistory } from "@/hooks/use-apartments";
import { useLeases } from "@/hooks/use-leases";
import { useDocuments } from "@/hooks/use-documents";
import { openDocument } from "@/lib/document-viewer";
import { useApartmentInvoices } from "@/hooks/use-apartment-invoices";
import { computePaymentStats, paymentReliabilitySummary } from "@/lib/payment-stats";
import { ApartmentFinancialsTab } from "@/components/apartment-financials-tab";
import { ApartmentInventory } from "@/components/apartment-inventory";
import { ApartmentPhotosTab } from "@/components/apartment-photos-tab";
import { ApartmentOverview } from "@/components/apartment-overview";
import { ApartmentActivityTab } from "@/components/apartment-activity-tab";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { StatusChip, apartmentStatusTone, apartmentStatusLabel } from "@/components/status-chip";
import { formatEUR, dateFormatter } from "@/lib/format";
import { useIsMobile } from "@/hooks/use-is-mobile";
import { ListCard, ListRow } from "@/components/mobile/list-card";

export default function OwnerApartmentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data: apartment, isLoading } = useApartment(id);
  const [tab, setTab] = useState("inventory");

  if (isLoading || !apartment) {
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  }

  return (
    <div className="mx-auto max-w-[1100px]">
      <p className="mb-1 text-[12px] text-muted-foreground max-md:hidden">Apartments / {apartment.name}</p>
      <div className="mb-5">
        <h1 className="mb-1 font-heading text-[32px] font-semibold tracking-[-0.7px] break-words max-md:text-[24px] max-md:leading-tight">{apartment.name}</h1>
        <p className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
          {apartment.addressLine}, {apartment.city}
          {apartment.sector ? `, ${apartment.sector}` : ""}
          <StatusChip tone={apartmentStatusTone(apartment.status)}>{apartmentStatusLabel(apartment.status)}</StatusChip>
        </p>
      </div>

      <ApartmentOverview apartment={apartment} onOpenPhotos={() => setTab("photos")} />

      <Tabs value={tab} onValueChange={(v) => v && setTab(v)}>
        <TabsList variant="line">
          <TabsTrigger value="activity">Activity</TabsTrigger>
          <TabsTrigger value="inventory">Inventory</TabsTrigger>
          <TabsTrigger value="financials">Financials</TabsTrigger>
          <TabsTrigger value="photos">Photos</TabsTrigger>
          <TabsTrigger value="lease">Current Lease</TabsTrigger>
          <TabsTrigger value="history">Previous Tenants</TabsTrigger>
        </TabsList>

        <TabsContent value="activity" className="mt-5">
          <ApartmentActivityTab apartmentId={id} role="OWNER" />
        </TabsContent>

        <TabsContent value="inventory" className="mt-5">
          <ApartmentInventory apartmentId={id} canEdit={false} />
        </TabsContent>

        <TabsContent value="financials" className="mt-5">
          <ApartmentFinancialsTab apartmentId={id} canEdit={false} />
        </TabsContent>

        <TabsContent value="photos" className="mt-5">
          <ApartmentPhotosTab apartmentId={id} canEdit={false} />
        </TabsContent>

        <TabsContent value="lease" className="mt-5">
          <CurrentLeaseTab apartmentId={id} currentLeaseId={apartment.currentLeaseId} />
        </TabsContent>

        <TabsContent value="history" className="mt-5">
          <TenantHistoryTab apartmentId={id} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[10px] border border-border bg-card px-4 py-3">
      <div className="mb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{label}</div>
      <div className="text-[14.5px] font-semibold">{value}</div>
    </div>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return <div className="rounded-[14px] border border-border bg-card p-5 shadow-sm">{children}</div>;
}

function CurrentLeaseTab({ apartmentId, currentLeaseId }: { apartmentId: string; currentLeaseId: string | null }) {
  const { data: leases, isLoading } = useLeases({ apartmentId });
  const { data: contracts } = useDocuments({ apartmentId });
  const [downloading, setDownloading] = useState(false);

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  const currentLease = leases?.data.find((l) => l.id === currentLeaseId);

  if (!currentLease) {
    return (
      <Panel>
        <p className="text-sm text-muted-foreground">No active lease on this apartment right now.</p>
      </Panel>
    );
  }

  const contract = contracts?.data.find((d) => d.category === "CONTRACT");

  async function handleViewContract() {
    if (!contract) return;
    setDownloading(true);
    try {
      openDocument(contract.id, contract.fileName);
    } catch {
      toast.error("Could not open the contract");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <Panel>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <InfoItem label="Tenant" value={currentLease.tenant ? `${currentLease.tenant.firstName} ${currentLease.tenant.lastName}` : "—"} />
        <InfoItem label="Rent" value={formatEUR(currentLease.rentAmountEUR)} />
        <InfoItem label="Deposit" value={`${formatEUR(currentLease.depositAmountEUR)} (${currentLease.depositStatus.toLowerCase()})`} />
        <InfoItem label="Start date" value={dateFormatter.format(new Date(currentLease.startDate))} />
        <InfoItem label="End date" value={dateFormatter.format(new Date(currentLease.endDate))} />
        <InfoItem label="Status" value={currentLease.status} />
      </div>
      <div className="mt-4">
        <Button variant="outline" onClick={handleViewContract} disabled={!contract || downloading}>
          {contract ? (downloading ? "Opening…" : "See contract") : "No contract uploaded yet"}
        </Button>
      </div>
    </Panel>
  );
}

function TenantHistoryTab({ apartmentId }: { apartmentId: string }) {
  const { data, isLoading } = useTenantHistory(apartmentId);
  const { data: invoices } = useApartmentInvoices({ apartmentId });
  const mobile = useIsMobile();
  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (!data || data.length === 0) {
    return (
      <Panel>
        <p className="text-sm text-muted-foreground">No leases on record yet.</p>
      </Panel>
    );
  }
  if (mobile) {
    return (
      <div className="flex flex-col gap-3">
        {data.map((lease) => {
          const stats = computePaymentStats((invoices?.data ?? []).filter((inv) => inv.leaseId === lease.id));
          const summary = paymentReliabilitySummary(stats);
          return (
            <ListCard
              key={lease.id}
              title={`${lease.tenant.firstName} ${lease.tenant.lastName}`}
              subtitle={`${dateFormatter.format(new Date(lease.startDate))} – ${dateFormatter.format(new Date(lease.endDate))}`}
              aside={<span className="font-mono text-[13.5px] font-semibold whitespace-nowrap">{formatEUR(lease.rentAmountEUR)}</span>}
            >
              <ListRow label="Status">{lease.status.toLowerCase()}</ListRow>
              <div className="flex flex-wrap items-center gap-2">
                <StatusChip tone={summary.tone}>{summary.text}</StatusChip>
                {stats.onTimeRate !== null && <span className="text-[12px] text-muted-foreground">{stats.onTimeRate}% on-time</span>}
              </div>
            </ListCard>
          );
        })}
      </div>
    );
  }
  return (
    <Panel>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Tenant</TableHead>
            <TableHead>Rent</TableHead>
            <TableHead>Start</TableHead>
            <TableHead>End</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Payment reliability</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((lease) => {
            const stats = computePaymentStats((invoices?.data ?? []).filter((inv) => inv.leaseId === lease.id));
            const summary = paymentReliabilitySummary(stats);
            return (
              <TableRow key={lease.id}>
                <TableCell>
                  {lease.tenant.firstName} {lease.tenant.lastName}
                </TableCell>
                <TableCell className="font-mono-tabular font-mono">{formatEUR(lease.rentAmountEUR)}</TableCell>
                <TableCell className="font-mono-tabular font-mono">{dateFormatter.format(new Date(lease.startDate))}</TableCell>
                <TableCell className="font-mono-tabular font-mono">{dateFormatter.format(new Date(lease.endDate))}</TableCell>
                <TableCell>{lease.status}</TableCell>
                <TableCell>
                  <StatusChip tone={summary.tone}>{summary.text}</StatusChip>
                  {stats.onTimeRate !== null && (
                    <span className="ml-1.5 text-[11px] text-muted-foreground">{stats.onTimeRate}% on-time</span>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Panel>
  );
}
