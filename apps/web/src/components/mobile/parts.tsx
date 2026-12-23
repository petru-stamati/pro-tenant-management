import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { Slash } from "@/components/ui/slash";
import { cn } from "@/lib/utils";

/** Building blocks shared by the phone screens (design round 7). */

export const mCard = "rounded-2xl border border-border bg-card";
export const mLabel = "text-[10px] font-semibold tracking-[1.1px] text-muted-foreground uppercase";
export const mValue = "mt-1.5 font-mono text-[19px] font-semibold tracking-[-0.5px] whitespace-nowrap";
export const mTitle = "font-heading text-[27px] leading-[1.1] font-semibold tracking-[-0.7px]";

/** 44px primary / outline / dark, or `sm`: 36px to look at with a 44px hit area. */
export function mButton(variant: "primary" | "outline" | "dark" = "primary", size: "md" | "sm" = "md") {
  return cn(
    "relative inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50",
    size === "md" ? "h-11 rounded-xl px-3.5 text-[14px]" : "h-9 rounded-[10px] px-3 text-[13px] after:absolute after:-inset-y-1 after:inset-x-0",
    variant === "primary" && "bg-primary font-semibold text-white",
    variant === "dark" && "bg-[#14170f] font-semibold text-white",
    variant === "outline" && "border border-line-strong bg-card font-medium text-foreground",
  );
}

export function SectionHeader({ title, count, tone = "green" }: { title: string; count?: number; tone?: "green" | "red" }) {
  return (
    <div className="flex items-center gap-2 px-4 pt-3.5 pb-2">
      <Slash height={14} className={tone === "red" ? "bg-destructive" : "bg-primary"} />
      <h2 className="flex-1 font-heading text-[15.5px] font-semibold">{title}</h2>
      {count !== undefined && (
        <span
          className={cn(
            "rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold",
            tone === "red" ? "bg-danger-soft text-destructive" : "bg-accent text-accent-foreground",
          )}
        >
          {count}
        </span>
      )}
    </div>
  );
}

export function SeeAll({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="flex min-h-11 items-center justify-center gap-1.5 border-t border-divider bg-surface-2 text-[13.5px] font-semibold">
      {children}
      <ArrowRightIcon className="h-[15px] w-[15px]" aria-hidden="true" />
    </Link>
  );
}

export function ProgressBar({ value, max }: { value: number; max: number }) {
  return (
    <div className="mt-2 h-[5px] overflow-hidden rounded-full bg-muted">
      <div className="h-full rounded-full bg-primary" style={{ width: `${max > 0 ? Math.min(100, (value / max) * 100) : 0}%` }} />
    </div>
  );
}
