"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Building2Icon, CheckIcon, ChevronLeftIcon, ChevronsUpDownIcon } from "lucide-react";
import { Slash } from "@/components/ui/slash";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useScopeSwitcher } from "@/hooks/use-scope-switcher";
import { cn } from "@/lib/utils";

const DETAIL_TITLE: Record<string, string> = { maintenance: "Repair", apartments: "Apartment", tasks: "Task" };

export function LogoTile({ href }: { href: string }) {
  return (
    <Link href={href} aria-label="Go to dashboard" className="relative h-[30px] w-[30px] shrink-0 rounded-lg bg-primary after:absolute after:-inset-[7px]">
      <Slash width={5} height={17} className="absolute top-[6px] left-[8px] bg-[#0a0d0b]" />
      <Slash width={5} height={17} className="absolute top-[6px] left-[16px] bg-white" />
    </Link>
  );
}

function ScopePill({ role }: { role: "pm" | "owner" }) {
  const { title, count, options, selected, select } = useScopeSwitcher(role);
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Showing ${title}. Change`}
        className="relative flex h-9 min-w-0 flex-1 items-center gap-2 rounded-[10px] bg-[#151916] px-2.5 text-[13px] font-semibold text-white shadow-[inset_0_0_0_1px_#232824] after:absolute after:-inset-y-1 after:inset-x-0"
      >
        <Building2Icon className="h-[15px] w-[15px] shrink-0 text-[#4ade80]" aria-hidden="true" />
        <span className="min-w-0 truncate">{title}</span>
        <span className="shrink-0 font-mono text-[11px] font-medium text-[#9aa096]">{count ?? ""}</span>
        <ChevronsUpDownIcon className="ml-auto h-3.5 w-3.5 shrink-0 text-[#9aa096]" aria-hidden="true" />
      </button>
      {open && (
        <Dialog open onOpenChange={setOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{role === "pm" ? "Show which owner?" : "Show which apartment?"}</DialogTitle>
            </DialogHeader>
            <ul className="flex flex-col">
              {options.map((o) => (
                <li key={o.id ?? "all"} className="border-b border-divider last:border-b-0">
                  <button
                    type="button"
                    onClick={() => {
                      select(o.id);
                      setOpen(false);
                    }}
                    className={cn("flex min-h-12 w-full items-center gap-3 text-left text-[14px]", selected === o.id && "font-semibold")}
                  >
                    <span className="min-w-0 flex-1 truncate">{o.label}</span>
                    {selected === o.id && <CheckIcon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
                  </button>
                </li>
              ))}
            </ul>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

export function MobileTopBar({
  role,
  pathname,
  actionsRef,
}: {
  role: "pm" | "owner";
  pathname: string;
  actionsRef: (node: HTMLDivElement | null) => void;
}) {
  const router = useRouter();
  const [, section, id] = pathname.split("/").filter(Boolean).length >= 3 ? pathname.split("/") : [];
  const detail = !!section && !!id;
  const segments = pathname.split("/");
  const detailSection = detail ? segments[2] : null;

  return (
    <header className="sticky top-0 z-30 flex h-[calc(58px+env(safe-area-inset-top))] items-center gap-2.5 bg-[#0a0d0b] px-3.5 pt-[env(safe-area-inset-top)] md:hidden">
      {detail && (
        <button
          type="button"
          aria-label="Back"
          onClick={() => (window.history.length > 1 ? router.back() : router.push(`/${role}/${detailSection}`))}
          className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#151916] text-[#cfd2cd] after:absolute after:-inset-1"
        >
          <ChevronLeftIcon className="h-[18px] w-[18px]" />
        </button>
      )}
      <LogoTile href={`/${role}`} />
      {detail ? (
        <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-white">{DETAIL_TITLE[detailSection ?? ""] ?? ""}</span>
      ) : (
        <ScopePill role={role} />
      )}
      <div ref={actionsRef} className="flex shrink-0 items-center gap-2 empty:hidden" />
    </header>
  );
}
