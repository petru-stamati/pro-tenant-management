import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchDocumentBlob } from "@/hooks/use-documents";

/**
 * A small preview of an image document. It is only requested once the element
 * holding `ref` scrolls near the screen, and then kept while you move between
 * pages, so a list of apartments or photos costs a few tens of KB each.
 */
export function useThumbnail<T extends HTMLElement = HTMLDivElement>(documentId: string | null | undefined) {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || visible) return;
    const observer = new IntersectionObserver(
      (entries) => entries.some((e) => e.isIntersecting) && setVisible(true),
      { rootMargin: "300px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [visible]);

  const { data: url, isError } = useQuery({
    queryKey: ["thumbnail", documentId],
    // The object URL lives as long as the cached entry does.
    queryFn: async () => URL.createObjectURL(await fetchDocumentBlob(documentId!, "thumb")),
    enabled: visible && !!documentId,
    staleTime: Infinity,
    gcTime: 30 * 60_000,
    retry: 1,
  });

  return { ref, url: url ?? null, failed: isError };
}
