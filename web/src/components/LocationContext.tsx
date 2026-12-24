"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { getPublicApiBase } from "@/lib/env";

export type LocationSource =
  | "saved-address"
  | "user-address"
  | "geolocation"
  | "pin-locality"
  | "ip-approx";

export interface Serviceability {
  delivery: boolean;
  pickup: boolean;
  dineIn: boolean;
  catering?: boolean;
  cod?: boolean;
  codMaxRadiusKm?: number | null;
}

export interface CustomerLocation {
  label: string;
  address: string;
  pin: string;
  lat: number | null;
  lng: number | null;
  source: LocationSource;
  verified: boolean;
}

export interface SavedAddress {
  id: string;
  tag: "Home" | "Work" | "Other";
  label: string;
  address: string;
  pin: string;
  lat: number | null;
  lng: number | null;
}

interface LocationContextValue {
  activeLocation: CustomerLocation | null;
  savedAddresses: SavedAddress[];
  serviceability: Serviceability | null;
  serviceabilityMessage: string | null;
  resolving: boolean;
  isPickerOpen: boolean;
  openPicker: () => void;
  closePicker: () => void;
  applyLocation: (loc: Omit<CustomerLocation, "verified">) => Promise<{
    ok: boolean;
    error?: string;
  }>;
  addSavedAddress: (addr: Omit<SavedAddress, "id">) => SavedAddress;
  removeSavedAddress: (id: string) => void;
  clearLocation: () => void;
}

const STORAGE_KEY = "mfc_customer_location_v1";
const LocationContext = createContext<LocationContextValue | null>(null);

interface StoredState {
  activeLocation: CustomerLocation | null;
  savedAddresses: SavedAddress[];
  serviceability: Serviceability | null;
}

function readStored(): StoredState {
  if (typeof window === "undefined") {
    return { activeLocation: null, savedAddresses: [], serviceability: null };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { activeLocation: null, savedAddresses: [], serviceability: null };
    }
    const parsed = JSON.parse(raw) as Partial<StoredState>;
    return {
      activeLocation: parsed.activeLocation ?? null,
      savedAddresses: Array.isArray(parsed.savedAddresses)
        ? parsed.savedAddresses
        : [],
      serviceability: parsed.serviceability ?? null,
    };
  } catch {
    return { activeLocation: null, savedAddresses: [], serviceability: null };
  }
}

function writeStored(state: StoredState) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

export function LocationProvider({ children }: { children: React.ReactNode }) {
  const [activeLocation, setActiveLocation] = useState<CustomerLocation | null>(
    null
  );
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [serviceability, setServiceability] = useState<Serviceability | null>(
    null
  );
  const [serviceabilityMessage, setServiceabilityMessage] = useState<
    string | null
  >(null);
  const [resolving, setResolving] = useState(false);
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  // Hydrate client-side from localStorage without ever prompting geolocation
  useEffect(() => {
    const stored = readStored();
    setActiveLocation(stored.activeLocation);
    setSavedAddresses(stored.savedAddresses);
    setServiceability(stored.serviceability);
  }, []);

  const persist = useCallback(
    (
      nextLoc: CustomerLocation | null,
      nextSaved: SavedAddress[],
      nextServiceability: Serviceability | null
    ) => {
      writeStored({
        activeLocation: nextLoc,
        savedAddresses: nextSaved,
        serviceability: nextServiceability,
      });
    },
    []
  );

  const applyLocation = useCallback(
    async (
      loc: Omit<CustomerLocation, "verified">
    ): Promise<{ ok: boolean; error?: string }> => {
      const apiBase = getPublicApiBase();
      setResolving(true);
      setServiceabilityMessage(null);

      try {
        const res = await fetch(`${apiBase}/location/resolve`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            address: loc.address,
            locality: loc.label,
            pin: loc.pin || undefined,
            lat: loc.lat ?? undefined,
            lng: loc.lng ?? undefined,
            source: loc.source,
            fulfillmentMode: "delivery",
          }),
        });

        const data = (await res.json()) as {
          error?: string;
          label?: string;
          address?: string;
          pin?: string;
          lat?: number | null;
          lng?: number | null;
          source?: LocationSource;
          verified?: boolean;
          serviceability?: Serviceability;
          cod?: { available: boolean; maxRadiusKm: number | null; reason: string | null };
          message?: string | null;
        };

        if (!res.ok) {
          return {
            ok: false,
            error: data.error || "Unable to verify this location.",
          };
        }

        const resolved: CustomerLocation = {
          label: data.label || loc.label || "Selected Location",
          address: data.address || loc.address || "",
          pin: data.pin || loc.pin || "",
          lat: data.lat ?? loc.lat ?? null,
          lng: data.lng ?? loc.lng ?? null,
          source: data.source || loc.source,
          verified: Boolean(data.verified),
        };
        const nextServiceability = data.serviceability
          ? {
              ...data.serviceability,
              codMaxRadiusKm: data.cod?.maxRadiusKm ?? null,
            }
          : null;

        setActiveLocation(resolved);
        setServiceability(nextServiceability);
        setServiceabilityMessage(data.message ?? null);
        persist(resolved, savedAddresses, nextServiceability);
        return { ok: true };
      } catch {
        // Offline / unreachable fallback — preserve user-entered location as unverified
        const fallback: CustomerLocation = {
          ...loc,
          verified: loc.source !== "ip-approx",
        };
        setActiveLocation(fallback);
        persist(fallback, savedAddresses, serviceability);
        return { ok: true };
      } finally {
        setResolving(false);
      }
    },
    [persist, savedAddresses, serviceability]
  );

  const addSavedAddress = useCallback(
    (addr: Omit<SavedAddress, "id">): SavedAddress => {
      const created: SavedAddress = {
        ...addr,
        id: `addr-${Date.now().toString(36)}`,
      };
      const nextSaved = [created, ...savedAddresses].slice(0, 10);
      setSavedAddresses(nextSaved);
      persist(activeLocation, nextSaved, serviceability);
      return created;
    },
    [activeLocation, persist, savedAddresses, serviceability]
  );

  const removeSavedAddress = useCallback(
    (id: string) => {
      const nextSaved = savedAddresses.filter((a) => a.id !== id);
      setSavedAddresses(nextSaved);
      persist(activeLocation, nextSaved, serviceability);
    },
    [activeLocation, persist, savedAddresses, serviceability]
  );

  const clearLocation = useCallback(() => {
    setActiveLocation(null);
    setServiceability(null);
    setServiceabilityMessage(null);
    persist(null, savedAddresses, null);
  }, [persist, savedAddresses]);

  const value = useMemo<LocationContextValue>(
    () => ({
      activeLocation,
      savedAddresses,
      serviceability,
      serviceabilityMessage,
      resolving,
      isPickerOpen,
      openPicker: () => setIsPickerOpen(true),
      closePicker: () => setIsPickerOpen(false),
      applyLocation,
      addSavedAddress,
      removeSavedAddress,
      clearLocation,
    }),
    [
      activeLocation,
      addSavedAddress,
      applyLocation,
      clearLocation,
      isPickerOpen,
      removeSavedAddress,
      resolving,
      savedAddresses,
      serviceability,
      serviceabilityMessage,
    ]
  );

  return (
    <LocationContext.Provider value={value}>
      {children}
    </LocationContext.Provider>
  );
}

export function useLocation() {
  const ctx = useContext(LocationContext);
  if (!ctx) {
    throw new Error("useLocation must be used within LocationProvider");
  }
  return ctx;
}
