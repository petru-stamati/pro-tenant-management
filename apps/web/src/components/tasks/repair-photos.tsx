"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronLeftIcon, ChevronRightIcon, DownloadIcon, ImagePlusIcon, Trash2Icon } from "lucide-react";
import { downloadDocument, useDeleteDocument, useUploadDocument } from "@/hooks/use-documents";
import { closeDocumentViewer, openDocument } from "@/lib/document-viewer";
import { useIsMobile } from "@/hooks/use-is-mobile";
import { useDocumentBlobUrl } from "@/hooks/use-document-blob-url";
import { useThumbnail } from "@/hooks/use-thumbnail";
import type { MaintenanceRequestDetail } from "@/hooks/use-maintenance";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

type Photo = NonNullable<MaintenanceRequestDetail["documents"]>[number];

function Thumb({ photo, onOpen }: { photo: Photo; onOpen: () => void }) {
  const isImage = photo.mimeType?.startsWith("image/") ?? true;
  const { ref, url, failed } = useThumbnail<HTMLButtonElement>(isImage ? photo.id : undefined);
  return (
    <button
      ref={ref}
      type="button"
      onClick={isImage ? onOpen : () => openDocument(photo.id, photo.fileName)}
      title={photo.fileName}
      className="relative aspect-[4/3] overflow-hidden rounded-xl bg-muted focus-visible:ring-2 focus-visible:ring-primary"
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={photo.fileName} className="h-full w-full object-cover" />
      ) : (
        <span className="flex h-full w-full items-center justify-center px-2 text-center text-[11px] break-all text-muted-foreground">
          {!isImage ? photo.fileName : failed ? "No preview" : "…"}
        </span>
      )}
    </button>
  );
}

function Lightbox({
  photos,
  index,
  onIndex,
  onClose,
  onDelete,
}: {
  photos: Photo[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  onDelete: (photo: Photo) => void;
}) {
  const photo = photos[index];
  const { url } = useDocumentBlobUrl(photo.id);
  const step = (by: number) => onIndex((index + by + photos.length) % photos.length);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className="max-w-[min(960px,calc(100%-2rem))] sm:max-w-[min(960px,calc(100%-2rem))]"
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") step(-1);
          if (e.key === "ArrowRight") step(1);
        }}
      >
        <DialogTitle className="truncate pr-10 text-[14px]">
          {photo.fileName} <span className="font-mono text-[12px] text-muted-foreground">{index + 1}/{photos.length}</span>
        </DialogTitle>
        <div className="flex h-[65vh] items-center justify-center rounded-lg bg-muted">
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt={photo.fileName} className="max-h-full max-w-full object-contain" />
          ) : (
            <span className="text-[13px] text-muted-foreground">Loading…</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {photos.length > 1 && (
            <>
              <Button type="button" variant="outline" size="sm" onClick={() => step(-1)} aria-label="Previous photo">
                <ChevronLeftIcon className="h-4 w-4" />
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => step(1)} aria-label="Next photo">
                <ChevronRightIcon className="h-4 w-4" />
              </Button>
            </>
          )}
          <span className="flex-1" />
          <Button type="button" variant="outline" size="sm" onClick={() => downloadDocument(photo.id, photo.fileName)}>
            <DownloadIcon className="h-3.5 w-3.5" /> Download
          </Button>
          <Button type="button" variant="destructive" size="sm" onClick={() => onDelete(photo)}>
            <Trash2Icon className="h-3.5 w-3.5" /> Delete
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function RepairPhotos({ request }: { request: MaintenanceRequestDetail }) {
  const upload = useUploadDocument();
  const deleteDocument = useDeleteDocument();
  const mobile = useIsMobile();
  const queryClient = useQueryClient();
  const [openId, setOpenId] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const photos = request.documents ?? [];
  const images = photos.filter((p) => p.mimeType?.startsWith("image/") ?? true);
  const index = images.findIndex((p) => p.id === openId);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["maintenance-requests", "detail", request.id] });

  async function add(list: FileList | null) {
    const files = Array.from(list ?? []).filter((f) => f.type.startsWith("image/"));
    if (files.length === 0) return;
    let added = 0;
    for (const file of files) {
      try {
        await upload.mutateAsync({ file, category: "MAINTENANCE", maintenanceRequestId: request.id });
        added += 1;
      } catch {
        toast.error(`Could not upload ${file.name}`);
      }
    }
    refresh();
    if (added) toast.success(added === 1 ? "Photo attached" : `${added} photos attached`);
  }

  // On the phone photos open in the full-screen viewer, which can swipe through them.
  function open(photo: Photo) {
    if (!mobile) return setOpenId(photo.id);
    openDocument(photo.id, photo.fileName, images, {
      onDelete: async (file) => {
        if (await remove(file)) closeDocumentViewer();
      },
    });
  }

  async function remove(photo: { id: string }) {
    if (!window.confirm("Delete this photo?")) return false;
    try {
      await deleteDocument.mutateAsync(photo.id);
      setOpenId(null);
      refresh();
      return true;
    } catch {
      toast.error("Could not delete photo");
      return false;
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-4 md:px-6 md:py-5">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[17px] font-semibold">Photos</h2>
        <span className="text-[12.5px] text-muted-foreground">Before / after, condition</span>
      </div>
      <div className="grid grid-cols-3 gap-2 md:grid-cols-4 md:gap-3">
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            add(e.dataTransfer.files);
          }}
          className={`flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-dashed text-[12.5px] font-medium text-ink-2 focus-within:border-primary ${
            over ? "border-primary bg-accent" : "border-line-strong bg-surface-2"
          }`}
        >
          <ImagePlusIcon className="h-5 w-5 text-accent-foreground" aria-hidden="true" />
          {upload.isPending ? "Uploading…" : mobile ? "Add" : "Add photos"}
          <input
            type="file"
            multiple
            accept="image/*"
            disabled={upload.isPending}
            className="sr-only"
            onChange={(e) => {
              add(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
        {photos.map((p) => (
          <Thumb key={p.id} photo={p} onOpen={() => open(p)} />
        ))}
      </div>
      {index >= 0 && (
        <Lightbox photos={images} index={index} onIndex={(i) => setOpenId(images[i].id)} onClose={() => setOpenId(null)} onDelete={remove} />
      )}
    </section>
  );
}
