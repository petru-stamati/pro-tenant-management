import { toast } from "sonner";
import { useRemindTask } from "./use-tasks";
import { useRemindMaintenance } from "./use-maintenance";
import { ApiError } from "@/lib/api-client";

export interface Remindable {
  kind: "task" | "maintenance" | "invoices";
  id: string;
}

/** "Send reminder" for either a task or a repair quote. In-app notification only. */
export function useSendReminder() {
  const task = useRemindTask();
  const maintenance = useRemindMaintenance();

  /** Returns how many logins were notified. */
  async function send(item: Remindable) {
    const result = item.kind === "maintenance" ? await maintenance.mutateAsync(item.id) : await task.mutateAsync(item.id);
    return result.notified;
  }

  async function remind(item: Remindable) {
    try {
      const notified = await send(item);
      if (notified) toast.success("Reminder sent");
      else toast.warning("There is no login on that side to notify yet");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not send the reminder");
    }
  }

  return { send, remind, isPending: task.isPending || maintenance.isPending };
}
