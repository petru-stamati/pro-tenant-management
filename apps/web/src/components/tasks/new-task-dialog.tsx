"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useCreateTask } from "@/hooks/use-tasks";
import { useApartments } from "@/hooks/use-apartments";
import { useOwners } from "@/hooks/use-owners";
import { useCreateTenant } from "@/hooks/use-tenants";
import { useUploadDocument } from "@/hooks/use-documents";
import { ApiError } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/);
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") || parts[0] };
}

export function NewTaskDialog({
  role,
  triggerClassName,
  trigger,
}: {
  role: "PM" | "OWNER";
  triggerClassName?: string;
  /** Replaces the default "+ New task" button. */
  trigger?: React.ReactElement;
}) {
  const [open, setOpen] = useState(false);
  const { data: owners } = useOwners();
  const create = useCreateTask();
  const createTenant = useCreateTenant();
  const upload = useUploadDocument();
  const [ownerId, setOwnerId] = useState("");
  const { data: apartments } = useApartments(role === "PM" ? { ownerId: ownerId || undefined } : {});
  const [kind, setKind] = useState<"GENERAL" | "LEASE_SIGNING">("GENERAL");
  const [apartmentId, setApartmentId] = useState("");
  const [tenantName, setTenantName] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [urgent, setUrgent] = useState(false);
  const [assignedToRole, setAssignedToRole] = useState<"OWNER" | "ADMIN">("OWNER");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  const vacantApartments = (apartments?.data ?? []).filter((a) => a.status === "VACANT");

  function resetForm() {
    setOpen(false);
    setKind("GENERAL");
    setOwnerId("");
    setApartmentId("");
    setTenantName("");
    setTitle("");
    setDescription("");
    setUrgent(false);
    setAssignedToRole("OWNER");
    setFile(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      if (kind === "LEASE_SIGNING") {
        const apartment = apartments?.data.find((a) => a.id === apartmentId);
        const { firstName, lastName } = splitName(tenantName);
        const slug = tenantName.toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.+|\.+$/g, "") || "tenant";
        const tenant = await createTenant.mutateAsync({
          firstName,
          lastName,
          email: `${slug}.${Date.now()}@placeholder.tenant`,
        });
        const task = await create.mutateAsync({
          ownerId: role === "PM" ? ownerId : undefined,
          apartmentId,
          tenantId: tenant.id,
          kind: "LEASE_SIGNING",
          title: `Lease signing — ${apartment?.name ?? ""}`,
          description: description || `${tenantName} wants to rent this apartment.`,
          urgent,
          assignedToRole: "ADMIN",
        });
        if (file) {
          await upload.mutateAsync({ file, category: "CONTRACT", taskId: task.id });
        }
        toast.success("Lease signing started");
        resetForm();
        return;
      }

      const apartment = apartments?.data.find((a) => a.id === apartmentId);
      const task = await create.mutateAsync({
        ownerId: role === "PM" ? ownerId : undefined,
        apartmentId: apartmentId || undefined,
        tenantId: apartment?.currentLease?.tenantId,
        title,
        description,
        urgent,
        assignedToRole: role === "PM" ? assignedToRole : undefined,
      });
      if (file) {
        await upload.mutateAsync({ file, category: "OTHER", taskId: task.id });
      }
      toast.success("Task created");
      resetForm();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong.");
    }
  }

  const saving = create.isPending || createTenant.isPending || upload.isPending;
  const canSubmit =
    kind === "LEASE_SIGNING"
      ? apartmentId && tenantName.trim() && (role === "OWNER" || ownerId)
      : title && description && (role === "OWNER" || ownerId);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger ?? <Button className={triggerClassName}>+ New task</Button>} />
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New task</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          <div className="flex flex-col gap-2">
            <Label>Type</Label>
            <Select value={kind} onValueChange={(v) => { setKind((v as typeof kind) ?? "GENERAL"); setApartmentId(""); }}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="GENERAL">General task</SelectItem>
                <SelectItem value="LEASE_SIGNING">Lease signing — new tenant wants to rent a unit</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {role === "PM" && (
            <div className="flex flex-col gap-2">
              <Label>Owner</Label>
              <Select value={ownerId} onValueChange={(v) => { setOwnerId(v ?? ""); setApartmentId(""); }}>
                <SelectTrigger>
                  <SelectValue placeholder="Select an owner" />
                </SelectTrigger>
                <SelectContent>
                  {owners?.data.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.companyName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {kind === "LEASE_SIGNING" ? (
            <>
              <div className="flex flex-col gap-2">
                <Label>Apartment</Label>
                <Select value={apartmentId} onValueChange={(v) => setApartmentId(v ?? "")} disabled={role === "PM" && !ownerId}>
                  <SelectTrigger>
                    <SelectValue placeholder={vacantApartments.length === 0 ? "No vacant apartments" : "Select a vacant apartment"} />
                  </SelectTrigger>
                  <SelectContent>
                    {vacantApartments.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-2">
                <Label>Tenant name</Label>
                <Input required value={tenantName} onChange={(e) => setTenantName(e.target.value)} />
              </div>
              <div className="flex flex-col gap-2">
                <Label>Requirements / notes — optional</Label>
                <Textarea
                  rows={2}
                  placeholder="e.g. wants to negotiate rent, needs a TV in the unit…"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
              <p className="text-[11.5px] text-muted-foreground">
                Attach the tenant&rsquo;s ID or a draft contract below if you have it — assigned to the PM to gather documents and send for signature.
              </p>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-2">
                <Label>Apartment — optional</Label>
                <Select value={apartmentId} onValueChange={(v) => setApartmentId(v ?? "")} disabled={role === "PM" && !ownerId}>
                  <SelectTrigger>
                    <SelectValue placeholder="General (not apartment-specific)" />
                  </SelectTrigger>
                  <SelectContent>
                    {apartments?.data.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-2">
                <Label>Title</Label>
                <Input required value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div className="flex flex-col gap-2">
                <Label>Description</Label>
                <Textarea required rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
              {role === "PM" && (
                <div className="flex flex-col gap-2">
                  <Label>Assigned to</Label>
                  <Select value={assignedToRole} onValueChange={(v) => setAssignedToRole((v as "OWNER" | "ADMIN") ?? "OWNER")}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="OWNER">Owner — needs their answer/decision</SelectItem>
                      <SelectItem value="ADMIN">Myself / PM team — internal to-do</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
              {role === "OWNER" && (
                <p className="text-[11.5px] text-muted-foreground">This task will be sent to your property manager.</p>
              )}
            </>
          )}

          <label className="flex items-center gap-1.5 text-[12.5px]">
            <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} />
            Urgent
          </label>
          <div className="flex flex-col gap-2">
            <Label>{kind === "LEASE_SIGNING" ? "Tenant ID / draft contract — optional" : "Attachment — optional"}</Label>
            <Input type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </div>
          {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="submit" disabled={saving || !canSubmit}>
              {saving ? "Saving…" : kind === "LEASE_SIGNING" ? "Start lease signing" : "Create task"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
