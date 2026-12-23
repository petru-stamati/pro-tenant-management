"use client";

import { useEffect, useState } from "react";
import { useCreateComment, useMaintenanceComments, type MaintenanceRequestDetail, type MaintenanceRequestSummary } from "@/hooks/use-maintenance";
import { useLatestExchangeRate } from "@/hooks/use-exchange-rate";
import { useThumbnail } from "@/hooks/use-thumbnail";
import { openDocument, type ViewerFile } from "@/lib/document-viewer";
import { Textarea } from "@/components/ui/textarea";
import { mButton, mCard, mLabel } from "@/components/mobile/parts";
import { RepairProgress } from "@/components/mobile/repair-progress";
import { DecideQuoteDialog, QueueNav, pendingProposal, type Decision } from "@/components/repairs/approval-queue";
import { reportedBy, repairStage } from "@/components/tasks/repair-shared";
import { formatApartment, formatEUR, formatMoneyRON, dateFormatter, shortDate } from "@/lib/format";
import { cleanTitle } from "@/lib/work-items";
import { cn } from "@/lib/utils";

function Photo({ file, files }: { file: ViewerFile; files: ViewerFile[] }) {
  const { ref, url, failed } = useThumbnail<HTMLButtonElement>(file.id);
  return (
    <button
      ref={ref}
      type="button"
      onClick={() => openDocument(file.id, file.fileName, files)}
      aria-label={`Open ${file.fileName}`}
      className="aspect-square overflow-hidden rounded-xl bg-muted"
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="h-full w-full object-cover" />
      ) : (
        <span className="text-[11px] text-muted-foreground">{failed ? "File" : "…"}</span>
      )}
    </button>
  );
}

/** The Owner's repair on the phone: the quote, what happened, and Approve / Decline within thumb's reach. */
export function OwnerRepairMobile({
  request,
  queue,
  onDecided,
}: {
  request: MaintenanceRequestDetail;
  queue: MaintenanceRequestSummary[];
  onDecided: () => void;
}) {
  const { data: comments } = useMaintenanceComments(request.id);
  const { data: rate } = useLatestExchangeRate();
  const createComment = useCreateComment(request.id);
  const [body, setBody] = useState("");
  const [decision, setDecision] = useState<Decision | null>(null);

  const proposal = pendingProposal(request);
  const title = cleanTitle(request.title, request.apartment.name);
  const stage = repairStage(request.status);
  const photos = request.documents ?? [];
  const older = (request.proposals ?? []).filter((p) => p.id !== proposal?.id).sort((a, b) => b.version - a.version);
  const eur = proposal && rate ? formatEUR(Number(proposal.costEUR) / Number(rate.rateRON)) : null;

  // "Ask a question" elsewhere links straight to the comment box.
  useEffect(() => {
    if (window.location.hash === "#questions") document.getElementById("questions")?.scrollIntoView();
  }, []);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    await createComment.mutateAsync({ body: body.trim(), proposalId: proposal?.id });
    setBody("");
  }

  return (
    <div className={cn("flex flex-col gap-3.5", proposal && "pb-[72px]")}>
      <QueueNav queue={queue} currentId={request.id} />

      <div>
        {request.urgent && request.status !== "COMPLETED" && request.status !== "CANCELLED" && (
          <span className="mb-1.5 inline-block rounded-md bg-danger-soft px-2 py-0.5 text-[11px] font-semibold tracking-wide text-destructive uppercase">
            Urgent
          </span>
        )}
        <h1 className="font-heading text-[24px] leading-tight font-semibold tracking-[-0.5px] break-words">{title}</h1>
        <p className="mt-1 text-[13.5px] text-muted-foreground">
          {formatApartment(request.apartment.name)} · Reported {shortDate(request.createdAt)}
        </p>
      </div>

      <RepairProgress status={request.status} label={proposal ? "Waiting for your approval" : stage?.label} />

      {proposal && (
        <section aria-label="Quote" className={cn(mCard, "p-4")}>
          <h2 className={cn(mLabel, "font-sans")}>
            Quote v{proposal.version}
            {proposal.contractorName ? ` · ${proposal.contractorName}` : ""}
          </h2>
          <p className="mt-1.5 font-mono text-[32px] font-semibold tracking-[-1px] whitespace-nowrap">{formatMoneyRON(proposal.costEUR)}</p>
          {eur && (
            <p className="text-[12.5px] text-muted-foreground">
              ≈ {eur} at BNR {Number(rate!.rateRON).toFixed(4)}
            </p>
          )}
          {proposal.description.trim() !== request.description.trim() && (
            <p className="mt-3 text-[13.5px] break-words whitespace-pre-line text-ink-2">{proposal.description}</p>
          )}
          {!!proposal.lineItems?.length && (
            <ul className="mt-3 flex flex-col gap-1.5 border-t border-divider pt-3 text-[13.5px]">
              {proposal.lineItems.map((line) => (
                <li key={line.id} className="flex justify-between gap-3">
                  <span className="min-w-0 break-words text-muted-foreground">{line.description}</span>
                  <span className="font-mono-tabular font-mono whitespace-nowrap">{formatMoneyRON(line.priceEUR)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className={cn(mCard, "p-4")}>
        <h2 className={cn(mLabel, "mb-1.5 font-sans")}>{reportedBy(request) === "the tenant" ? "Tenant’s report" : "What happened"}</h2>
        <p className="text-[14.5px] leading-[1.55] break-words whitespace-pre-line">{request.description}</p>
        {photos.length > 0 && (
          <div className="mt-3 grid grid-cols-3 gap-2">
            {photos.map((p) => (
              <Photo key={p.id} file={p} files={photos} />
            ))}
          </div>
        )}
      </section>

      {older.length > 0 && (
        <details className={cn(mCard, "px-4")}>
          <summary className="flex min-h-12 cursor-pointer items-center text-[13.5px] font-semibold">
            {proposal ? "Earlier quotes" : "Quotes"} · {older.length}
          </summary>
          <ul className="flex flex-col gap-2 pb-3.5 text-[13px]">
            {older.map((p) => (
              <li key={p.id} className="flex justify-between gap-3">
                <span className="min-w-0 truncate text-muted-foreground">
                  v{p.version} · {p.status === "SUPERSEDED" ? "replaced" : p.status.toLowerCase()}
                  {p.contractorName ? ` · ${p.contractorName}` : ""}
                </span>
                <span className="font-mono-tabular font-mono whitespace-nowrap">{formatMoneyRON(p.costEUR)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <section id="questions" className={cn(mCard, "scroll-mt-20 p-4")}>
        <h2 className="mb-2.5 text-[15px] font-semibold">Questions</h2>
        <ul className="mb-2.5 flex flex-col gap-2">
          {comments?.map((c) => (
            <li key={c.id} className="rounded-xl bg-background px-3.5 py-2.5 text-[13.5px]">
              <p className="break-words whitespace-pre-line">{c.body}</p>
              <p className="mt-1 text-[12px] text-muted-foreground">
                {c.author ? `${c.author.firstName} ${c.author.lastName} · ` : ""}
                {dateFormatter.format(new Date(c.createdAt))}
              </p>
            </li>
          ))}
        </ul>
        <form onSubmit={send} className="flex flex-col gap-2">
          <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={2} aria-label="Ask your manager" placeholder="Ask your manager…" />
          {body.trim() && (
            <button type="submit" disabled={createComment.isPending} className={cn(mButton("dark", "sm"), "self-end")}>
              Send
            </button>
          )}
        </form>
      </section>

      {proposal && (
        <>
          <div className="fixed inset-x-0 bottom-[var(--tabbar-h)] z-30 grid grid-cols-[1fr_1.8fr] gap-2.5 border-t border-border bg-card px-4 py-3 shadow-[0_-8px_24px_rgba(20,23,15,.08)]">
            <button
              type="button"
              onClick={() => setDecision("REJECTED")}
              className="h-12 rounded-xl border border-[#efc9c5] text-[15px] font-semibold text-destructive dark:border-destructive/40"
            >
              Decline
            </button>
            <button type="button" onClick={() => setDecision("APPROVED")} className="h-12 rounded-xl bg-primary text-[15px] font-semibold whitespace-nowrap text-white">
              Approve {formatMoneyRON(proposal.costEUR)}
            </button>
          </div>
          {decision && (
            <DecideQuoteDialog
              requestId={request.id}
              proposal={proposal}
              title={title}
              decision={decision}
              onClose={() => setDecision(null)}
              onDecided={onDecided}
            />
          )}
        </>
      )}
    </div>
  );
}
