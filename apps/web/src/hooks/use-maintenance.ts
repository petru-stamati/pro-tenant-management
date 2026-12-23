import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";
import type { Paginated } from "@/lib/types";

export type MaintenanceStatus =
  | "REPORTED"
  | "TRIAGED"
  | "PROPOSAL_CREATED"
  | "PENDING_OWNER_APPROVAL"
  | "IN_PROGRESS"
  | "REPAIRED"
  | "COMPLETED"
  | "CANCELLED";

export interface MaintenanceRequestSummary {
  id: string;
  title: string;
  description: string;
  urgent: boolean;
  status: MaintenanceStatus;
  createdAt: string;
  updatedAt?: string;
  completedAt?: string | null;
  apartment?: { id: string; ownerId: string; name: string };
  proposals?: MaintenanceProposal[];
  // Only populated when the list is filtered by apartmentId — feeds the
  // apartment's Activity timeline without an extra per-request fetch.
  statusEvents?: MaintenanceStatusEvent[];
  comments?: MaintenanceComment[];
}

export interface MaintenanceLineItem {
  id: string;
  description: string;
  priceEUR: string;
}

export interface MaintenanceProposal {
  id: string;
  version: number;
  contractorName: string | null;
  costEUR: string;
  description: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "SUPERSEDED";
  createdAt: string;
  lineItems?: MaintenanceLineItem[];
}

export interface MaintenanceStatusEvent {
  id: string;
  fromStatus: MaintenanceStatus | null;
  toStatus: MaintenanceStatus;
  note: string | null;
  createdAt: string;
}

export interface MaintenanceRequestDetail extends MaintenanceRequestSummary {
  apartment: {
    id: string;
    ownerId: string;
    name: string;
    currentLease?: { tenant: { firstName: string; lastName: string } } | null;
  };
  owner?: { companyName: string; contactName: string };
  reportedBy?: { firstName: string; lastName: string; role: { key: "ADMIN" | "OWNER" | "TENANT" } };
  cancelReason: string | null;
  proposals?: MaintenanceProposal[];
  statusEvents?: MaintenanceStatusEvent[];
  documents?: { id: string; category: string; fileName: string; mimeType: string; createdAt: string }[];
}

export interface MaintenanceComment {
  id: string;
  body: string;
  visibleToTenant: boolean;
  createdAt: string;
  authorId: string;
  author?: { id: string; firstName: string; lastName: string };
}

export function useMaintenanceRequests(params: { apartmentId?: string; status?: string; enabled?: boolean } = {}) {
  const { enabled = true, ...filters } = params;
  const query = new URLSearchParams({ pageSize: "100" });
  if (filters.apartmentId) query.set("apartmentId", filters.apartmentId);
  if (filters.status) query.set("status", filters.status);
  return useQuery({
    queryKey: ["maintenance-requests", filters],
    queryFn: () => apiFetch<Paginated<MaintenanceRequestSummary>>(`/maintenance-requests?${query.toString()}`),
    enabled,
  });
}

export function useMaintenanceRequest(id: string | undefined) {
  return useQuery({
    queryKey: ["maintenance-requests", "detail", id],
    queryFn: () => apiFetch<MaintenanceRequestDetail>(`/maintenance-requests/${id}`),
    enabled: !!id,
  });
}

/** Load a repair before it is asked for, e.g. the next quote in a queue. */
export function usePrefetchRepair(id: string | undefined) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!id) return;
    queryClient.prefetchQuery({
      queryKey: ["maintenance-requests", "detail", id],
      queryFn: () => apiFetch<MaintenanceRequestDetail>(`/maintenance-requests/${id}`),
    });
  }, [id, queryClient]);
}

export function useMaintenanceComments(id: string | undefined) {
  return useQuery({
    queryKey: ["maintenance-requests", "comments", id],
    queryFn: () => apiFetch<MaintenanceComment[]>(`/maintenance-requests/${id}/comments`),
    enabled: !!id,
  });
}

export interface LineItemInput {
  description: string;
  priceEUR: number;
}

export function useCreateMaintenanceRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      apartmentId: string;
      title: string;
      description: string;
      urgent?: boolean;
      roomItemId?: string;
      lineItems?: LineItemInput[];
    }) =>
      apiFetch<MaintenanceRequestSummary>("/maintenance-requests", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["maintenance-requests"] });
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
    },
  });
}

function useInvalidateRequest(id: string) {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ["maintenance-requests"] });
    queryClient.invalidateQueries({ queryKey: ["maintenance-requests", "detail", id] });
  };
}

export function useChangeMaintenanceStatus(id: string) {
  const invalidate = useInvalidateRequest(id);
  return useMutation({
    mutationFn: (input: { toStatus: MaintenanceStatus; note?: string }) =>
      apiFetch(`/maintenance-requests/${id}/status`, { method: "POST", body: JSON.stringify(input) }),
    onSuccess: invalidate,
  });
}

export function useCancelMaintenanceRequest(id: string) {
  const invalidate = useInvalidateRequest(id);
  return useMutation({
    mutationFn: (reason: string) =>
      apiFetch(`/maintenance-requests/${id}/cancel`, { method: "POST", body: JSON.stringify({ reason }) }),
    onSuccess: invalidate,
  });
}

export function useCreateProposal(id: string) {
  const invalidate = useInvalidateRequest(id);
  return useMutation({
    mutationFn: (input: {
      contractorName?: string;
      costEUR?: number;
      description: string;
      lineItems?: LineItemInput[];
    }) => apiFetch(`/maintenance-requests/${id}/proposals`, { method: "POST", body: JSON.stringify(input) }),
    onSuccess: invalidate,
  });
}

/** In-app nudge to the Owner about an unanswered quote. */
export function useRemindMaintenance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ id: string; notified: number }>(`/maintenance-requests/${id}/remind`, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });
}

/** The PM records an approval the Owner gave outside the app. */
export function useRecordApproval(requestId: string) {
  const invalidate = useInvalidateRequest(requestId);
  return useMutation({
    mutationFn: ({ proposalId, note }: { proposalId: string; note?: string }) =>
      apiFetch(`/maintenance-requests/${requestId}/proposals/${proposalId}/record-approval`, {
        method: "POST",
        body: JSON.stringify({ note }),
      }),
    onSuccess: invalidate,
  });
}

export function useDecideProposal(requestId: string, proposalId: string) {
  const invalidate = useInvalidateRequest(requestId);
  return useMutation({
    mutationFn: (input: { decision: "APPROVED" | "REJECTED"; comment?: string }) =>
      apiFetch(`/maintenance-requests/${requestId}/proposals/${proposalId}/decision`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: invalidate,
  });
}

export function useCreateComment(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { body: string; visibleToTenant?: boolean; proposalId?: string }) =>
      apiFetch<MaintenanceComment>(`/maintenance-requests/${id}/comments`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["maintenance-requests", "comments", id] }),
  });
}
