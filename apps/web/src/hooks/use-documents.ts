import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, getAccessToken, refreshAccessToken } from "@/lib/api-client";
import type { Paginated } from "@/lib/types";

const API_URL = process.env.NEXT_PUBLIC_API_URL!;

export interface DocumentItem {
  id: string;
  category: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  version: number;
  createdAt: string;
  apartmentId?: string | null;
  utilityRecordId?: string | null;
  apartmentInvoiceId?: string | null;
  periodMonth?: string | null;
  ownerId?: string | null;
  apartment?: { id: string; name: string } | null;
  utilityRecord?: { id: string; periodMonth: string; utilityType: string } | null;
}

export function useDocuments(
  params: {
    apartmentId?: string;
    leaseId?: string;
    category?: string;
    utilityRecordId?: string;
    apartmentInvoiceId?: string;
    paymentConfirmationId?: string;
    taskId?: string;
    unassigned?: boolean;
  } = {},
  { enabled = true }: { enabled?: boolean } = {},
) {
  const query = new URLSearchParams({ pageSize: "100" });
  if (params.apartmentId) query.set("apartmentId", params.apartmentId);
  if (params.leaseId) query.set("leaseId", params.leaseId);
  if (params.category) query.set("category", params.category);
  if (params.utilityRecordId) query.set("utilityRecordId", params.utilityRecordId);
  if (params.apartmentInvoiceId) query.set("apartmentInvoiceId", params.apartmentInvoiceId);
  if (params.paymentConfirmationId) query.set("paymentConfirmationId", params.paymentConfirmationId);
  if (params.taskId) query.set("taskId", params.taskId);
  if (params.unassigned) query.set("unassigned", "true");
  return useQuery({
    queryKey: ["documents", params],
    queryFn: () => apiFetch<Paginated<DocumentItem>>(`/documents?${query.toString()}`),
    enabled,
  });
}

export interface UploadDocumentInput {
  file: File;
  category: string;
  apartmentId?: string;
  leaseId?: string;
  maintenanceRequestId?: string;
  utilityRecordId?: string;
  apartmentInvoiceId?: string;
  paymentConfirmationId?: string;
  taskId?: string;
  periodMonth?: string;
}

/** Every document, not just the first page, for the documents tab. */
export function useAllDocuments() {
  return useQuery({
    queryKey: ["documents", "all"],
    queryFn: async () => {
      const page = (n: number) => apiFetch<Paginated<DocumentItem>>(`/documents?pageSize=100&page=${n}`);
      const first = await page(1);
      const rest = await Promise.all(Array.from({ length: first.meta.totalPages - 1 }, (_, i) => page(i + 2)));
      return { ...first, data: [first, ...rest].flatMap((p) => p.data) };
    },
  });
}

/** Re-file a document (manager only): another type, or another apartment. */
export function useUpdateDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: { id: string; category?: string; apartmentId?: string }) =>
      apiFetch(`/documents/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["documents"] }),
  });
}

/** Runs the full three-step flow (Phase 3 §11): upload-url -> raw PUT -> complete. */
export function useUploadDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      file,
      category,
      apartmentId,
      leaseId,
      maintenanceRequestId,
      utilityRecordId,
      apartmentInvoiceId,
      paymentConfirmationId,
      taskId,
      periodMonth,
    }: UploadDocumentInput) => {
      const { documentId, uploadUrl } = await apiFetch<{ documentId: string; uploadUrl: string }>(
        "/documents/upload-url",
        {
          method: "POST",
          body: JSON.stringify({
            fileName: file.name,
            mimeType: file.type || "application/octet-stream",
            sizeBytes: file.size,
            category,
            apartmentId,
            leaseId,
            maintenanceRequestId,
            utilityRecordId,
            apartmentInvoiceId,
            paymentConfirmationId,
            taskId,
            periodMonth,
          }),
        },
      );

      const formData = new FormData();
      formData.append("file", file);
      const putFile = (token: string | null) =>
        fetch(`${API_URL}${uploadUrl}`, {
          method: "POST",
          credentials: "include",
          headers: { Authorization: `Bearer ${token}` },
          body: formData,
        });
      let uploadRes = await putFile(getAccessToken());
      if (uploadRes.status === 401) {
        const newToken = await refreshAccessToken();
        if (newToken) uploadRes = await putFile(newToken);
      }
      if (!uploadRes.ok) throw new Error("Upload failed");

      return apiFetch(`/documents/${documentId}/complete`, { method: "POST" });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["documents"] }),
  });
}

export function useDeleteDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch(`/documents/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["documents"] }),
  });
}

export interface AssignInvoiceInput {
  id: string;
  apartmentId: string;
  type: "RENT" | "UTILITIES" | "RENT_AND_UTILITIES";
  invoiceNumber?: string;
  issueDate: string;
  dueDate: string;
  periodMonth: string;
  totalAmountRON: number;
}

/** PM's triage action — turns an Owner's unassigned invoice upload into a real ApartmentInvoice. */
export function useAssignInvoice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: AssignInvoiceInput) =>
      apiFetch(`/documents/${id}/assign-invoice`, { method: "PATCH", body: JSON.stringify(input) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["documents"] });
      queryClient.invalidateQueries({ queryKey: ["apartment-invoices"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

/**
 * A plain <a href> can't carry the Bearer token this endpoint requires (the
 * access token deliberately never lives in a cookie), so downloads go
 * through fetch + a synthetic anchor click on an object URL instead.
 */
export async function fetchDocumentBlob(id: string, size?: "thumb"): Promise<Blob> {
  const fetchWith = (token: string | null) =>
    fetch(`${API_URL}/documents/${id}/download${size ? `?size=${size}` : ""}`, {
      credentials: "include",
      headers: { Authorization: `Bearer ${token}` },
    });

  let res = await fetchWith(getAccessToken());
  if (res.status === 401) {
    const newToken = await refreshAccessToken();
    if (newToken) res = await fetchWith(newToken);
  }
  if (!res.ok) throw new Error("Download failed");
  return res.blob();
}

export async function downloadDocument(id: string, fileName: string) {
  const blob = await fetchDocumentBlob(id);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Give the browser a moment to start the save before the data goes away.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Like downloadDocument, but opens in a new tab for inline viewing instead of forcing a download. */
export async function viewDocument(id: string) {
  const blob = await fetchDocumentBlob(id);
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank");
}
