"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useCustomerAuth } from "@/components/CustomerAuthContext";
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
  cod?: boolean;
  codMaxRadiusKm?: number | null;
}

export interface CustomerLocation {
  id?: string;
  label: string;
  address: string;
  pin: string;
  lat: number | null;
  lng: number | null;
  source: LocationSource;
  verified: boolean;
  isDefault?: boolean;
}

export interface SavedAddress {
  id: string;
  tag: "Home" | "Work" | "Other";
  label: string;
  address: string;
  pin: string;
  lat: number | null;
  lng: number | null;
  isDefault?: boolean;
  doorNo?: string;
  addressLine2?: string;
  street?: string;
  locality?: string;
  city?: string;
  state?: string;
  recipientName?: string;
  contactNumber?: string;
  deliveryInstructions?: string;
}

interface ServerAddressRow {
  id: string;
  tag: "Home" | "Work" | "Other";
  recipientName?: string;
  contactNumber?: string;
  doorNo: string;
  addressLine2?: string;
  street: string;
  locality?: string;
  city?: string;
  state?: string;
  pin: string;
  deliveryInstructions?: string;
  latitude?: number | null;
  longitude?: number | null;
  isDefault: boolean;
}

export interface AddressWriteInput {
  tag: "Home" | "Work" | "Other";
  doorNo: string;
  street: string;
  locality?: string;
  city?: string;
  state?: string;
  pin: string;
  isDefault?: boolean;
  lat?: number | null;
  lng?: number | null;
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
  saveAddress: (input: AddressWriteInput, editingId?: string | null) => Promise<{
    ok: boolean;
    address?: SavedAddress;
    error?: string;
  }>;
  setDefaultAddress: (id: string) => Promise<{ ok: boolean; error?: string }>;
  removeSavedAddress: (id: string) => Promise<void>;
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

function formatServerAddress(row: ServerAddressRow): SavedAddress {
  const parts = [
    row.doorNo,
    row.addressLine2,
    row.street,
    row.locality,
    row.city,
    row.state,
  ]
    .map((p) => String(p || "").trim())
    .filter(Boolean);
  const full = parts.join(", ");
  return {
    id: row.id,
    tag: row.tag || "Home",
    label: row.tag || "Home",
    address: row.pin ? `${full}, ${row.pin}` : full,
    pin: row.pin || "",
    lat: typeof row.latitude === "number" ? row.latitude : null,
    lng: typeof row.longitude === "number" ? row.longitude : null,
    isDefault: Boolean(row.isDefault),
    doorNo: row.doorNo || "",
    addressLine2: row.addressLine2 || "",
    street: row.street || "",
    locality: row.locality || "",
    city: row.city || "",
    state: row.state || "",
    recipientName: row.recipientName || "",
    contactNumber: row.contactNumber || "",
    deliveryInstructions: row.deliveryInstructions || "",
  };
}

function toCustomerLocation(addr: SavedAddress): CustomerLocation {
  return {
    id: addr.id,
    label: addr.tag,
    address: addr.address,
    pin: addr.pin,
    lat: addr.lat,
    lng: addr.lng,
    source: "saved-address",
    verified: true,
    isDefault: Boolean(addr.isDefault),
  };
}

export function LocationProvider({ children }: { children: React.ReactNode }) {
  const { customer, loading: authLoading, authedFetch } = useCustomerAuth();
  const [activeLocation, setActiveLocation] = useState<CustomerLocation | null>(null);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [serviceability, setServiceability] = useState<Serviceability | null>(null);
  const [serviceabilityMessage, setServiceabilityMessage] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  const activeLocationRef = useRef<CustomerLocation | null>(null);
  const savedAddressesRef = useRef<SavedAddress[]>([]);
  const serviceabilityRef = useRef<Serviceability | null>(null);
  const lastCustomerIdRef = useRef<string | null>(null);

  useEffect(() => {
    activeLocationRef.current = activeLocation;
  }, [activeLocation]);
  useEffect(() => {
    savedAddressesRef.current = savedAddresses;
  }, [savedAddresses]);
  useEffect(() => {
    serviceabilityRef.current = serviceability;
  }, [serviceability]);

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

  // Hydrate guest/cached state on mount
  useEffect(() => {
    let mounted = true;
    queueMicrotask(() => {
      if (!mounted) return;
      const stored = readStored();
      if (stored.activeLocation) setActiveLocation(stored.activeLocation);
      if (stored.savedAddresses.length > 0) setSavedAddresses(stored.savedAddresses);
      if (stored.serviceability) setServiceability(stored.serviceability);
    });
    return () => {
      mounted = false;
    };
  }, []);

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

        const data = (await res.json().catch(() => ({}))) as {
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
            error: data.error || "Unable to update this location.",
          };
        }

        const resolved: CustomerLocation = {
          ...(loc.id ? { id: loc.id } : {}),
          label: data.label || loc.label || "Delivery Location",
          address: data.address || loc.address || "",
          pin: data.pin || loc.pin || "",
          lat: data.lat ?? loc.lat ?? null,
          lng: data.lng ?? loc.lng ?? null,
          source: data.source || loc.source,
          verified: Boolean(data.verified),
          ...(loc.isDefault !== undefined ? { isDefault: loc.isDefault } : {}),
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
        persist(resolved, savedAddressesRef.current, nextServiceability);
        return { ok: true };
      } catch {
        const fallback: CustomerLocation = {
          ...loc,
          verified: loc.source !== "ip-approx",
        };
        setActiveLocation(fallback);
        persist(fallback, savedAddressesRef.current, serviceabilityRef.current);
        return { ok: true };
      } finally {
        setResolving(false);
      }
    },
    [persist]
  );

  // Sync signed-in customer's saved addresses and auto-apply default address quietly
  useEffect(() => {
    if (authLoading) return;
    if (!customer) {
      if (lastCustomerIdRef.current !== null) {
        lastCustomerIdRef.current = null;
        setSavedAddresses([]);
        setActiveLocation(null);
        setServiceability(null);
        persist(null, [], null);
      }
      return;
    }

    const customerChanged = lastCustomerIdRef.current !== customer.id;
    lastCustomerIdRef.current = customer.id;
    let active = true;

    authedFetch("/customer/addresses")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { addresses?: ServerAddressRow[] } | null) => {
        if (!active || !data || !Array.isArray(data.addresses)) return;
        const mapped = data.addresses.map(formatServerAddress);
        setSavedAddresses(mapped);

        const defaultAddr = mapped.find((a) => a.isDefault) ?? mapped[0] ?? null;
        const current = activeLocationRef.current;

        if (!current && defaultAddr) {
          const nextLoc = toCustomerLocation(defaultAddr);
          setActiveLocation(nextLoc);
          persist(nextLoc, mapped, serviceabilityRef.current);
          void applyLocation(nextLoc);
        } else if (current?.id) {
          const refreshed = mapped.find((a) => a.id === current.id);
          if (refreshed) {
            const nextLoc = toCustomerLocation(refreshed);
            setActiveLocation(nextLoc);
            persist(nextLoc, mapped, serviceabilityRef.current);
          } else if (defaultAddr && customerChanged) {
            const nextLoc = toCustomerLocation(defaultAddr);
            setActiveLocation(nextLoc);
            persist(nextLoc, mapped, serviceabilityRef.current);
            void applyLocation(nextLoc);
          }
        } else {
          persist(current, mapped, serviceabilityRef.current);
        }
      })
      .catch(() => {
        // Keep existing cached state silently
      });

    return () => {
      active = false;
    };
  }, [authLoading, customer, authedFetch, applyLocation, persist]);

  const addSavedAddress = useCallback(
    (addr: Omit<SavedAddress, "id">): SavedAddress => {
      const created: SavedAddress = {
        ...addr,
        id: `addr-${Date.now().toString(36)}`,
      };
      const nextSaved = [created, ...savedAddressesRef.current].slice(0, 10);
      setSavedAddresses(nextSaved);
      persist(activeLocationRef.current, nextSaved, serviceabilityRef.current);
      return created;
    },
    [persist]
  );

  const saveAddress = useCallback(
    async (
      input: AddressWriteInput,
      editingId?: string | null
    ): Promise<{ ok: boolean; address?: SavedAddress; error?: string }> => {
      const cleanDoor = input.doorNo.trim();
      const cleanStreet = input.street.trim();
      const cleanLocality = (input.locality || "").trim();
      const cleanPin = input.pin.trim();

      if (!customer) {
        const fullAddr = [cleanDoor, cleanStreet, cleanLocality, cleanPin]
          .filter(Boolean)
          .join(", ");
        const created: SavedAddress = {
          id: editingId || `addr-${Date.now().toString(36)}`,
          tag: input.tag,
          label: input.tag,
          address: fullAddr,
          pin: cleanPin,
          lat: input.lat ?? null,
          lng: input.lng ?? null,
          isDefault: Boolean(input.isDefault),
          doorNo: cleanDoor,
          street: cleanStreet,
          locality: cleanLocality,
        };
        const prev = savedAddressesRef.current.filter((a) => a.id !== created.id);
        const normalized = created.isDefault
          ? prev.map((a) => ({ ...a, isDefault: false }))
          : prev;
        const nextSaved = [created, ...normalized].slice(0, 10);
        setSavedAddresses(nextSaved);
        const nextLoc = toCustomerLocation(created);
        setActiveLocation(nextLoc);
        persist(nextLoc, nextSaved, serviceabilityRef.current);
        void applyLocation(nextLoc);
        return { ok: true, address: created };
      }

      try {
        const endpoint = editingId
          ? `/customer/addresses/${encodeURIComponent(editingId)}`
          : "/customer/addresses";
        const res = await authedFetch(endpoint, {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tag: input.tag,
            recipientName: customer.name || null,
            contactNumber: customer.phone || null,
            doorNo: cleanDoor,
            addressLine2: null,
            street: cleanStreet,
            locality: cleanLocality || null,
            city: input.city?.trim() || null,
            state: input.state?.trim() || null,
            pin: cleanPin,
            deliveryInstructions: null,
            isDefault: Boolean(input.isDefault),
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          address?: ServerAddressRow;
          error?: string;
        };
        if (!res.ok || !data.address) {
          return { ok: false, error: data.error || "Could not save address." };
        }
        const saved = formatServerAddress({
          ...data.address,
          latitude: data.address.latitude ?? input.lat ?? null,
          longitude: data.address.longitude ?? input.lng ?? null,
        });
        const withoutSaved = savedAddressesRef.current.filter((a) => a.id !== saved.id);
        const normalized = saved.isDefault
          ? withoutSaved.map((a) => ({ ...a, isDefault: false }))
          : withoutSaved;
        const nextSaved = saved.isDefault
          ? [saved, ...normalized]
          : [...normalized, saved];
        setSavedAddresses(nextSaved);
        const nextLoc = toCustomerLocation(saved);
        setActiveLocation(nextLoc);
        persist(nextLoc, nextSaved, serviceabilityRef.current);
        void applyLocation(nextLoc);
        return { ok: true, address: saved };
      } catch {
        return { ok: false, error: "Could not save address right now." };
      }
    },
    [customer, authedFetch, applyLocation, persist]
  );

  const setDefaultAddress = useCallback(
    async (id: string): Promise<{ ok: boolean; error?: string }> => {
      if (!customer) {
        const nextSaved = savedAddressesRef.current.map((a) => ({
          ...a,
          isDefault: a.id === id,
        }));
        setSavedAddresses(nextSaved);
        const target = nextSaved.find((a) => a.id === id);
        const nextLoc = target ? toCustomerLocation(target) : activeLocationRef.current;
        setActiveLocation(nextLoc);
        persist(nextLoc, nextSaved, serviceabilityRef.current);
        return { ok: true };
      }

      try {
        const res = await authedFetch(`/customer/addresses/${encodeURIComponent(id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isDefault: true }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          return { ok: false, error: data.error || "Could not update default address." };
        }
        const nextSaved = savedAddressesRef.current
          .map((a) => ({ ...a, isDefault: a.id === id }))
          .sort((a, b) => Number(Boolean(b.isDefault)) - Number(Boolean(a.isDefault)));
        setSavedAddresses(nextSaved);
        const target = nextSaved.find((a) => a.id === id);
        if (target) {
          const nextLoc = toCustomerLocation(target);
          setActiveLocation(nextLoc);
          persist(nextLoc, nextSaved, serviceabilityRef.current);
          void applyLocation(nextLoc);
        }
        return { ok: true };
      } catch {
        return { ok: false, error: "Could not update default address right now." };
      }
    },
    [customer, authedFetch, applyLocation, persist]
  );

  const removeSavedAddress = useCallback(
    async (id: string) => {
      if (customer) {
        try {
          const res = await authedFetch(`/customer/addresses/${encodeURIComponent(id)}`, {
            method: "DELETE",
          });
          if (!res.ok) return;
        } catch {
          return;
        }
      }
      const nextSaved = savedAddressesRef.current.filter((a) => a.id !== id);
      setSavedAddresses(nextSaved);
      const current = activeLocationRef.current;
      if (current?.id === id) {
        const fallback = nextSaved.find((a) => a.isDefault) ?? nextSaved[0] ?? null;
        const nextLoc = fallback ? toCustomerLocation(fallback) : null;
        setActiveLocation(nextLoc);
        persist(nextLoc, nextSaved, nextLoc ? serviceabilityRef.current : null);
      } else {
        persist(current, nextSaved, serviceabilityRef.current);
      }
    },
    [customer, authedFetch, persist]
  );

  const clearLocation = useCallback(() => {
    setActiveLocation(null);
    setServiceability(null);
    setServiceabilityMessage(null);
    persist(null, savedAddressesRef.current, null);
  }, [persist]);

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
      saveAddress,
      setDefaultAddress,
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
      saveAddress,
      savedAddresses,
      serviceability,
      serviceabilityMessage,
      setDefaultAddress,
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
  if (!ctx) throw new Error("useLocation must be used within LocationProvider");
  return ctx;
}
