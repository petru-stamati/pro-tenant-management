"use client";

import { useState } from "react";
import { Maximize2Icon, XIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { shortDate } from "@/lib/format";

/** The shared shell of the task side panel: header, facts, activity and footer. */

const iconButton = "flex h-[34px] w-[34px] items-center justify-center rounded-[9px] border border-border bg-card text-ink-2 hover:bg-muted/60";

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
    <header className="shrink-0 border-b border-divider px-5 pt-[22px] pb-[18px] sm:px-7">
      <div className="flex items-start gap-2.5">
        <div className="flex min-h-[34px] min-w-0 flex-1 flex-wrap items-center gap-2.5">{chips}</div>
        {fullPageHref && (
          <Link href={fullPageHref} aria-label="Open full page" title="Open full page" className={iconButton}>
            <Maximize2Icon className="h-[15px] w-[15px]" aria-hidden="true" />
          </Link>
        )}
        <button type="button" onClick={onClose} aria-label="Close" className={iconButton}>
          <XIcon className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {title}
      <p className="text-[14px] text-muted-foreground">{subline}</p>
    </header>
  );
}

export const panelTitleClass = "mt-4 mb-1 font-heading text-[26px] leading-tight font-semibold tracking-[-0.6px]";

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
    <dl className="grid grid-cols-1 overflow-hidden rounded-[14px] border border-border sm:grid-cols-3">
      {facts.map((f, i) => (
        <div
          key={f.label}
          className={cn("min-w-0 px-4 py-3.5", i > 0 && "border-t border-divider sm:border-t-0 sm:border-l", f.alert && "bg-danger-soft/40")}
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

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    if (await onSend(text.trim())) setText("");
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
  return <div className="flex min-h-0 flex-1 flex-col gap-[22px] overflow-y-auto px-5 py-[22px] *:shrink-0 sm:px-7">{children}</div>;
}

export function PanelFooter({ children }: { children: React.ReactNode }) {
  return <footer className="flex shrink-0 flex-wrap items-center gap-2.5 border-t border-divider bg-surface-2 px-5 py-4 sm:px-7">{children}</footer>;
}

export const moreButtonClass =
  "flex h-10 items-center gap-2 rounded-[10px] border border-line-strong bg-card px-3.5 text-[13.5px] font-medium text-ink-2 hover:bg-muted/60";
export const footerPrimaryClass =
  "h-[42px] rounded-[10px] bg-primary px-[18px] text-[14px] font-semibold text-white hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-line-strong disabled:text-muted-foreground";
