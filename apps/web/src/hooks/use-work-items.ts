import { useMemo } from "react";
import { useTasks } from "./use-tasks";
import { useMaintenanceRequests } from "./use-maintenance";
import { useDocuments } from "./use-documents";
import { invoicesToWorkItems, maintenanceToWorkItem, taskToWorkItem, type WorkItem } from "@/lib/work-items";

/** Everything the Tasks screens list, in one shape. Scope and search filtering are the caller's job. */
export function useWorkItems(role: "PM" | "OWNER") {
  const tasks = useTasks();
  const maintenance = useMaintenanceRequests();
  const invoices = useDocuments({ category: "INVOICE", unassigned: true }, { enabled: role === "PM" });

  const items = useMemo<WorkItem[]>(
    () => [
      ...(tasks.data?.data ?? []).map((t) => taskToWorkItem(t, role)),
      ...(maintenance.data?.data ?? []).map((m) => maintenanceToWorkItem(m, role)),
      ...(role === "PM" ? invoicesToWorkItems(invoices.data?.data ?? []) : []),
    ],
    [tasks.data, maintenance.data, invoices.data, role],
  );

  return { items, isLoading: tasks.isLoading || maintenance.isLoading };
}
