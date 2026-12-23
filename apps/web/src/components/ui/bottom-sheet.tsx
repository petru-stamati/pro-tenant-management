"use client"

import * as React from "react"
import { Drawer } from "@base-ui/react/drawer"
import { XIcon } from "lucide-react"
import { cn } from "@/lib/utils"

/** The phone form of a dialog or side panel: slides up, has a grab handle, swipes down to close. */
export function BottomSheet({
  className,
  children,
  full,
  showCloseButton,
  ...props
}: Omit<Drawer.Popup.Props, "className"> & { className?: unknown; full?: boolean; showCloseButton?: boolean }) {
  return (
    <Drawer.Portal>
      <Drawer.Backdrop className="fixed inset-0 z-50 bg-[rgba(10,13,11,.45)] transition-opacity duration-300 data-ending-style:opacity-0 data-starting-style:opacity-0 data-swiping:duration-0" />
      <Drawer.Viewport className="fixed inset-0 z-50 flex items-end justify-center">
        <Drawer.Popup
          data-slot="bottom-sheet"
          className={cn(
            "flex w-full flex-col overflow-x-clip bg-popover text-sm text-popover-foreground outline-none",
            "[transform:translateY(var(--drawer-swipe-movement-y))] transition-transform duration-300 ease-[cubic-bezier(.32,.72,0,1)]",
            "data-ending-style:[transform:translateY(100%)] data-starting-style:[transform:translateY(100%)] data-swiping:duration-0 data-swiping:select-none",
            full ? "" : "gap-4 overflow-y-auto overscroll-contain p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] *:shrink-0",
            typeof className === "string" && className,
            // Last, so a desktop dialog's own size and position classes don't apply here.
            "relative top-auto left-auto w-full max-w-full rounded-t-3xl rounded-b-none sm:max-w-full",
            full ? "inset-auto h-[calc(100dvh-54px)] max-h-[calc(100dvh-54px)]" : "max-h-[92dvh]",
          )}
          {...props}
        >
          <span aria-hidden="true" className={cn("block h-[5px] w-10 shrink-0 self-center rounded-full bg-[#d6d9d3]", full ? "mt-2.5" : "-mt-1.5 -mb-1")} />
          {children}
          {showCloseButton && (
            <Drawer.Close className="absolute top-2 right-2 flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground">
              <XIcon className="h-4 w-4" />
              <span className="sr-only">Close</span>
            </Drawer.Close>
          )}
        </Drawer.Popup>
      </Drawer.Viewport>
    </Drawer.Portal>
  )
}
