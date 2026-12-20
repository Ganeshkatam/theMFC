"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle2,
  LocateFixed,
  MapPin,
  Plus,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { useLocation } from "./LocationContext";

export function LocationPickerModal() {
  const {
    activeLocation,
    savedAddresses,
    serviceability,
    serviceabilityMessage,
    resolving,
    isPickerOpen,
    closePicker,
    applyLocation,
    addSavedAddress,
    removeSavedAddress,
  } = useLocation();

  const [pinInput, setPinInput] = useState("");
  const [localityInput, setLocalityInput] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [tag, setTag] = useState<"Home" | "Work" | "Other">("Home");
  const [newDoorNo, setNewDoorNo] = useState("");
  const [newStreet, setNewStreet] = useState("");
  const [newLocality, setNewLocality] = useState("");
  const [newPin, setNewPin] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (!isPickerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closePicker();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isPickerOpen, closePicker]);

  const handleUseCurrentLocation = () => {
    setErrorMsg("");
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setErrorMsg("Geolocation is not supported in this browser. Enter your PIN code instead.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        let label = "Current Location";
        let address = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
        let pin = "";
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`,
            { headers: { Accept: "application/json" } }
          );
          if (res.ok) {
            const data = (await res.json()) as {
              display_name?: string;
              address?: {
                suburb?: string;
                neighbourhood?: string;
                town?: string;
                city?: string;
                village?: string;
                postcode?: string;
              };
            };
            if (data.display_name) address = data.display_name;
            if (data.address?.postcode && /^\d{6}$/.test(data.address.postcode)) {
              pin = data.address.postcode;
            }
            label =
              data.address?.suburb ||
              data.address?.neighbourhood ||
              data.address?.town ||
              data.address?.village ||
              data.address?.city ||
              "Current Location";
          }
        } catch {
          // Keep coordinates fallback
        }
        const result = await applyLocation({
          label,
          address,
          pin,
          lat: latitude,
          lng: longitude,
          source: "geolocation",
        });
        setLocating(false);
        if (!result.ok) {
          setErrorMsg(result.error || "Unable to verify current location.");
        }
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setErrorMsg(
            "Location permission denied. You can continue browsing or enter your PIN code below."
          );
        } else {
          setErrorMsg("Could not detect location. Please enter your PIN code or address.");
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    const pin = pinInput.trim();
    const locality = localityInput.trim();
    if (!pin && !locality) {
      setErrorMsg("Enter a 6-digit PIN code or locality.");
      return;
    }
    if (pin && !/^\d{6}$/.test(pin)) {
      setErrorMsg("PIN code must be exactly 6 digits.");
      return;
    }
    const result = await applyLocation({
      label: locality || `PIN ${pin}`,
      address: locality ? `${locality}${pin ? `, ${pin}` : ""}` : pin,
      pin,
      lat: null,
      lng: null,
      source: "pin-locality",
    });
    if (!result.ok) {
      setErrorMsg(result.error || "Invalid PIN code or locality.");
      return;
    }
    setPinInput("");
    setLocalityInput("");
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    const door = newDoorNo.trim();
    const street = newStreet.trim();
    const locality = newLocality.trim();
    const pin = newPin.trim();
    if (!door) {
      setErrorMsg("Enter your door or flat number.");
      return;
    }
    if (street.length < 3) {
      setErrorMsg("Enter your street, area, or nearby landmark.");
      return;
    }
    if (!/^\d{6}$/.test(pin)) {
      setErrorMsg("Enter a valid 6-digit PIN code.");
      return;
    }
    const addr = [door, street, locality, pin].filter(Boolean).join(", ");
    const created = addSavedAddress({
      tag,
      label: `${tag} · ${pin}`,
      address: addr,
      pin,
      lat: null,
      lng: null,
    });
    const result = await applyLocation({
      label: created.tag,
      address: created.address,
      pin: created.pin,
      lat: null,
      lng: null,
      source: "saved-address",
    });
    if (!result.ok) {
      setErrorMsg(result.error || "Could not validate saved address.");
      return;
    }
    setNewDoorNo("");
    setNewStreet("");
    setNewLocality("");
    setNewPin("");
    setShowAddForm(false);
  };

  return (
    <AnimatePresence>
      {isPickerOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="location-picker-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closePicker}
            className="fixed inset-0 bg-[#2A1810]/55"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.2 }}
            className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-[#EFE3D7] bg-[#FFFBF7] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#EFE3D7] bg-white px-5 py-4">
              <div className="flex items-center gap-2">
                <MapPin className="h-5 w-5 text-[#C84E10]" aria-hidden="true" />
                <h2
                  id="location-picker-title"
                  className="font-serif text-xl font-bold text-[#2A1810]"
                >
                  Your Location
                </h2>
              </div>
              <button
                type="button"
                onClick={closePicker}
                aria-label="Close location picker"
                className="rounded-full p-1.5 text-[#6B5A50] hover:bg-[#FDF7F0] hover:text-[#2A1810]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[75vh] space-y-4 overflow-y-auto p-5">
              {/* Use Current Location */}
              <button
                type="button"
                onClick={handleUseCurrentLocation}
                disabled={locating || resolving}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-[#C84E10]/45 bg-[#FDEEE2] px-4 text-sm font-bold text-[#C84E10] transition hover:border-[#C84E10] disabled:opacity-60"
              >
                <LocateFixed className="h-4 w-4" aria-hidden="true" />
                {locating ? "Detecting current location…" : "Use Current Location"}
              </button>

              {errorMsg && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  {errorMsg}
                </p>
              )}

              {/* Current Serviceability Status */}
              {activeLocation && serviceability && (
                <div className="rounded-xl border border-[#EFE3D7] bg-white p-3.5 text-xs">
                  <p className="font-bold text-[#2A1810]">
                    {activeLocation.label}
                    {activeLocation.pin ? ` · ${activeLocation.pin}` : ""}
                  </p>
                  {activeLocation.address && (
                    <p className="mt-0.5 line-clamp-2 text-[#6B5A50]">
                      {activeLocation.address}
                    </p>
                  )}
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {(
                      [
                        ["Delivery", serviceability.delivery],
                        [
                          serviceability.codMaxRadiusKm
                            ? `COD (≤${serviceability.codMaxRadiusKm} km)`
                            : "COD",
                          Boolean(serviceability.cod),
                        ],
                        ["Pickup", serviceability.pickup],
                        ["Dine-in", serviceability.dineIn],
                        ["Catering", serviceability.catering],
                      ] as const
                    ).map(([name, ok]) => (
                      <span
                        key={name}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          ok
                            ? "bg-emerald-50 text-emerald-800"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {ok ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <XCircle className="h-3 w-3" />
                        )}
                        {name}
                      </span>
                    ))}
                  </div>
                  {serviceabilityMessage && (
                    <p className="mt-2 text-[11px] text-[#6B5A50]">
                      {serviceabilityMessage}
                    </p>
                  )}
                </div>
              )}

              {/* PIN Code / Locality Input */}
              <form onSubmit={handlePinSubmit} className="space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#7A685E]">
                  Enter PIN Code or Locality
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={pinInput}
                    onChange={(e) =>
                      setPinInput(e.target.value.replace(/\D/g, ""))
                    }
                    placeholder="PIN code"
                    aria-label="6-digit PIN code"
                    className="h-10 rounded-xl border border-[#E5D5C5] bg-white px-3 text-sm text-[#2A1810] focus:border-[#C84E10] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={localityInput}
                    onChange={(e) => setLocalityInput(e.target.value)}
                    placeholder="Locality / area"
                    aria-label="Locality or area"
                    className="col-span-2 h-10 rounded-xl border border-[#E5D5C5] bg-white px-3 text-sm text-[#2A1810] focus:border-[#C84E10] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={resolving}
                  className="h-10 w-full rounded-xl bg-[#C84E10] text-sm font-bold text-white transition hover:bg-[#A93F0A] disabled:opacity-60"
                >
                  {resolving ? "Checking availability…" : "Check Location"}
                </button>
              </form>

              {/* Saved Addresses */}
              <div className="border-t border-[#EFE3D7] pt-3">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#7A685E]">
                    Saved Addresses
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowAddForm((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#C84E10] hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Address
                  </button>
                </div>

                {showAddForm && (
                  <form
                    onSubmit={handleSaveAddress}
                    className="mb-3 space-y-2.5 rounded-xl border border-[#EFE3D7] bg-white p-3"
                  >
                    <div className="flex gap-1.5">
                      {(["Home", "Work", "Other"] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setTag(t)}
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            tag === t
                              ? "bg-[#C84E10] text-white"
                              : "bg-[#FDF7F0] text-[#4B3A32]"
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
                        value={newDoorNo}
                        onChange={(e) => setNewDoorNo(e.target.value)}
                        placeholder="Door / Flat No."
                        aria-label="Door or flat number"
                        className="h-10 w-full rounded-lg border border-[#E5D5C5] px-3 text-xs text-[#2A1810] focus:border-[#C84E10] focus:outline-none"
                      />
                      <input
                        type="text"
                        required
                        inputMode="numeric"
                        maxLength={6}
                        value={newPin}
                        onChange={(e) =>
                          setNewPin(e.target.value.replace(/\D/g, ""))
                        }
                        placeholder="6-digit PIN code"
                        aria-label="6-digit PIN code"
                        className="h-10 w-full rounded-lg border border-[#E5D5C5] px-3 text-xs text-[#2A1810] focus:border-[#C84E10] focus:outline-none"
                      />
                    </div>
                    <input
                      type="text"
                      required
                      value={newStreet}
                      onChange={(e) => setNewStreet(e.target.value)}
                      placeholder="Street, area, or nearby landmark"
                      aria-label="Street, area, or nearby landmark"
                      className="h-10 w-full rounded-lg border border-[#E5D5C5] px-3 text-xs text-[#2A1810] focus:border-[#C84E10] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={newLocality}
                      onChange={(e) => setNewLocality(e.target.value)}
                      placeholder="Village / Town / City (optional)"
                      aria-label="Village, town, or city"
                      className="h-10 w-full rounded-lg border border-[#E5D5C5] px-3 text-xs text-[#2A1810] focus:border-[#C84E10] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={resolving}
                      className="h-9 w-full rounded-lg bg-[#2A1810] text-xs font-bold text-white hover:bg-[#C84E10]"
                    >
                      Save &amp; Use Address
                    </button>
                  </form>
                )}

                {savedAddresses.length === 0 ? (
                  <p className="text-xs text-[#7A685E]">
                    No saved addresses yet.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {savedAddresses.map((addr) => (
                      <li
                        key={addr.id}
                        className="flex items-start justify-between gap-2 rounded-xl border border-[#EFE3D7] bg-white p-3"
                      >
                        <button
                          type="button"
                          onClick={async () => {
                            await applyLocation({
                              label: addr.tag,
                              address: addr.address,
                              pin: addr.pin,
                              lat: addr.lat,
                              lng: addr.lng,
                              source: "saved-address",
                            });
                            closePicker();
                          }}
                          className="min-w-0 flex-1 text-left"
                        >
                          <p className="text-xs font-bold text-[#2A1810]">
                            {addr.tag} · {addr.pin}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-[#6B5A50]">
                            {addr.address}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => removeSavedAddress(addr.id)}
                          aria-label={`Remove saved address ${addr.tag}`}
                          className="p-1 text-[#9B8A80] hover:text-[#C84E10]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
