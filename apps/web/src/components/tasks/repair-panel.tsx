"use client";

import { useState } from "react";
import { toast } from "sonner";
import { EllipsisIcon, WrenchIcon, XIcon } from "lucide-react";
import { useCreateComment, useMaintenanceComments, useMaintenanceRequest, type MaintenanceRequestDetail } from "@/hooks/use-maintenance";
import { useAuth } from "@/lib/auth-context";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SheetTitle } from "@/components/ui/sheet";
import {
  Activity,
  FactStrip,
  PanelBody,
  PanelFooter,
  PanelHeader,
  footerPrimaryClass,
  moreButtonClass,
  panelTitleClass,
  type PanelFact,
} from "@/components/tasks/panel-parts";
import { RepairStepper, repairStep, reportedBy, useRepairActions, waitingSince } from "@/components/tasks/repair-shared";
import { WaitingOnChip } from "@/components/tasks/waiting-on-chip";
import { dateFormatter, formatApartment, formatMoneyRON, shortDate } from "@/lib/format";
import { approvedContractor, cleanTitle, latestProposal } from "@/lib/work-items";

/** The side panel for a repair: the same shell as a task, with the seven repair stages. PM only. */
export function RepairPanel({ requestId, onClose }: { requestId: string; onClose: () => void }) {
  const { data: request, isError } = useMaintenanceRequest(requestId);
  if (request) return <RepairPanelBody key={request.id} request={request} onClose={onClose} />;
  return (
    <div className="flex items-center justify-between gap-3 p-7">
      <p className="text-[13.5px] text-muted-foreground">{isError ? "This repair could not be loaded." : "Loading…"}</p>
      <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1.5 hover:bg-muted">
        <XIcon className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

function RepairPanelBody({ request, onClose }: { request: MaintenanceRequestDetail; onClose: () => void }) {
  const { user } = useAuth();
  const { data: comments } = useMaintenanceComments(request.id);
  const createComment = useCreateComment(request.id);
  const { run, dialogs, busy } = useRepairActions(request);
  const [menuOpen, setMenuOpen] = useState(false);

  const step = repairStep(request);
  const proposal = latestProposal(request.proposals);
  const contractor = approvedContractor(request.proposals) ?? proposal?.contractorName;
  const open = request.status !== "COMPLETED" && request.status !== "CANCELLED";
  const by = reportedBy(request);

  const facts: PanelFact[] = [
    { label: "Reported", value: dateFormatter.format(new Date(request.createdAt)), note: by ? `by ${by}` : undefined, mono: true },
  ];
  if (proposal) facts.push({ label: "Quote", value: formatMoneyRON(proposal.costEUR), note: `v${proposal.version}`, mono: true });
  if (contractor) facts.push({ label: "Contractor", value: contractor });

  async function sendComment(text: string) {
    try {
      await createComment.mutateAsync({ body: text });
      return true;
    } catch {
      toast.error("Could not post comment");
      return false;
    }
  }

  return (
    <>
      <PanelHeader
        chips={
          <>
            <span className="inline-flex h-6 items-center gap-1.5 rounded-[7px] bg-warning-soft px-[9px] text-[11.5px] font-semibold text-warning-ink">
              <WrenchIcon className="h-[13px] w-[13px]" aria-hidden="true" />
              Repair
            </span>
            {step.party && (
              <WaitingOnChip
                party={step.party}
                label={`Waiting on ${step.party === "You" ? "you" : step.party.toLowerCase()}`}
                className="h-6 rounded-[7px] px-[9px] text-[11.5px]"
              />
            )}
          </>
        }
        title={<SheetTitle className={panelTitleClass}>{cleanTitle(request.title, request.apartment.name)}</SheetTitle>}
        subline={`${formatApartment(request.apartment.name)}${request.owner ? ` · ${request.owner.companyName}` : ""}`}
        fullPageHref={`/pm/maintenance/${request.id}`}
        onClose={onClose}
      />
      <PanelBody>
        <FactStrip facts={facts} />
        <p className="text-[14px] leading-[1.55] break-words whitespace-pre-line text-ink-2">{request.description}</p>
        <section aria-label="Stages">
          <h3 className="mb-1 text-[15px] font-semibold">{step.headline}</h3>
          {open && <p className="mb-3 text-[12.5px] text-muted-foreground">{waitingSince(request)}</p>}
          <RepairStepper status={request.status} vertical />
        </section>
        <Activity
          openedLine={`Opened ${shortDate(request.createdAt)}${by ? ` by ${by}` : ""}`}
          comments={comments ?? []}
          initials={`${user?.firstName[0] ?? ""}${user?.lastName[0] ?? ""}`.toUpperCase()}
          placeholder="Write a note for the owner…"
          onSend={sendComment}
          sending={createComment.isPending}
        />
      </PanelBody>
      <PanelFooter>
        {open && (
          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger render={<button type="button" className={moreButtonClass} />}>
              <EllipsisIcon className="h-4 w-4" aria-hidden="true" />
              More
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" className="w-auto min-w-48">
              {step.secondary && (
                <DropdownMenuItem onClick={() => run(step.secondary!.action)}>{step.secondary.label}</DropdownMenuItem>
              )}
              <DropdownMenuItem variant="destructive" onClick={() => run("cancel")}>
                Cancel this repair
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <span className="flex-1" />
        {step.primary && (
          <button type="button" onClick={() => run(step.primary!.action)} disabled={busy} className={footerPrimaryClass}>
            {step.primary.label}
          </button>
        )}
      </PanelFooter>
      {dialogs}
    </>
  );
}
