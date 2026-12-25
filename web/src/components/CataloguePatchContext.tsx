"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { MenuItem } from "@/lib/types";
import { applyCatalogueItemPatches } from "@/lib/cataloguePatchCore";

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
  const [patchedById, setPatchedById] = useState<Record<string, MenuItem>>({});
  const [removedIds, setRemovedIds] = useState<Record<string, true>>({});

  const applyPatch = useCallback((items: MenuItem[], removed: string[] = []) => {
    if (items.length === 0 && removed.length === 0) return;

    if (items.length > 0) {
      setPatchedById((prev) => {
        const next = { ...prev };
        for (const item of items) {
          next[item.id] = item;
        }
        return next;
      });
    }

    setRemovedIds((prev) => {
      const next = { ...prev };
      let dirty = false;
      for (const item of items) {
        if (next[item.id]) {
          delete next[item.id];
          dirty = true;
        }
      }
      for (const id of removed) {
        if (!next[id]) {
          next[id] = true;
          dirty = true;
        }
      }
      return dirty ? next : prev;
    });
  }, []);

  const clearPatches = useCallback(() => {
    setPatchedById({});
    setRemovedIds({});
  }, []);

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
