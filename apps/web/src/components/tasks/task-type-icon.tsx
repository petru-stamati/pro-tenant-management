import { FileSignatureIcon, ListChecksIcon, WalletIcon, WrenchIcon, ZapIcon, type LucideIcon } from "lucide-react";
import type { WorkType } from "@/lib/work-items";
import { cn } from "@/lib/utils";

export const TASK_TYPE: Record<WorkType, { icon: LucideIcon; label: string; plural: string; noun: string; tone: string }> = {
  lease: { icon: FileSignatureIcon, label: "Lease", plural: "Leases", noun: "lease tasks", tone: "bg-info-soft text-info" },
  repair: { icon: WrenchIcon, label: "Repair", plural: "Repairs", noun: "repairs", tone: "bg-warning-soft text-warning-ink" },
  utilities: { icon: ZapIcon, label: "Utilities", plural: "Utilities", noun: "utility tasks", tone: "bg-muted text-ink-2" },
  payment: { icon: WalletIcon, label: "Payment", plural: "Payments", noun: "payment tasks", tone: "bg-accent text-accent-foreground" },
  generic: { icon: ListChecksIcon, label: "Task", plural: "Other", noun: "tasks", tone: "bg-muted text-ink-2" },
};

export function TaskTypeIcon({ type, size = 36, className }: { type: WorkType; size?: number; className?: string }) {
  const { icon: Icon, tone } = TASK_TYPE[type];
  const glyph = Math.round(size * 0.47);
  return (
    <span
      aria-hidden="true"
      className={cn("flex shrink-0 items-center justify-center rounded-[10px]", tone, className)}
      style={{ width: size, height: size }}
    >
      <Icon style={{ width: glyph, height: glyph }} />
    </span>
  );
}
