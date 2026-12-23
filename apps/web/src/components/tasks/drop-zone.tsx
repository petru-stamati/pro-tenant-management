"use client";

import { useState } from "react";
import { toast } from "sonner";
import { UploadIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const MAX_BYTES = 10 * 1024 * 1024;

/** Click or drop. Files over 10 MB, or of a type not listed in `accept`, are refused with a message. */
export function DropZone({
  label,
  hint,
  accept,
  disabled,
  onFiles,
}: {
  label: string;
  hint: string;
  accept: string;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
}) {
  const [over, setOver] = useState(false);

  function take(list: FileList | null) {
    const types = accept.split(",").map((t) => t.trim());
    const files = Array.from(list ?? []).filter((file) => {
      const typeOk = types.some((t) => (t.endsWith("/*") ? file.type.startsWith(t.slice(0, -1)) : file.type === t));
      if (!typeOk) toast.error(`${file.name}: this kind of file can't be attached here`);
      else if (file.size > MAX_BYTES) toast.error(`${file.name} is larger than 10 MB`);
      return typeOk && file.size <= MAX_BYTES;
    });
    if (files.length) onFiles(files);
  }

  return (
    <label
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (!disabled) take(e.dataTransfer.files);
      }}
      className={cn(
        "flex cursor-pointer items-center gap-3.5 rounded-xl border-[1.5px] border-dashed border-line-strong bg-surface-2 p-4 focus-within:border-primary",
        over && "border-primary bg-accent",
        disabled && "pointer-events-none opacity-60",
      )}
    >
      <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[10px] bg-accent text-accent-foreground">
        <UploadIcon className="h-[17px] w-[17px]" aria-hidden="true" />
      </span>
      <span className="flex-1">
        <span className="block text-[13.5px] font-semibold">
          {disabled ? (
            "Uploading…"
          ) : (
            <>
              <span className="md:hidden">Tap to upload</span>
              <span className="max-md:hidden">
                {label} <span className="text-accent-foreground underline">browse</span>
              </span>
            </>
          )}
        </span>
        <span className="mt-0.5 block text-[12px] text-muted-foreground">{hint}</span>
      </span>
      <input
        type="file"
        multiple
        accept={accept}
        disabled={disabled}
        className="sr-only"
        onChange={(e) => {
          take(e.target.files);
          e.target.value = "";
        }}
      />
    </label>
  );
}
