import { cn } from "@/lib/utils";

/** The only "urgent" marker in the lists. Keeps its width when not urgent so columns stay aligned. */
export function UrgentSlash({ urgent, className }: { urgent: boolean; className?: string }) {
  return (
    <span
      title={urgent ? "Urgent" : undefined}
      className={cn("block h-[30px] w-1 shrink-0 rounded-[1px]", urgent && "bg-destructive", className)}
      style={{ transform: "skewX(-16deg)" }}
    >
      {urgent && <span className="sr-only">Urgent</span>}
    </span>
  );
}
