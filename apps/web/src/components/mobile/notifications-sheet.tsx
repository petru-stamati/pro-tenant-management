"use client";

import { useState } from "react";
import { BellIcon, ChevronRightIcon } from "lucide-react";
import { useNotifications } from "@/hooks/use-notifications";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TopBarButton } from "@/components/mobile/chrome-context";
import { dateFormatter } from "@/lib/format";

function NotificationsDialog({ onClose }: { onClose: () => void }) {
  const { data, isLoading } = useNotifications();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Notifications</DialogTitle>
        </DialogHeader>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : !data?.data.length ? (
          <p className="text-sm text-muted-foreground">Nothing new.</p>
        ) : (
          <ul className="flex flex-col">
            {data.data.map((n) => (
              <li key={n.id} className="border-b border-divider py-2.5 last:border-b-0">
                <div className="text-[13.5px] font-semibold">{n.title}</div>
                <div className="text-[13px] text-muted-foreground">{n.body}</div>
                <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">{dateFormatter.format(new Date(n.createdAt))}</div>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Bell for the top bar, or the one-line "Notifications" card at the foot of the home page. */
export function NotificationsButton({ variant }: { variant: "bell" | "row" }) {
  const [open, setOpen] = useState(false);
  const { data } = useNotifications();
  const unread = data?.unreadCount ?? 0;

  return (
    <>
      {variant === "bell" ? (
        <TopBarButton aria-label={unread ? `Notifications, ${unread} new` : "Notifications"} onClick={() => setOpen(true)}>
          <BellIcon />
          {unread > 0 && <span className="absolute top-2 right-[9px] h-[7px] w-[7px] rounded-full bg-[#e0655c]" />}
        </TopBarButton>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="flex min-h-[52px] items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3.5 text-left">
          <BellIcon className="h-[17px] w-[17px] text-ink-2" aria-hidden="true" />
          <span className="flex-1 text-[14px] font-semibold">Notifications</span>
          {unread > 0 && <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[11px] font-semibold">{unread}</span>}
          <ChevronRightIcon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        </button>
      )}
      {open && <NotificationsDialog onClose={() => setOpen(false)} />}
    </>
  );
}
