"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Building2Icon,
  BriefcaseIcon,
  ChevronsUpDownIcon,
  FileSignatureIcon,
  FolderIcon,
  LayoutDashboardIcon,
  ListChecksIcon,
  MenuIcon,
  UsersIcon,
  WalletIcon,
  WrenchIcon,
  ZapIcon,
  type LucideIcon,
} from "lucide-react";
import { Slash } from "@/components/ui/slash";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useWorkItems } from "@/hooks/use-work-items";
import { useOwners } from "@/hooks/use-owners";
import { useTenants } from "@/hooks/use-tenants";
import { useApartments } from "@/hooks/use-apartments";
import { useLatestExchangeRate } from "@/hooks/use-exchange-rate";
import { useScopeSwitcher } from "@/hooks/use-scope-switcher";
import { apartmentKeys, useInScope, useScoped } from "@/lib/scope-context";
import { cn } from "@/lib/utils";

interface Tab {
  label: string;
  href: string;
  icon: LucideIcon;
  badge?: number;
}

export function MobileTabBar({
  role,
  pathname,
  userName,
  initials,
  onSignOut,
}: {
  role: "pm" | "owner";
  pathname: string;
  userName: string;
  initials: string;
  onSignOut: () => void;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const inScope = useInScope();
  const { items } = useWorkItems(role === "pm" ? "PM" : "OWNER");
  const open = items.filter((i) => i.state === "open" && inScope(i));
  const base = `/${role}`;

  const tabs: Tab[] = [
    { label: "Home", href: base, icon: LayoutDashboardIcon },
    { label: "Tasks", href: `${base}/tasks`, icon: ListChecksIcon, badge: open.filter((i) => i.party === "You").length },
    { label: "Payments", href: `${base}/payments`, icon: WalletIcon },
    { label: "Repairs", href: `${base}/maintenance`, icon: WrenchIcon, badge: open.filter((i) => i.kind === "maintenance").length },
  ];
  // "/pm" is a prefix of every PM route, so Home only matches exactly. Anything
  // that isn't one of the four lives under More, so exactly one tab is lit.
  const current = moreOpen
    ? undefined
    : tabs.find((t) => pathname === t.href || (t.href !== base && pathname.startsWith(`${t.href}/`)));

  const tabClass = (active: boolean) =>
    cn("relative flex flex-col items-center justify-center gap-[5px] text-[10.5px]", active ? "font-semibold text-white" : "font-medium text-[#9aa096]");

  return (
    <>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 grid h-[var(--tabbar-h)] grid-cols-5 bg-[#0a0d0b] pb-[calc(env(safe-area-inset-bottom)+8px)] md:hidden"
      >
        {tabs.map((tab) => {
          const active = current?.href === tab.href;
          return (
            <Link key={tab.href} href={tab.href} aria-current={active ? "page" : undefined} className={tabClass(active)}>
              {active ? <Slash width={5} height={19} /> : <tab.icon className="h-[19px] w-[19px]" aria-hidden="true" />}
              {tab.label}
              {!!tab.badge && (
                <span className="absolute top-[7px] left-[calc(50%+5px)] rounded-full bg-[#4ade80] px-[5px] font-mono text-[10px] leading-[15px] font-semibold text-[#0a0d0b]">
                  {tab.badge}
                </span>
              )}
            </Link>
          );
        })}
        <button type="button" onClick={() => setMoreOpen(true)} aria-haspopup="dialog" aria-current={!current ? "page" : undefined} className={tabClass(!current)}>
          {!current ? <Slash width={5} height={19} /> : <MenuIcon className="h-[19px] w-[19px]" aria-hidden="true" />}
          More
        </button>
      </nav>
      {moreOpen && (
        <MoreSheet role={role} userName={userName} initials={initials} onSignOut={onSignOut} onClose={() => setMoreOpen(false)} />
      )}
    </>
  );
}

function MoreSheet({
  role,
  userName,
  initials,
  onSignOut,
  onClose,
}: {
  role: "pm" | "owner";
  userName: string;
  initials: string;
  onSignOut: () => void;
  onClose: () => void;
}) {
  const scope = useScopeSwitcher(role);
  const [choosing, setChoosing] = useState(false);
  const { data: allApartments } = useApartments();
  const apartments = useScoped(allApartments, apartmentKeys);
  const { data: owners } = useOwners(undefined, { enabled: role === "pm" });
  const { data: tenants } = useTenants(undefined, { enabled: role === "pm" });
  const { data: rate } = useLatestExchangeRate();

  const tiles: (Tab & { count?: number })[] =
    role === "pm"
      ? [
          { label: "Apartments", href: "/pm/apartments", icon: Building2Icon, count: apartments?.data.length },
          { label: "Owners", href: "/pm/owners", icon: BriefcaseIcon, count: owners?.meta.total },
          { label: "Tenants", href: "/pm/tenants", icon: UsersIcon, count: tenants?.meta.total },
          { label: "Leases", href: "/pm/leases", icon: FileSignatureIcon },
          { label: "Utilities", href: "/pm/utilities", icon: ZapIcon },
          { label: "Documents", href: "/pm/documents", icon: FolderIcon },
        ]
      : [
          { label: "Apartments", href: "/owner/apartments", icon: Building2Icon, count: apartments?.data.length },
          { label: "Leases", href: "/owner/leases", icon: FileSignatureIcon },
          { label: "Utilities", href: "/owner/utilities", icon: ZapIcon },
          { label: "Documents", href: "/owner/documents", icon: FolderIcon },
        ];

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent showCloseButton={false} className="gap-3.5 bg-[#111412] text-[#cfd2cd] ring-0">
        <DialogTitle className="sr-only">More</DialogTitle>
        <button
          type="button"
          aria-expanded={choosing}
          onClick={() => setChoosing((c) => !c)}
          className="flex min-h-[52px] items-center gap-3 rounded-[10px] bg-[#151916] px-2.5 text-left shadow-[inset_0_0_0_1px_#232824]"
        >
          <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] bg-[#1f2420]">
            <Building2Icon className="h-4 w-4 text-[#4ade80]" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13.5px] font-semibold text-white">{scope.title}</span>
            <span className="block truncate font-mono text-[11px] text-[#9aa096]">{scope.subtitle}</span>
          </span>
          <ChevronsUpDownIcon className="h-4 w-4 shrink-0 text-[#9aa096]" aria-hidden="true" />
        </button>
        {choosing && (
          <ul className="rounded-xl bg-[#181c19] p-1.5">
            {scope.options.map((o) => (
              <li key={o.id ?? "all"}>
                <button
                  type="button"
                  onClick={() => {
                    scope.select(o.id);
                    setChoosing(false);
                  }}
                  className={cn("block min-h-11 w-full truncate rounded-lg px-2.5 text-left text-[13.5px]", scope.selected === o.id && "bg-[#1f2420] text-white")}
                >
                  {o.label}
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className={cn("grid gap-2", role === "pm" ? "grid-cols-3" : "grid-cols-2")}>
          {tiles.map((tile) => (
            <Link
              key={tile.href}
              href={tile.href}
              onClick={onClose}
              className="relative flex h-[84px] flex-col items-center justify-center gap-[7px] rounded-[14px] bg-[#181c19] text-[12.5px] font-medium text-white"
            >
              <tile.icon className="h-5 w-5 text-[#9aa096]" aria-hidden="true" />
              {tile.label}
              {tile.count !== undefined && <span className="absolute top-2 right-2.5 font-mono text-[10.5px] text-[#9aa096]">{tile.count}</span>}
            </Link>
          ))}
        </div>

        {rate && (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-[#181c19] px-3.5 py-3 text-[10px] font-semibold tracking-[1.2px] text-[#9aa096]">
            BNR · RON/EUR
            <span className="font-mono text-[15px] font-semibold tracking-normal whitespace-nowrap text-white">
              {Number(rate.rateRON).toFixed(4)}{" "}
              <span className="text-[11px] text-[#9aa096]">
                {new Date(rate.date).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}
              </span>
            </span>
          </div>
        )}

        <div className="flex items-center gap-3 rounded-xl bg-[#181c19] px-3 py-2.5">
          <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-primary font-heading text-xs font-semibold text-white">{initials}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14px] font-semibold text-white">{userName}</span>
            <span className="block text-[12px] text-[#9aa096]">{role === "pm" ? "Property manager" : "Owner"}</span>
          </span>
          <button type="button" onClick={onSignOut} className="min-h-11 shrink-0 rounded-[10px] border border-[#3a403b] px-3 text-[13px] font-medium text-white">
            Sign out
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
