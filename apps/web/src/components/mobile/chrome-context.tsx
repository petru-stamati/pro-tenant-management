"use client";

import { createContext, useContext } from "react";
import { createPortal } from "react-dom";
import { useIsMobile } from "@/hooks/use-is-mobile";

export const MobileChromeContext = createContext<{ actionsNode: HTMLElement | null; openSearch: () => void }>({
  actionsNode: null,
  openSearch: () => {},
});

export const useMobileChrome = () => useContext(MobileChromeContext);

/** A page's own icon buttons, placed at the right of the phone's top bar. */
export function MobileTopActions({ children }: { children: React.ReactNode }) {
  const { actionsNode } = useMobileChrome();
  const mobile = useIsMobile();
  return mobile && actionsNode ? createPortal(children, actionsNode) : null;
}

export function TopBarButton({ className = "", ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      // 36px to look at, 44px to hit.
      className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#151916] text-[#cfd2cd] after:absolute after:-inset-1 [&_svg]:h-[17px] [&_svg]:w-[17px] ${className}`}
      {...props}
    />
  );
}
