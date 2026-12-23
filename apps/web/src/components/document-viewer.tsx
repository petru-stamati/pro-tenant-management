"use client";

import { useEffect, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { ChevronLeftIcon, ChevronRightIcon, DownloadIcon, Trash2Icon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { downloadDocument, fetchDocumentBlob } from "@/hooks/use-documents";
import { closeDocumentViewer, showViewerFile, useViewerState } from "@/lib/document-viewer";
import { PdfPages } from "@/components/pdf-pages";

const button =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-white/90 hover:bg-white/10 md:h-9 md:w-9";

/** Photos, PDFs, video and text are shown in the app; anything else is offered as a download. */
export function DocumentViewer() {
  const state = useViewerState();
  const file = state?.files[state.index];
  const many = (state?.files.length ?? 0) > 1;

  return (
    <Dialog.Root open={!!state} onOpenChange={(open) => !open && closeDocumentViewer()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[70] bg-[#0a0d0b]/95" />
        <Dialog.Popup
          className="fixed inset-0 z-[70] flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] outline-none"
          onKeyDown={(e) => {
            if (!state || !many) return;
            if (e.key === "ArrowLeft") showViewerFile(state.index - 1);
            if (e.key === "ArrowRight") showViewerFile(state.index + 1);
          }}
        >
          {file && state && (
            <>
              <div className="flex items-center gap-2 px-3 py-2">
                <button type="button" onClick={closeDocumentViewer} aria-label="Close" className={button}>
                  <XIcon className="h-5 w-5" />
                </button>
                <Dialog.Title className="min-w-0 flex-1 truncate text-[14px] font-semibold text-white">{file.fileName}</Dialog.Title>
                {many && (
                  <>
                    <button type="button" onClick={() => showViewerFile(state.index - 1)} aria-label="Previous file" className={button}>
                      <ChevronLeftIcon className="h-5 w-5" />
                    </button>
                    <span className="font-mono text-[12px] whitespace-nowrap text-white/70">
                      {state.index + 1}/{state.files.length}
                    </span>
                    <button type="button" onClick={() => showViewerFile(state.index + 1)} aria-label="Next file" className={button}>
                      <ChevronRightIcon className="h-5 w-5" />
                    </button>
                  </>
                )}
                {state.onDelete && (
                  <button type="button" onClick={() => state.onDelete?.(file)} aria-label="Delete" className={button}>
                    <Trash2Icon className="h-5 w-5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => downloadDocument(file.id, file.fileName).catch(() => toast.error("Download failed"))}
                  aria-label="Download"
                  className={button}
                >
                  <DownloadIcon className="h-5 w-5" />
                </button>
              </div>
              <div className="min-h-0 flex-1">
                <FileBody key={file.id} id={file.id} fileName={file.fileName} />
              </div>
            </>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function FileBody({ id, fileName }: { id: string; fileName: string }) {
  const [file, setFile] = useState<{ blob: Blob; url: string; text?: string } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let url: string | null = null;
    let cancelled = false;
    fetchDocumentBlob(id)
      .then(async (blob) => {
        const text = blob.type.startsWith("text/") ? await blob.text() : undefined;
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setFile({ blob, url, text });
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);

  const message = (text: string) => <p className="flex h-full items-center justify-center px-6 text-center text-[13.5px] text-white/70">{text}</p>;
  if (failed) return message("This file could not be opened.");
  if (!file) return message("Opening…");

  const type = file.blob.type;
  if (type.startsWith("image/") && !/hei[cf]/.test(type)) {
    return (
      <div className="flex h-full items-center justify-center overflow-auto p-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={file.url} alt={fileName} className="max-h-full max-w-full object-contain" />
      </div>
    );
  }
  if (type === "application/pdf") {
    // A computer's browser has a good PDF viewer of its own (zoom, print, search).
    const builtIn = navigator.pdfViewerEnabled && window.matchMedia("(pointer: fine)").matches;
    return builtIn ? <iframe src={file.url} title={fileName} className="h-full w-full border-0" /> : <PdfPages blob={file.blob} />;
  }
  if (type.startsWith("video/")) {
    return <video src={file.url} controls className="h-full w-full" />;
  }
  if (file.text !== undefined) {
    return <pre className="h-full overflow-auto bg-white p-4 text-[12.5px] whitespace-pre-wrap text-black">{file.text}</pre>;
  }
  return message("This kind of file can't be previewed. Use the download button above.");
}
