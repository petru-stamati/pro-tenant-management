import type { Task, TaskKind } from "@/hooks/use-tasks";
import type { MaintenanceProposal, MaintenanceRequestSummary } from "@/hooks/use-maintenance";
import type { DocumentItem } from "@/hooks/use-documents";
import { calendarDaysBetween, formatApartment, formatMoneyRON, shortDate } from "@/lib/format";

/**
 * Turns tasks, maintenance requests and unassigned invoice uploads into the
 * one row shape the Tasks screens draw: what it is, whose turn it is, and the
 * single next step.
 */

export type WorkType = "lease" | "repair" | "utilities" | "payment" | "generic";
export type Party = "You" | "Owner" | "Manager" | "Tenant" | "Contractor";
export type WorkState = "open" | "done" | "cancelled";
export type ActionKind = "panel" | "page" | "remind" | "assign";

export interface NextAction {
  label: string;
  variant: "primary" | "outline";
  kind: ActionKind;
}

export interface WorkItem {
  key: string;
  kind: "task" | "maintenance" | "invoices";
  id: string;
  type: WorkType;
  title: string;
  subline: string;
  apartment: string;
  apartmentId: string | null;
  ownerId: string | null;
  tenantName: string | null;
  createdAt: string;
  closedAt: string | null;
  urgent: boolean;
  state: WorkState;
  /** Null once closed. */
  party: Party | null;
  action: NextAction | null;
  task?: Task;
  request?: MaintenanceRequestSummary;
}

export const TYPE_BY_KIND: Record<TaskKind, WorkType> = {
  GENERAL: "generic",
  LEASE_RENEWAL: "lease",
  LEASE_SIGNING: "lease",
  MOVE_OUT_INSPECTION: "generic",
};

export function taskType(task: Pick<Task, "kind" | "paymentConfirmationId">): WorkType {
  return task.paymentConfirmationId ? "payment" : TYPE_BY_KIND[task.kind];
}

/** Generated titles repeat the apartment ("Lease renewal — NEW CONFORT CITY — Ap 601"); the list has its own column for that. */
export function cleanTitle(title: string, apartmentName: string | null | undefined) {
  if (!apartmentName || !title.toLowerCase().endsWith(apartmentName.toLowerCase())) return title;
  const trimmed = title.slice(0, -apartmentName.length).replace(/[\s—–\-:,·|]+$/u, "");
  return trimmed || title;
}

const firstLine = (text: string) => text.split("\n").find((l) => l.trim())?.trim() ?? "";

export function latestProposal(proposals: MaintenanceProposal[] | undefined) {
  return proposals?.reduce<MaintenanceProposal | undefined>((best, p) => (!best || p.version > best.version ? p : best), undefined);
}

/** A repair that is under way with a named contractor is waiting on them, not on the PM. */
export function approvedContractor(proposals: MaintenanceProposal[] | undefined) {
  return proposals?.find((p) => p.status === "APPROVED")?.contractorName ?? null;
}

function taskSubline(task: Task, party: Party | null): string {
  if (task.kind === "LEASE_RENEWAL" && task.lease) {
    const end = task.lease.endDate;
    const lead = `Lease ${calendarDaysBetween(end) > 0 ? "ended" : "ends"} ${shortDate(end)}`;
    if (!party) return lead;
    if (party === "Owner") return `${lead} · waiting for the owner to confirm`;
    if (task.status === "ANSWERED") return `${lead} · owner confirmed`;
    return `${lead} · ${task._count?.documents ? "send to owner" : "upload signed addendum"}`;
  }
  if (task.kind === "LEASE_SIGNING") {
    const tenant = task.tenant ? `${task.tenant.firstName} ${task.tenant.lastName}` : "New tenant";
    return `${tenant} · ${task.status === "ANSWERED" ? "owner confirmed" : "gather documents and sign"}`;
  }
  if (task.kind === "MOVE_OUT_INSPECTION") return "Inspect and upload the handover document";
  return firstLine(task.description);
}

export function taskToWorkItem(task: Task, role: "PM" | "OWNER"): WorkItem {
  const state: WorkState = task.status === "CANCELLED" ? "cancelled" : task.status === "COMPLETED" ? "done" : "open";
  const mine = task.assignedToRole === (role === "PM" ? "ADMIN" : "OWNER");
  const party: Party | null = state !== "open" ? null : mine ? "You" : role === "PM" ? "Owner" : "Manager";

  let action: NextAction | null = null;
  if (party === "Owner") action = { label: "Send reminder", variant: "outline", kind: "remind" };
  else if (party === "You") {
    const label =
      task.kind === "LEASE_RENEWAL" && role === "PM" ? (task.status === "ANSWERED" ? "Mark renewed" : "Start renewal") : "Review";
    action = { label, variant: "primary", kind: "panel" };
  }

  const apartmentName = task.apartment?.name ?? null;
  return {
    key: `task-${task.id}`,
    kind: "task",
    id: task.id,
    type: taskType(task),
    title: cleanTitle(task.title, apartmentName),
    subline: taskSubline(task, party),
    apartment: formatApartment(apartmentName),
    apartmentId: task.apartmentId,
    ownerId: task.ownerId,
    tenantName: task.tenant ? `${task.tenant.firstName} ${task.tenant.lastName}` : null,
    createdAt: task.createdAt,
    closedAt: state === "open" ? null : task.updatedAt,
    urgent: task.urgent,
    state,
    party,
    action,
    task,
  };
}

export function maintenanceToWorkItem(request: MaintenanceRequestSummary, role: "PM" | "OWNER"): WorkItem {
  const { status } = request;
  const state: WorkState = status === "CANCELLED" ? "cancelled" : status === "COMPLETED" ? "done" : "open";
  const contractor = approvedContractor(request.proposals);

  let party: Party | null = null;
  if (state === "open") {
    if (status === "PENDING_OWNER_APPROVAL") party = role === "PM" ? "Owner" : "You";
    else if (status === "IN_PROGRESS" && contractor) party = "Contractor";
    else party = role === "PM" ? "You" : "Manager";
  }

  let action: NextAction | null = null;
  if (party === "Owner") action = { label: "Send reminder", variant: "outline", kind: "remind" };
  else if (party === "Contractor") action = { label: "View", variant: "outline", kind: "page" };
  else if (party === "You") {
    const needsQuote = status === "TRIAGED" || status === "PROPOSAL_CREATED";
    action = { label: role === "PM" && needsQuote ? "Send quote" : "Review", variant: "primary", kind: "page" };
  }

  const proposal = latestProposal(request.proposals);
  const what = proposal?.lineItems?.[0]?.description ?? firstLine(request.description);
  const apartmentName = request.apartment?.name ?? null;
  return {
    key: `maintenance-${request.id}`,
    kind: "maintenance",
    id: request.id,
    type: "repair",
    title: cleanTitle(request.title, apartmentName),
    subline: proposal ? `${formatMoneyRON(proposal.costEUR)} · ${what}` : what,
    apartment: formatApartment(apartmentName),
    apartmentId: request.apartment?.id ?? null,
    ownerId: request.apartment?.ownerId ?? null,
    tenantName: null,
    createdAt: request.createdAt,
    closedAt: state === "open" ? null : (request.completedAt ?? request.updatedAt ?? request.createdAt),
    urgent: request.urgent,
    state,
    party,
    action,
    request,
  };
}

/** One row per owner who has uploaded invoices that are not yet tied to an apartment (PM only). */
export function invoicesToWorkItems(documents: DocumentItem[]): WorkItem[] {
  const byOwner = new Map<string, DocumentItem[]>();
  for (const doc of documents) {
    const key = doc.ownerId ?? "";
    byOwner.set(key, [...(byOwner.get(key) ?? []), doc]);
  }
  return [...byOwner.entries()].map(([ownerId, docs]) => {
    const oldest = docs.reduce((a, b) => (a.createdAt < b.createdAt ? a : b));
    return {
      key: `invoices-${ownerId}`,
      kind: "invoices",
      id: ownerId,
      type: "utilities",
      title: "Assign uploaded invoices",
      subline: `${docs.length} ${docs.length === 1 ? "invoice" : "invoices"} uploaded, no apartment yet`,
      apartment: "General",
      apartmentId: null,
      ownerId: ownerId || null,
      tenantName: null,
      createdAt: oldest.createdAt,
      closedAt: null,
      urgent: false,
      state: "open",
      party: "You",
      action: { label: "Assign", variant: "primary", kind: "assign" },
    } satisfies WorkItem;
  });
}
