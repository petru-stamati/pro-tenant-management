import { Suspense } from "react";
import { PmTasks } from "@/components/tasks/pm-tasks";

export default function PmTasksPage() {
  return (
    <Suspense>
      <PmTasks />
    </Suspense>
  );
}
