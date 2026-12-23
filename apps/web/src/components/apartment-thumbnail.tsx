"use client";

import { useThumbnail } from "@/hooks/use-thumbnail";

/**
 * The apartment's cover photo (PM's choice), otherwise its most recent one —
 * the API picks it (`thumbnailDocumentId`). Falls back to a plain gradient.
 */
export function ApartmentThumbnail({ documentId }: { documentId?: string | null }) {
  const { ref, url } = useThumbnail(documentId);
  return (
    <div ref={ref} className="h-full w-full bg-gradient-to-br from-accent to-muted">
      {url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="h-full w-full object-cover" />
      )}
    </div>
  );
}
