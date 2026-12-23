"use client";

import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "@/lib/auth-context";
import { Toaster } from "@/components/ui/sonner";
import { DocumentViewer } from "@/components/document-viewer";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          // Data already on screen is shown at once when you come back to a page; it is
          // refreshed in the background once it is over a minute old.
          queries: { staleTime: 60_000, gcTime: 30 * 60_000, retry: 1 },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        {children}
        <DocumentViewer />
      </AuthProvider>
      <Toaster position="top-right" />
    </QueryClientProvider>
  );
}
