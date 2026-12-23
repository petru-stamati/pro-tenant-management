"use client"

import * as React from "react"
import { Dialog as SheetPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"

import { cn } from "@/lib/utils"
import { isDocumentViewerOpen } from "@/lib/document-viewer"
import { useIsMobile } from "@/hooks/use-is-mobile"
import { BottomSheet } from "@/components/ui/bottom-sheet"

const AsSheet = React.createContext(false)

/** A panel from the right on a computer; a swipe-down bottom sheet on a phone. */
function Sheet({ onOpenChange, ...props }: SheetPrimitive.Root.Props) {
  const mobile = useIsMobile()
  const change: SheetPrimitive.Root.Props["onOpenChange"] = (open, details) => {
    if (!open && isDocumentViewerOpen()) return details.cancel()
    onOpenChange?.(open, details)
  }
  const Root = (mobile ? DrawerPrimitive.Root : SheetPrimitive.Root) as typeof SheetPrimitive.Root
  return (
    <AsSheet.Provider value={mobile}>
      <Root data-slot="sheet" onOpenChange={change} {...props} />
    </AsSheet.Provider>
  )
}

function SheetContent({ className, children, ...props }: SheetPrimitive.Popup.Props) {
  const sheet = React.useContext(AsSheet)
  if (sheet) {
    return (
      <BottomSheet full className={className} {...(props as React.ComponentProps<typeof BottomSheet>)}>
        {children}
      </BottomSheet>
    )
  }
  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Backdrop
        data-slot="sheet-overlay"
        className="fixed inset-0 z-50 bg-[rgba(10,13,11,.28)] duration-150 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0"
      />
      <SheetPrimitive.Popup
        data-slot="sheet-content"
        className={cn(
          "fixed inset-y-0 right-0 z-50 flex w-full max-w-[600px] flex-col bg-popover text-popover-foreground shadow-[-24px_0_60px_rgba(10,13,11,.22)] outline-none duration-200 data-open:animate-in data-open:slide-in-from-right data-closed:animate-out data-closed:slide-out-to-right",
          className
        )}
        {...props}
      >
        {children}
      </SheetPrimitive.Popup>
    </SheetPrimitive.Portal>
  )
}

const SheetTitle = SheetPrimitive.Title
const SheetClose = SheetPrimitive.Close

export { Sheet, SheetContent, SheetTitle, SheetClose }
