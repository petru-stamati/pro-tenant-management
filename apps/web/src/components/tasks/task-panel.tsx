"use client";

import { useState } from "react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { TaskDetail } from "@/components/tasks/task-detail";
import { RepairPanel } from "@/components/tasks/repair-panel";

export type PanelSelection = { kind: "task" | "repair"; id: string };

/**
 * The 600px side sheet. Stays mounted so it can animate out; Esc, the overlay
 * and the close button all go through onClose, and focus returns to whatever
 * had it (the row) when the sheet opened.
 */
export function TaskPanel({
  selection,
  role,
  onClose,
}: {
  selection: PanelSelection | null;
  role: "PM" | "OWNER";
  onClose: () => void;
}) {
  // Keeps the content in place while the sheet slides away.
  const [last, setLast] = useState(selection);
  if (selection && (selection.id !== last?.id || selection.kind !== last.kind)) setLast(selection);
  const shown = selection ?? last;

  return (
    <Sheet open={!!selection} onOpenChange={(open) => !open && onClose()}>
      <SheetContent>
        {shown?.kind === "task" && <TaskDetail taskId={shown.id} role={role} variant="sheet" onClose={onClose} />}
        {shown?.kind === "repair" && <RepairPanel requestId={shown.id} onClose={onClose} />}
      </SheetContent>
    </Sheet>
  );
}
