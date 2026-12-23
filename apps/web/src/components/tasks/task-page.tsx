"use client";

import { useParams, useRouter } from "next/navigation";
import { TaskDetail } from "@/components/tasks/task-detail";

/** The panel's "Open full page" target. */
export function TaskPage({ role }: { role: "PM" | "OWNER" }) {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  return (
    <div className="mx-auto flex max-w-[720px] flex-col overflow-hidden rounded-2xl border border-border bg-card">
      <TaskDetail taskId={id} role={role} variant="page" onClose={() => router.push(role === "PM" ? "/pm/tasks" : "/owner/tasks")} />
    </div>
  );
}
