import { mCard } from "@/components/mobile/parts";
import { cn } from "@/lib/utils";

/** One row of a table, as a phone card: what it is, its figure or status, then the rest below. */
export function ListCard({
  title,
  subtitle,
  aside,
  children,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  aside?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <article className={cn(mCard, "flex flex-col gap-2.5 p-3.5")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-sans text-[14.5px] font-semibold">{title}</h3>
          {subtitle && <p className="mt-0.5 truncate text-[12.5px] text-muted-foreground">{subtitle}</p>}
        </div>
        {aside && <div className="flex shrink-0 flex-col items-end gap-1">{aside}</div>}
      </div>
      {children}
    </article>
  );
}

/** A label and its value on one line inside a card. */
export function ListRow({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 text-[13px]">
      <span className="text-muted-foreground">{label}</span>
      <span className="min-w-0 truncate text-right font-medium">{children}</span>
    </div>
  );
}
