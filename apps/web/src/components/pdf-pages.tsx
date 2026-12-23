"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Draws a PDF's pages into the page itself. Phones can't show a PDF inside a
 * web page on their own (Android downloads it, iPhone shows only page one).
 * The library is only loaded when a PDF is first opened.
 */
export function PdfPages({ blob }: { blob: Blob }) {
  const container = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    let cancelled = false;
    const host = container.current;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
        const task = pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false });
        const pdf = await task.promise;
        if (cancelled || !host) return void task.destroy();
        host.replaceChildren();
        setStatus("ready");
        for (let number = 1; number <= pdf.numPages; number++) {
          const page = await pdf.getPage(number);
          if (cancelled) return;
          const fit = Math.min(host.clientWidth, 900) / page.getViewport({ scale: 1 }).width;
          const viewport = page.getViewport({ scale: fit * Math.min(window.devicePixelRatio || 1, 2) });
          const canvas = document.createElement("canvas");
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          canvas.className = "mx-auto mb-3 block h-auto w-full max-w-[900px] bg-white shadow";
          canvas.setAttribute("aria-label", `Page ${number} of ${pdf.numPages}`);
          host.appendChild(canvas);
          await page.render({ canvasContext: canvas.getContext("2d")!, viewport }).promise;
        }
      } catch {
        if (!cancelled) setStatus("failed");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [blob]);

  return (
    <div className="h-full overflow-y-auto p-3">
      {status !== "ready" && (
        <p className="py-10 text-center text-[13px] text-white/70">
          {status === "loading" ? "Opening…" : "This PDF can't be shown here. Use Download."}
        </p>
      )}
      <div ref={container} />
    </div>
  );
}
