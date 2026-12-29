"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
import {
  Briefcase,
  Check,
  Home,
  MapPin,
  Pencil,
  Plus,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type { Branch } from "@/lib/types";
import { useLocation, type SavedAddress } from "./LocationContext";

const AddressMapPicker = dynamic(
  () => import("@/features/checkout/AddressMapPicker").then((m) => m.AddressMapPicker),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-64 items-center justify-center rounded-xl border border-[#EFE3D7] bg-[#FDF7F0] text-xs text-[#6B5A50]">
        Loading...
      </div>
    ),
  }
);

function AddressTagIcon({ tag }: { tag: SavedAddress["tag"] }) {
  if (tag === "Work") return <Briefcase className="h-4 w-4" aria-hidden="true" />;
  if (tag === "Other") return <MapPin className="h-4 w-4" aria-hidden="true" />;
  return <Home className="h-4 w-4" aria-hidden="true" />;
}

function extractPin(address: string): string {
  const m = address.match(/\b(\d{6})\b/);
  return m ? m[1] : "";
}

export function LocationPickerModal({ branches = [] }: { branches?: Branch[] }) {
  const {
    activeLocation,
    savedAddresses,
    resolving,
    isPickerOpen,
    closePicker,
    applyLocation,
    saveAddress,
    setDefaultAddress,
    removeSavedAddress,
  } = useLocation();

  const [userTab, setUserTab] = useState<"addresses" | "map" | null>(null);
  const tab = userTab ?? (savedAddresses.length > 0 ? "addresses" : "map");
  const setTab = (next: "addresses" | "map") => setUserTab(next);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [tag, setTag] = useState<"Home" | "Work" | "Other">("Home");
  const [doorNo, setDoorNo] = useState("");
  const [street, setStreet] = useState("");
  const [locality, setLocality] = useState("");
  const [pin, setPin] = useState("");
  const [makeDefault, setMakeDefault] = useState(false);
  const [mapSelection, setMapSelection] = useState<{
    address: string;
    lat: number;
    lng: number;
    pin: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [saving, setSaving] = useState(false);

  const handleClose = () => {
    setErrorMsg("");
    setUserTab(null);
    setShowForm(false);
    setEditingId(null);
    closePicker();
  };

  useEffect(() => {
    if (!isPickerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setErrorMsg("");
        setUserTab(null);
        setShowForm(false);
        setEditingId(null);
        closePicker();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isPickerOpen, closePicker]);

  const openNewForm = () => {
    setEditingId(null);
    setTag("Home");
    setDoorNo("");
    setStreet(mapSelection?.address || "");
    setLocality("");
    setPin(mapSelection?.pin || "");
    setMakeDefault(savedAddresses.length === 0);
    setErrorMsg("");
    setShowForm(true);
  };

  const openEditForm = (addr: SavedAddress) => {
    setEditingId(addr.id);
    setTag(addr.tag);
    setDoorNo(addr.doorNo || "");
    setStreet(addr.street || addr.address);
    setLocality(addr.locality || "");
    setPin(addr.pin || "");
    setMakeDefault(Boolean(addr.isDefault));
    setErrorMsg("");
    setShowForm(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    const cleanDoor = doorNo.trim();
    const cleanStreet = street.trim();
    const cleanPin = pin.trim();
    if (!cleanDoor) {
      setErrorMsg("Enter your door or flat number.");
      return;
    }
    if (cleanStreet.length < 3) {
      setErrorMsg("Enter your street, area, or nearby landmark.");
      return;
    }
    if (!/^\d{6}$/.test(cleanPin)) {
      setErrorMsg("Enter a valid 6-digit PIN code.");
      return;
    }

    setSaving(true);
    const res = await saveAddress(
      {
        tag,
        doorNo: cleanDoor,
        street: cleanStreet,
        locality: locality.trim(),
        pin: cleanPin,
        isDefault: makeDefault,
        lat: mapSelection?.lat ?? null,
        lng: mapSelection?.lng ?? null,
      },
      editingId
    );
    setSaving(false);

    if (!res.ok) {
      setErrorMsg(res.error || "Could not save address.");
      return;
    }
    setShowForm(false);
    setEditingId(null);
    handleClose();
  };

  const handleUseMapPin = async () => {
    if (!mapSelection) return;
    setErrorMsg("");
    const result = await applyLocation({
      label: mapSelection.pin ? `PIN ${mapSelection.pin}` : "Pinned Location",
      address: mapSelection.address,
      pin: mapSelection.pin,
      lat: mapSelection.lat,
      lng: mapSelection.lng,
      source: "user-address",
    });
    if (!result.ok) {
      setErrorMsg(result.error || "Could not use this location.");
      return;
    }
    handleClose();
  };

  const initialMapCoords: [number, number] | null =
    activeLocation?.lat != null && activeLocation?.lng != null
      ? [activeLocation.lat, activeLocation.lng]
      : null;

  return (
    <AnimatePresence>
      {isPickerOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="location-picker-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="fixed inset-0 bg-[#2A1810]/55"
          />

          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.2 }}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-t-3xl border border-[#EFE3D7] bg-[#FFFBF7] shadow-2xl sm:rounded-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#EFE3D7] bg-white px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FDEEE2] text-[#C84E10]">
                  <MapPin className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <h2
                  id="location-picker-title"
                  className="font-serif text-xl font-bold text-[#2A1810]"
                >
                  Delivery Location
                </h2>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close delivery location"
                className="flex h-9 w-9 items-center justify-center rounded-full text-[#6B5A50] hover:bg-[#FDF7F0] hover:text-[#2A1810]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Clean Switcher Tabs */}
            <div className="flex border-b border-[#EFE3D7] bg-white px-5">
              {(
                [
                  { id: "addresses", label: `Saved Addresses (${savedAddresses.length})` },
                  { id: "map", label: "Pin on Map" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTab(t.id);
                    setErrorMsg("");
                  }}
                  className={`relative mr-5 py-3 text-xs font-bold transition sm:text-sm ${
                    tab === t.id
                      ? "text-[#C84E10] after:absolute after:inset-x-0 after:bottom-0 after:h-[2.5px] after:rounded-full after:bg-[#C84E10]"
                      : "text-[#6B5A50] hover:text-[#2A1810]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="max-h-[76vh] space-y-4 overflow-y-auto p-5">
              {errorMsg && (
                <p
                  role="alert"
                  className="rounded-xl border border-[#F6CFCF] bg-[#FEECEC] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
                >
                  {errorMsg}
                </p>
              )}

              {tab === "map" ? (
                <div className="space-y-3">
                  <AddressMapPicker
                    branchId={branches[0]?.id || "thagarapuvalasa"}
                    branches={branches}
                    initialCoords={initialMapCoords}
                    onSelectAddress={(addr, lat, lng) => {
                      const extractedPin = extractPin(addr);
                      setMapSelection({ address: addr, lat, lng, pin: extractedPin });
                    }}
                  />

                  {mapSelection && (
                    <div className="rounded-xl border border-[#EFE3D7] bg-white p-3.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7A685E]">
                        Selected Spot
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#2A1810]">
                        {mapSelection.address}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={resolving}
                          onClick={() => void handleUseMapPin()}
                          className="min-h-[40px] flex-1 rounded-xl bg-[#C84E10] px-4 text-xs font-bold text-white transition hover:bg-[#A93F0A] disabled:opacity-60"
                        >
                          Use This Location
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            openNewForm();
                            setTab("addresses");
                          }}
                          className="min-h-[40px] rounded-xl border border-[#E5D5C5] bg-white px-4 text-xs font-bold text-[#2A1810] transition hover:border-[#C84E10] hover:text-[#C84E10]"
                        >
                          Save as Address
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {!showForm && (
                    <button
                      type="button"
                      onClick={openNewForm}
                      className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#D96A2C] bg-[#FFF5EC] px-4 text-xs font-bold text-[#C84E10] transition hover:bg-[#FFECDA]"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Add New Address
                    </button>
                  )}

                  {showForm && (
                    <form
                      onSubmit={(e) => void handleSaveForm(e)}
                      className="space-y-3 rounded-2xl border border-[#EFE3D7] bg-white p-4"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-bold text-[#2A1810]">
                          {editingId ? "Update Address" : "New Delivery Address"}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setShowForm(false);
                            setEditingId(null);
                          }}
                          className="text-xs font-semibold text-[#6B5A50] hover:text-[#C84E10]"
                        >
                          Cancel
                        </button>
                      </div>

                      <div className="flex gap-1.5">
                        {(["Home", "Work", "Other"] as const).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setTag(t)}
                            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                              tag === t
                                ? "bg-[#C84E10] text-white"
                                : "bg-[#FDF7F0] text-[#4B3A32] hover:bg-[#F7E9DA]"
                            }`}
                          >
                            {t}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          required
                          value={doorNo}
                          onChange={(e) => setDoorNo(e.target.value)}
                          placeholder="Door / Flat No."
                          aria-label="Door or flat number"
                          className="h-10 w-full rounded-xl border border-[#E5D5C5] px-3 text-xs text-[#2A1810] focus:border-[#C84E10] focus:outline-none"
                        />
                        <input
                          type="text"
                          required
                          inputMode="numeric"
                          maxLength={6}
                          value={pin}
                          onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                          placeholder="6-digit PIN code"
                          aria-label="6-digit PIN code"
                          className="h-10 w-full rounded-xl border border-[#E5D5C5] px-3 text-xs text-[#2A1810] focus:border-[#C84E10] focus:outline-none"
                        />
                      </div>

                      <input
                        type="text"
                        required
                        value={street}
                        onChange={(e) => setStreet(e.target.value)}
                        placeholder="Street, area, or nearby landmark"
                        aria-label="Street, area, or nearby landmark"
                        className="h-10 w-full rounded-xl border border-[#E5D5C5] px-3 text-xs text-[#2A1810] focus:border-[#C84E10] focus:outline-none"
                      />

                      <input
                        type="text"
                        value={locality}
                        onChange={(e) => setLocality(e.target.value)}
                        placeholder="Area / Town (optional)"
                        aria-label="Area or town"
                        className="h-10 w-full rounded-xl border border-[#E5D5C5] px-3 text-xs text-[#2A1810] focus:border-[#C84E10] focus:outline-none"
                      />

                      <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#4B3A32]">
                        <input
                          type="checkbox"
                          checked={makeDefault}
                          onChange={(e) => setMakeDefault(e.target.checked)}
                          className="h-4 w-4 rounded border-[#D6C5B5] accent-[#C84E10]"
                        />
                        Set as default delivery address
                      </label>

                      <button
                        type="submit"
                        disabled={saving}
                        className="h-10 w-full rounded-xl bg-[#C84E10] text-xs font-bold text-white transition hover:bg-[#A93F0A] disabled:opacity-60"
                      >
                        {saving ? "Saving…" : editingId ? "Update Address" : "Save & Use Address"}
                      </button>
                    </form>
                  )}

                  {savedAddresses.length === 0 && !showForm ? (
                    <div className="rounded-xl border border-[#EFE3D7] bg-white p-5 text-center text-xs text-[#6B5A50]">
                      No saved addresses yet. Add one above or switch to{" "}
                      <button
                        type="button"
                        onClick={() => setTab("map")}
                        className="font-bold text-[#C84E10] hover:underline"
                      >
                        Pin on Map
                      </button>
                      .
                    </div>
                  ) : (
                    <ul className="space-y-2.5">
                      {savedAddresses.map((addr) => {
                        const isSelected = activeLocation?.id === addr.id;
                        return (
                          <li
                            key={addr.id}
                            className={`rounded-2xl border p-3.5 transition ${
                              isSelected
                                ? "border-[#C84E10] bg-[#FFF8F1]"
                                : "border-[#EFE3D7] bg-white"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  await applyLocation({
                                    id: addr.id,
                                    label: addr.tag,
                                    address: addr.address,
                                    pin: addr.pin,
                                    lat: addr.lat,
                                    lng: addr.lng,
                                    source: "saved-address",
                                    isDefault: addr.isDefault,
                                  });
                                  handleClose();
                                }}
                                className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                              >
                                <span
                                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                                    isSelected
                                      ? "bg-[#C84E10] text-white"
                                      : "bg-[#FDF2E7] text-[#C84E10]"
                                  }`}
                                >
                                  <AddressTagIcon tag={addr.tag} />
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-xs font-bold text-[#2A1810]">
                                      {addr.tag}
                                      {addr.pin ? ` · ${addr.pin}` : ""}
                                    </span>
                                    {addr.isDefault && (
                                      <span className="inline-flex items-center gap-0.5 rounded-full bg-[#E6F4EA] px-2 py-0.5 text-[10px] font-bold text-[#14532D]">
                                        <Star className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                                        Default
                                      </span>
                                    )}
                                    {isSelected && (
                                      <span className="inline-flex items-center gap-0.5 rounded-full bg-[#FDEEE2] px-2 py-0.5 text-[10px] font-bold text-[#C84E10]">
                                        <Check className="h-2.5 w-2.5" aria-hidden="true" />
                                        Selected
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#5A4A40]">
                                    {addr.address}
                                  </p>
                                </div>
                              </button>

                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditForm(addr)}
                                  aria-label={`Edit ${addr.tag} address`}
                                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#6B5A50] hover:bg-[#FDF7F0] hover:text-[#C84E10]"
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void removeSavedAddress(addr.id)}
                                  aria-label={`Remove ${addr.tag} address`}
                                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#8A786D] hover:bg-[#FEECEC] hover:text-[#991B1B]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            </div>

                            {!addr.isDefault && (
                              <div className="mt-2 border-t border-[#F3E9DE] pt-2">
                                <button
                                  type="button"
                                  onClick={() => void setDefaultAddress(addr.id)}
                                  className="text-[11px] font-semibold text-[#C84E10] hover:underline"
                                >
                                  Set as default
                                </button>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
