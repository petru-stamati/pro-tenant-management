import { Suspense } from "react";
import { OwnerTasks } from "@/components/tasks/owner-tasks";

export default function OwnerTasksPage() {
  return (
    <Suspense>
      <OwnerTasks />
    </Suspense>
  );
}
