"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { MenuItem } from "@/lib/types";
import { applyCatalogueItemPatches } from "@/lib/cataloguePatchCore";
import { pruneExpiredEntries, WEB_CACHE_TTLS } from "@/lib/cacheConfig";

interface CataloguePatchContextValue {
  patchedById: Record<string, MenuItem>;
  removedIds: Record<string, true>;
  applyPatch: (items: MenuItem[], removed?: string[]) => void;
  clearPatches: () => void;
}

const EMPTY_PATCH_CTX: CataloguePatchContextValue = {
  patchedById: {},
  removedIds: {},
  applyPatch: () => {},
  clearPatches: () => {},
};

const CataloguePatchContext =
  createContext<CataloguePatchContextValue>(EMPTY_PATCH_CTX);

export function CataloguePatchProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [patchEntries, setPatchEntries] = useState<
    Record<string, { value: MenuItem; expiresAt: number }>
  >({});
  const [removedEntries, setRemovedEntries] = useState<
    Record<string, { value: true; expiresAt: number }>
  >({});

  const applyPatch = useCallback((items: MenuItem[], removed: string[] = []) => {
    if (items.length === 0 && removed.length === 0) return;
    const now = Date.now();
    const expiresAt = now + WEB_CACHE_TTLS.cataloguePatchTtlMs;

    if (items.length > 0) {
      setPatchEntries((prev) => {
        const base = pruneExpiredEntries(prev, now);
        const next = { ...base };
        for (const item of items) {
          next[item.id] = { value: item, expiresAt };
        }
        return next;
      });
    }

    setRemovedEntries((prev) => {
      const base = pruneExpiredEntries(prev, now);
      const next = { ...base };
      let dirty = base !== prev;
      for (const item of items) {
        if (next[item.id]) {
          delete next[item.id];
          dirty = true;
        }
      }
      for (const id of removed) {
        next[id] = { value: true, expiresAt };
        dirty = true;
      }
      return dirty ? next : prev;
    });
  }, []);

  const clearPatches = useCallback(() => {
    setPatchEntries({});
    setRemovedEntries({});
  }, []);

  const patchedById = useMemo(() => {
    const out: Record<string, MenuItem> = {};
    for (const [id, entry] of Object.entries(patchEntries)) {
      out[id] = entry.value;
    }
    return out;
  }, [patchEntries]);

  const removedIds = useMemo(() => {
    const out: Record<string, true> = {};
    for (const id of Object.keys(removedEntries)) {
      out[id] = true;
    }
    return out;
  }, [removedEntries]);

  const value = useMemo(
    () => ({ patchedById, removedIds, applyPatch, clearPatches }),
    [patchedById, removedIds, applyPatch, clearPatches]
  );

  return (
    <CataloguePatchContext.Provider value={value}>
      {children}
    </CataloguePatchContext.Provider>
  );
}

export function useCataloguePatch(): CataloguePatchContextValue {
  return useContext(CataloguePatchContext);
}

export function usePatchedMenuItems(items: MenuItem[]): MenuItem[] {
  const { patchedById, removedIds } = useCataloguePatch();
  return useMemo(
    () => applyCatalogueItemPatches(items, patchedById, removedIds),
    [items, patchedById, removedIds]
  );
}
