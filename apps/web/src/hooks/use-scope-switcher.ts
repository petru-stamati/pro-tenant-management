import { useOwners } from "@/hooks/use-owners";
import { useApartments } from "@/hooks/use-apartments";
import { apartmentKeys, useScope, useScoped } from "@/lib/scope-context";
import { formatApartment } from "@/lib/format";

/** What the "All owners / All my apartments" switcher shows and offers, for the sidebar and the phone alike. */
export function useScopeSwitcher(role: "pm" | "owner") {
  const scope = useScope();
  const { data: owners } = useOwners(undefined, { enabled: role === "pm" });
  const { data: apartments } = useApartments();
  const scopedApartments = useScoped(apartments, apartmentKeys);

  const selected = (role === "pm" ? scope?.ownerId : scope?.apartmentId) ?? null;
  const options: { id: string | null; label: string }[] =
    role === "pm"
      ? [{ id: null, label: "All owners" }, ...(owners?.data.map((o) => ({ id: o.id, label: o.companyName })) ?? [])]
      : [{ id: null, label: "All my apartments" }, ...(apartments?.data.map((a) => ({ id: a.id, label: formatApartment(a.name) })) ?? [])];
  const count = scopedApartments?.data.length;

  return {
    selected,
    options,
    title: options.find((o) => o.id === selected)?.label ?? options[0].label,
    count,
    subtitle: role === "pm" ? `${count ?? "…"} units · ${owners?.meta.total ?? "…"} owners` : `${count ?? "…"} units`,
    select: (id: string | null) => (role === "pm" ? scope?.setOwnerId(id) : scope?.setApartmentId(id)),
  };
}
