"use client";

import { useState } from "react";
import { ChevronDownIcon, Maximize2Icon, MessageSquareIcon, XIcon } from "lucide-react";
import { useIsMobile } from "@/hooks/use-is-mobile";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { shortDate } from "@/lib/format";

/** The shared shell of the task side panel: header, facts, activity and footer. */

const iconButton =
  "flex h-[34px] w-[34px] items-center justify-center rounded-[9px] border border-border bg-card text-ink-2 hover:bg-muted/60 max-md:relative max-md:border-0 max-md:bg-[#f1f2ef] max-md:after:absolute max-md:after:-inset-[5px] dark:max-md:bg-muted";

export function PanelHeader({
  chips,
  title,
  subline,
  fullPageHref,
  onClose,
}: {
  chips: React.ReactNode;
  title: React.ReactNode;
  subline: string;
  /** Omit when already on the full page. */
  fullPageHref?: string;
  onClose: () => void;
}) {
  return (
    <header className="shrink-0 border-b border-divider px-[18px] pt-2.5 pb-3.5 md:px-7 md:pt-[22px] md:pb-[18px]">
      <div className="flex items-start gap-2.5">
        <div className="flex min-h-[34px] min-w-0 flex-1 flex-wrap items-center gap-2.5">{chips}</div>
        {fullPageHref && (
          <Link href={fullPageHref} aria-label="Open full page" title="Open full page" className={cn(iconButton, "max-md:hidden")}>
            <Maximize2Icon className="h-[15px] w-[15px]" aria-hidden="true" />
          </Link>
        )}
        <button type="button" onClick={onClose} aria-label="Close" className={iconButton}>
          <XIcon className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {title}
      <p className="text-[13.5px] text-muted-foreground md:text-[14px]">{subline}</p>
    </header>
  );
}

export const panelTitleClass = "mt-3 mb-0.5 font-heading text-[23px] leading-tight font-semibold tracking-[-0.5px] md:mt-4 md:mb-1 md:text-[26px] md:tracking-[-0.6px]";

export interface PanelFact {
  label: string;
  value: React.ReactNode;
  note?: string;
  alert?: boolean;
  mono?: boolean;
}

export function FactStrip({ facts }: { facts: PanelFact[] }) {
  if (facts.length === 0) return null;
  return (
    // Phone: two cells to a row, with a lone last one taking the whole row.
    <dl className="grid grid-cols-2 overflow-hidden rounded-[14px] border border-border md:grid-cols-3">
      {facts.map((f, i) => (
        <div
          key={f.label}
          className={cn(
            "min-w-0 px-3.5 py-3 md:px-4 md:py-3.5",
            i % 2 === 1 && "max-md:border-l max-md:border-divider",
            i > 1 && "max-md:border-t max-md:border-divider",
            i === facts.length - 1 && i % 2 === 0 && "max-md:col-span-2",
            i > 0 && "md:border-l md:border-divider",
            f.alert && "bg-danger-soft/40",
          )}
        >
          <dt className={cn("text-[10.5px] font-semibold tracking-[1.1px] uppercase", f.alert ? "text-destructive" : "text-muted-foreground")}>
            {f.label}
          </dt>
          <dd className={cn("mt-[5px] truncate text-[14px] font-semibold", f.mono && "font-mono-tabular font-mono")}>{f.value}</dd>
          {f.note && <dd className={cn("mt-0.5 text-[12px] font-medium", f.alert ? "text-destructive" : "text-muted-foreground")}>{f.note}</dd>}
        </div>
      ))}
    </dl>
  );
}

export function Activity({
  openedLine,
  comments,
  initials,
  placeholder,
  onSend,
  sending,
}: {
  openedLine: string;
  comments: { id: string; body: string; createdAt: string; author?: { firstName: string; lastName: string } }[];
  initials: string;
  placeholder: string;
  /** Resolves true once posted, so the box can be cleared. */
  onSend: (text: string) => Promise<boolean>;
  sending: boolean;
}) {
  const [text, setText] = useState("");
  const [expanded, setExpanded] = useState(false);
  const mobile = useIsMobile();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    if (await onSend(text.trim())) setText("");
  }

  // Folded away on the phone, so the steps fit on the first screen.
  if (mobile && !expanded) {
    return (
      <button type="button" aria-expanded={false} onClick={() => setExpanded(true)} className="flex min-h-12 items-center gap-2.5 rounded-xl bg-background px-3.5 text-left text-[13.5px] font-medium">
        <MessageSquareIcon className="h-4 w-4 text-ink-2" aria-hidden="true" />
        <span className="flex-1">Comments &amp; activity</span>
        <span className="font-mono text-[12px] text-muted-foreground">{comments.length}</span>
        <ChevronDownIcon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
      </button>
    );
  }

  return (
    <section aria-label="Activity" className="border-t border-divider pt-[18px]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[15px] font-semibold">Activity</h3>
        <span className="text-[12px] font-medium text-muted-foreground">{openedLine}</span>
      </div>
      {comments.length > 0 && (
        <ul className="mb-3 flex flex-col gap-2">
          {comments.map((c) => (
            <li key={c.id} className="rounded-[11px] bg-background px-3.5 py-2.5 text-[13px]">
              <div className="mb-0.5 flex items-center justify-between gap-3">
                <span className="font-semibold">{c.author ? `${c.author.firstName} ${c.author.lastName}` : "Note"}</span>
                <span className="font-mono text-[11px] text-muted-foreground">{shortDate(c.createdAt)}</span>
              </div>
              <p className="break-words whitespace-pre-line">{c.body}</p>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={submit} className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="mt-1.5 flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-primary font-heading text-[11px] font-semibold text-white"
        >
          {initials}
        </span>
        <div className="flex flex-1 flex-col gap-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={text ? 3 : 1}
            aria-label={placeholder}
            placeholder={placeholder}
            className="min-h-11 w-full resize-y rounded-[11px] border border-line-strong bg-card px-3.5 py-3 text-[13.5px] outline-none placeholder:text-muted-foreground focus-visible:border-primary"
          />
          {text.trim() && (
            <button
              type="submit"
              disabled={sending}
              className="h-9 self-end rounded-[9px] bg-foreground px-3.5 text-[13px] font-semibold text-background disabled:opacity-50"
            >
              Send
            </button>
          )}
        </div>
      </form>
    </section>
  );
}

export function PanelBody({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-[18px] py-4 *:shrink-0 md:gap-[22px] md:px-7 md:py-[22px]">{children}</div>;
}

export function PanelFooter({ children }: { children: React.ReactNode }) {
  return (
    <footer className="flex shrink-0 flex-wrap items-center gap-2.5 border-t border-divider bg-surface-2 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:px-7 md:py-4">
      {children}
    </footer>
  );
}

export const moreButtonClass =
  "flex h-10 items-center gap-2 rounded-[10px] border border-line-strong bg-card px-3.5 text-[13.5px] font-medium text-ink-2 hover:bg-muted/60";
export const footerPrimaryClass =
  "h-[42px] rounded-[10px] bg-primary px-[18px] text-[14px] font-semibold text-white hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-line-strong disabled:text-muted-foreground";
