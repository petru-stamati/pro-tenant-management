import { repairStage } from "@/components/tasks/repair-shared";
import type { MaintenanceStatus } from "@/hooks/use-maintenance";
import { cn } from "@/lib/utils";

/** The phone's version of the stepper: where we are in words, and seven bars. */
export function RepairProgress({ status, label, note }: { status: MaintenanceStatus; label?: string; note?: string }) {
  const stage = repairStage(status);
  if (!stage) return <p className="text-[13.5px] font-semibold text-destructive">This repair was cancelled.</p>;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3 text-[13px]">
        <span className="font-semibold">
          Step {stage.step} of {stage.total} · {label ?? stage.label}
        </span>
        {note && <span className="font-mono text-[12px] whitespace-nowrap text-muted-foreground">{note}</span>}
      </div>
      <div aria-hidden="true" className="grid grid-cols-7 gap-1">
        {Array.from({ length: stage.total }, (_, i) => (
          <span
            key={i}
            className={cn("h-[5px] rounded-full", i < stage.done ? "bg-primary" : i === stage.done ? "bg-foreground" : "bg-[#e1e4de] dark:bg-muted")}
          />
        ))}
      </div>
    </div>
  );
}
