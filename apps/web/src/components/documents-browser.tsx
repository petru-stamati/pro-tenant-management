"use client";

import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ChevronRightIcon, DownloadIcon, FileTextIcon, FilmIcon, PencilIcon, SearchIcon } from "lucide-react";
import {
  downloadDocument,
  useAllDocuments,
  useUpdateDocument,
  useUploadDocument,
  type DocumentItem,
} from "@/hooks/use-documents";
import { useApartments } from "@/hooks/use-apartments";
import { useThumbnail } from "@/hooks/use-thumbnail";
import { apartmentKeys, recordKeys, useScoped } from "@/lib/scope-context";
import { openDocument } from "@/lib/document-viewer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ApiError } from "@/lib/api-client";
import { dateFormatter, formatApartment } from "@/lib/format";
import { cn } from "@/lib/utils";

const CATEGORY_LABEL: Record<string, string> = {
  CONTRACT: "Contract",
  ANNEX: "Annex",
  RENEWAL: "Renewal",
  ID_PASSPORT: "ID / passport",
  MOVE_IN_REPORT: "Move-in report",
  MOVE_OUT_REPORT: "Move-out report",
  INVOICE: "Invoice",
  RECEIPT: "Proof of payment",
  INSURANCE: "Insurance",
  PHOTO: "Photo",
  VIDEO: "Video",
  MAINTENANCE: "Repair file",
  OTHER: "Other",
};

/** The folders each apartment is split into, in the order they are shown. */
const FOLDERS = [
  { id: "contracts", label: "Contracts" },
  { id: "ids", label: "ID documents" },
  { id: "reports", label: "Move-in / out" },
  { id: "invoices", label: "Invoices" },
  { id: "receipts", label: "Payments" },
  { id: "meters", label: "Meters" },
  { id: "repairs", label: "Repairs" },
  { id: "photos", label: "Photos" },
  { id: "insurance", label: "Insurance" },
  { id: "other", label: "Other" },
] as const;
type FolderId = (typeof FOLDERS)[number]["id"];

function folderOf(d: DocumentItem): FolderId {
  if (d.utilityRecord || d.utilityRecordId) return "meters";
  switch (d.category) {
    case "CONTRACT":
    case "ANNEX":
    case "RENEWAL":
      return "contracts";
    case "ID_PASSPORT":
      return "ids";
    case "MOVE_IN_REPORT":
    case "MOVE_OUT_REPORT":
      return "reports";
    case "INVOICE":
      return "invoices";
    case "RECEIPT":
      return "receipts";
    case "MAINTENANCE":
      return "repairs";
    case "PHOTO":
    case "VIDEO":
      return "photos";
    case "INSURANCE":
      return "insurance";
    default:
      return "other";
  }
}

const formatSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

const monthLabel = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { month: "long", year: "numeric" });

const NO_APARTMENT = "none";

export function DocumentsBrowser({ canManage }: { canManage: boolean }) {
  const { data: allDocuments, isLoading } = useAllDocuments();
  const documents = useScoped(allDocuments, recordKeys);
  const { data: allApartments } = useApartments();
  const apartments = useScoped(allApartments, apartmentKeys);
  const [search, setSearch] = useState("");
  const [folder, setFolder] = useState<FolderId | "all">("all");
  const [apartmentId, setApartmentId] = useState("");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [editing, setEditing] = useState<DocumentItem | null>(null);
  const [uploading, setUploading] = useState(false);

  const apartmentName = useMemo(
    () => new Map(allApartments?.data.map((a) => [a.id, formatApartment(a.name)]) ?? []),
    [allApartments],
  );
  const nameOf = (d: DocumentItem) =>
    d.apartmentId ? (apartmentName.get(d.apartmentId) ?? formatApartment(d.apartment?.name ?? "")) : "Not assigned to an apartment";

  const term = search.trim().toLowerCase();
  // Everything but the folder chip, so the chips can show how many each holds.
  const matching = (documents?.data ?? []).filter(
    (d) =>
      (!apartmentId || (d.apartmentId ?? NO_APARTMENT) === apartmentId) &&
      (!term || `${d.fileName} ${nameOf(d)} ${CATEGORY_LABEL[d.category] ?? d.category}`.toLowerCase().includes(term)),
  );
  const shown = folder === "all" ? matching : matching.filter((d) => folderOf(d) === folder);

  const counts = new Map<FolderId, number>();
  matching.forEach((d) => counts.set(folderOf(d), (counts.get(folderOf(d)) ?? 0) + 1));

  const byApartment = new Map<string, DocumentItem[]>();
  shown.forEach((d) => {
    const key = d.apartmentId ?? NO_APARTMENT;
    byApartment.set(key, [...(byApartment.get(key) ?? []), d]);
  });
  const groups = [...byApartment.entries()]
    .map(([id, docs]) => ({ id, name: nameOf(docs[0]), docs }))
    .sort((a, b) => (a.id === NO_APARTMENT ? -1 : b.id === NO_APARTMENT ? 1 : a.name.localeCompare(b.name, "en", { numeric: true })));

  // While narrowing things down, show the results without asking for a click.
  const expandByDefault = !!term || !!apartmentId || folder !== "all" || groups.length === 1;

  return (
    <div className="mx-auto max-w-[1100px]">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-[27px] leading-tight font-semibold md:text-[23px]">Documents</h1>
          <p className="text-[13.5px] text-muted-foreground">
            {shown.length} files · {groups.length} {groups.length === 1 ? "folder" : "folders"}
          </p>
        </div>
        {canManage && (
          <Button onClick={() => setUploading(true)} className="max-md:h-11">
            + Upload document
          </Button>
        )}
      </div>

      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <label className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            aria-label="Search documents"
            placeholder="Search file name, apartment or type…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-11 pl-9 md:h-9"
          />
        </label>
        <select
          aria-label="Apartment"
          value={apartmentId}
          onChange={(e) => setApartmentId(e.target.value)}
          className="h-11 rounded-lg border border-input bg-card px-2.5 text-base sm:w-[260px] md:h-9 md:text-[13px]"
        >
          <option value="">All apartments</option>
          {apartments?.data.map((a) => (
            <option key={a.id} value={a.id}>
              {formatApartment(a.name)}
            </option>
          ))}
          <option value={NO_APARTMENT}>Not assigned</option>
        </select>
      </div>

      <div className="mb-4 flex gap-2 overflow-x-auto [scrollbar-width:none] md:flex-wrap">
        {[{ id: "all" as const, label: "All", count: matching.length }, ...FOLDERS.map((f) => ({ ...f, count: counts.get(f.id) ?? 0 }))]
          .filter((f) => f.id === "all" || f.count > 0 || f.id === folder)
          .map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={folder === f.id}
              onClick={() => setFolder(f.id)}
              className={cn(
                "h-[34px] shrink-0 rounded-full border px-3.5 text-[12.5px] font-medium whitespace-nowrap",
                folder === f.id ? "border-foreground bg-foreground text-background" : "border-border bg-card",
              )}
            >
              {f.label} <span className="font-mono opacity-70">{f.count}</span>
            </button>
          ))}
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : groups.length === 0 ? (
        <div className="rounded-[14px] border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          No documents match this filter.
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {groups.map((group) => {
            const expanded = open[group.id] ?? expandByDefault;
            return (
              <section key={group.id} className="overflow-hidden rounded-[14px] border border-border bg-card">
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpen((o) => ({ ...o, [group.id]: !expanded }))}
                  className="flex min-h-12 w-full items-center gap-2.5 px-4 py-2.5 text-left hover:bg-muted/50"
                >
                  <ChevronRightIcon className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", expanded && "rotate-90")} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{group.name}</span>
                  <span className="font-mono text-[12px] whitespace-nowrap text-muted-foreground">{group.docs.length}</span>
                </button>
                {expanded &&
                  FOLDERS.map((f) => {
                    const docs = group.docs
                      .filter((d) => folderOf(d) === f.id)
                      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
                    if (docs.length === 0) return null;
                    return (
                      <div key={f.id} className="border-t border-divider">
                        <h3 className="bg-surface-2 px-4 py-1.5 text-[10.5px] font-semibold tracking-[1.1px] text-muted-foreground uppercase">
                          {f.label} · {docs.length}
                        </h3>
                        <ul>
                          {docs.map((d) => (
                            <DocumentRow
                              key={d.id}
                              doc={d}
                              onOpen={() => openDocument(d.id, d.fileName, docs)}
                              onEdit={canManage ? () => setEditing(d) : undefined}
                            />
                          ))}
                        </ul>
                      </div>
                    );
                  })}
              </section>
            );
          })}
        </div>
      )}

      {editing && <RefileDialog doc={editing} apartments={allApartments?.data ?? []} onClose={() => setEditing(null)} />}
      {uploading && <UploadDialog apartments={apartments?.data ?? []} initialApartment={apartmentId} onClose={() => setUploading(false)} />}
    </div>
  );
}

function DocumentRow({ doc, onOpen, onEdit }: { doc: DocumentItem; onOpen: () => void; onEdit?: () => void }) {
  const isImage = doc.mimeType?.startsWith("image/");
  const { ref, url } = useThumbnail<HTMLSpanElement>(isImage ? doc.id : null);
  const Icon = doc.mimeType?.startsWith("video/") ? FilmIcon : FileTextIcon;
  const detail = doc.utilityRecord
    ? `${doc.utilityRecord.utilityType.replace(/_/g, " ").toLowerCase()} · ${monthLabel(doc.utilityRecord.periodMonth)}`
    : `${CATEGORY_LABEL[doc.category] ?? doc.category}${doc.periodMonth ? ` · ${monthLabel(doc.periodMonth)}` : ""}`;
  const icon = "flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground md:h-9 md:w-9";

  return (
    <li className="flex items-center gap-1 border-t border-divider pr-2 first:border-t-0">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-2 text-left hover:bg-muted/40">
        <span ref={ref} className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="" className="h-full w-full object-cover" />
          ) : (
            <Icon className="h-[18px] w-[18px] text-muted-foreground" aria-hidden="true" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13.5px] font-medium">{doc.fileName}</span>
          <span className="block truncate text-[12px] text-muted-foreground">
            {detail} · {dateFormatter.format(new Date(doc.createdAt))} · {formatSize(doc.sizeBytes)}
          </span>
        </span>
      </button>
      {onEdit && (
        <button type="button" onClick={onEdit} aria-label={`Re-file ${doc.fileName}`} title="Change type or apartment" className={icon}>
          <PencilIcon className="h-4 w-4" />
        </button>
      )}
      <button
        type="button"
        onClick={() => downloadDocument(doc.id, doc.fileName).catch(() => toast.error("Download failed"))}
        aria-label={`Download ${doc.fileName}`}
        title="Download"
        className={icon}
      >
        <DownloadIcon className="h-4 w-4" />
      </button>
    </li>
  );
}

const selectClass = "h-11 w-full rounded-lg border border-input bg-card px-2.5 text-base md:h-9 md:text-[13px]";

function RefileDialog({ doc, apartments, onClose }: { doc: DocumentItem; apartments: { id: string; name: string }[]; onClose: () => void }) {
  const update = useUpdateDocument();
  const [category, setCategory] = useState(doc.category);
  const [apartmentId, setApartmentId] = useState(doc.apartmentId ?? "");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      await update.mutateAsync({
        id: doc.id,
        category,
        apartmentId: apartmentId && apartmentId !== doc.apartmentId ? apartmentId : undefined,
      });
      toast.success("Document moved");
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not move the document");
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Change type or apartment</DialogTitle>
        </DialogHeader>
        <form onSubmit={save} className="flex flex-col gap-3">
          <p className="truncate text-[13px] text-muted-foreground">{doc.fileName}</p>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="refile-type">Type</Label>
            <select id="refile-type" value={category} onChange={(e) => setCategory(e.target.value)} className={selectClass}>
              {Object.entries(CATEGORY_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="refile-apartment">Apartment</Label>
            <select id="refile-apartment" value={apartmentId} onChange={(e) => setApartmentId(e.target.value)} className={selectClass}>
              {!doc.apartmentId && <option value="">Not assigned</option>}
              {apartments.map((a) => (
                <option key={a.id} value={a.id}>
                  {formatApartment(a.name)}
                </option>
              ))}
            </select>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={update.isPending}>
              {update.isPending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function UploadDialog({
  apartments,
  initialApartment,
  onClose,
}: {
  apartments: { id: string; name: string }[];
  initialApartment: string;
  onClose: () => void;
}) {
  const upload = useUploadDocument();
  const fileInput = useRef<HTMLInputElement>(null);
  const [category, setCategory] = useState("");
  const [apartmentId, setApartmentId] = useState(initialApartment === NO_APARTMENT ? "" : initialApartment);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    let done = 0;
    try {
      for (const file of files) {
        await upload.mutateAsync({ file, category, apartmentId });
        done++;
      }
      toast.success(done === 1 ? "Document uploaded" : `${done} documents uploaded`);
      onClose();
    } catch (err) {
      // Keep only what still needs uploading, so trying again doesn't duplicate.
      setFiles(files.slice(done));
      if (fileInput.current) fileInput.current.value = "";
      setError(`${done} uploaded. ${err instanceof ApiError ? err.message : "The next one failed."}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Upload documents</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="upload-apartment">Apartment</Label>
            <select id="upload-apartment" required value={apartmentId} onChange={(e) => setApartmentId(e.target.value)} className={selectClass}>
              <option value="">Select an apartment</option>
              {apartments.map((a) => (
                <option key={a.id} value={a.id}>
                  {formatApartment(a.name)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="upload-type">Type</Label>
            <select id="upload-type" required value={category} onChange={(e) => setCategory(e.target.value)} className={selectClass}>
              <option value="">Select a type</option>
              {Object.entries(CATEGORY_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="upload-files">Files</Label>
            <input
              id="upload-files"
              ref={fileInput}
              type="file"
              multiple
              required={files.length === 0}
              onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
              className="text-sm file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-sm"
            />
          </div>
          {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="submit" disabled={busy || !files.length || !category || !apartmentId}>
              {busy ? "Uploading…" : files.length > 1 ? `Upload ${files.length} files` : "Upload"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
