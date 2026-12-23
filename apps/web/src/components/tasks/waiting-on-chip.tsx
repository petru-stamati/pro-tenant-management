import { BriefcaseIcon, HardHatIcon, UserIcon, UsersIcon, type LucideIcon } from "lucide-react";
import type { Party } from "@/lib/work-items";
import { cn } from "@/lib/utils";

const PARTY: Record<Party, { icon: LucideIcon; className: string }> = {
  You: { icon: UserIcon, className: "bg-accent text-accent-foreground" },
  Owner: { icon: BriefcaseIcon, className: "bg-info-soft text-info" },
  Manager: { icon: BriefcaseIcon, className: "bg-info-soft text-info" },
  Tenant: { icon: UsersIcon, className: "bg-warning-soft text-[#7a4510] dark:text-warning-ink" },
  Contractor: { icon: HardHatIcon, className: "bg-muted text-ink-2" },
};

/** Who has to act next. */
export function WaitingOnChip({ party, label, className }: { party: Party; label?: string; className?: string }) {
  const { icon: Icon, className: tone } = PARTY[party];
  return (
    <span
      className={cn(
        "inline-flex h-[26px] items-center gap-1.5 rounded-full px-2.5 text-[12px] font-semibold whitespace-nowrap",
        tone,
        className,
      )}
    >
      <Icon className="h-[13px] w-[13px]" aria-hidden="true" />
      {label ?? party}
    </span>
  );
}
