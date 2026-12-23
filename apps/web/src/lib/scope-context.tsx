"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";

/**
 * The sidebar context switcher's selection (Sidebar Pro, README "Context
 * switcher"). Lives in the PM/Owner layout, above the page content, so it
 * survives client-side navigation between pages in that section without
 * needing a URL param.
 */
interface ScopeContextValue {
  ownerId: string | null;
  setOwnerId: (id: string | null) => void;
  apartmentId: string | null;
  setApartmentId: (id: string | null) => void;
}

const ScopeContext = createContext<ScopeContextValue | null>(null);

export function ScopeProvider({ children }: { children: React.ReactNode }) {
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [apartmentId, setApartmentId] = useState<string | null>(null);
  return (
    <ScopeContext.Provider value={{ ownerId, setOwnerId, apartmentId, setApartmentId }}>
      {children}
    </ScopeContext.Provider>
  );
}

/**
 * Whether a record belongs to what is picked in the switcher (an owner for the
 * PM, an apartment for an owner). Lists are filtered in the browser from data
 * already loaded, so switching is immediate.
 */
export function useInScope() {
  const scope = useContext(ScopeContext);
  const ownerId = scope?.ownerId ?? null;
  const apartmentId = scope?.apartmentId ?? null;
  return useCallback(
    (record: { ownerId?: string | null; apartmentId?: string | null }) =>
      (!ownerId || record.ownerId === ownerId) && (!apartmentId || record.apartmentId === apartmentId),
    [ownerId, apartmentId],
  );
}

type ScopeKeys = { ownerId?: string | null; apartmentId?: string | null };

/** How to read the owner and apartment off the two shapes lists come in. */
export const apartmentKeys = (a: { id: string; ownerId: string }) => ({ ownerId: a.ownerId, apartmentId: a.id });
export const recordKeys = (r: {
  ownerId?: string | null;
  apartmentId?: string | null;
  apartment?: { id: string; ownerId?: string } | null;
}) => ({ ownerId: r.ownerId ?? r.apartment?.ownerId, apartmentId: r.apartmentId ?? r.apartment?.id });

/** A list response narrowed to the switcher's choice. Pass a module-level `keys` function. */
export function useScoped<T, L extends { data: T[] }>(list: L | undefined, keys: (item: T) => ScopeKeys): L | undefined {
  const inScope = useInScope();
  return useMemo(() => list && { ...list, data: list.data.filter((item) => inScope(keys(item))) }, [list, inScope, keys]);
}

/** Returns null outside a ScopeProvider (e.g. the tenant section) instead of throwing — scope is optional there. */
export function useScope() {
  return useContext(ScopeContext);
}
