"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle } from "lucide-react";
import { CustomDropdown } from "@/components/ui/CustomDropdown";
import { ProfileDialog } from "./ProfileDialog";
import type { AddressInput, AddressTag, SavedAddress } from "./types";

interface AddressFormProps {
  open: boolean;
  onClose: () => void;
  editingAddress: SavedAddress | null;
  defaultIsFirst?: boolean;
  onSave: (
    input: AddressInput,
    editingId: string | null
  ) => Promise<{ ok: boolean; error?: string }>;
}

const TAG_OPTIONS: { value: AddressTag; label: string }[] = [
  { value: "Home", label: "Home" },
  { value: "Work", label: "Work" },
  { value: "Other", label: "Other" },
];

export function AddressForm({
  open,
  onClose,
  editingAddress,
  defaultIsFirst = false,
  onSave,
}: AddressFormProps) {
  const [tag, setTag] = useState<AddressTag>("Home");
  const [recipientName, setRecipientName] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [doorNo, setDoorNo] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [street, setStreet] = useState("");
  const [locality, setLocality] = useState("");
  const [city, setCity] = useState("");
  const [stateVal, setStateVal] = useState("Andhra Pradesh");
  const [pin, setPin] = useState("");
  const [deliveryInstructions, setDeliveryInstructions] = useState("");
  const [isDefault, setIsDefault] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    if (editingAddress) {
      setTag(editingAddress.tag);
      setRecipientName(editingAddress.recipientName || "");
      setContactNumber(editingAddress.contactNumber || "");
      setDoorNo(editingAddress.doorNo || "");
      setAddressLine2(editingAddress.addressLine2 || "");
      setStreet(editingAddress.street || "");
      setLocality(editingAddress.locality || "");
      setCity(editingAddress.city || "");
      setStateVal(editingAddress.state || "");
      setPin(editingAddress.pin || "");
      setDeliveryInstructions(editingAddress.deliveryInstructions || "");
      setIsDefault(Boolean(editingAddress.isDefault));
    } else {
      setTag("Home");
      setRecipientName("");
      setContactNumber("");
      setDoorNo("");
      setAddressLine2("");
      setStreet("");
      setLocality("");
      setCity("");
      setStateVal("Andhra Pradesh");
      setPin("");
      setDeliveryInstructions("");
      setIsDefault(defaultIsFirst);
    }
    setError("");
  }, [open, editingAddress, defaultIsFirst]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const cleanDoor = doorNo.trim();
    const cleanStreet = street.trim();
    const cleanPin = pin.trim();
    const cleanPhone = contactNumber.trim();

    if (!cleanDoor) {
      setError("Address line 1 / door number is required.");
      return;
    }
    if (cleanStreet.length < 3) {
      setError("Landmark / street must be at least 3 characters.");
      return;
    }
    if (!/^\d{6}$/.test(cleanPin)) {
      setError("Enter a valid 6-digit postal / PIN code.");
      return;
    }
    if (cleanPhone && !/^(?:\+?91)?[6-9]\d{9}$/.test(cleanPhone.replace(/[\s\-()]/g, ""))) {
      setError("Enter a valid 10-digit Indian contact number (or leave blank).");
      return;
    }

    setBusy(true);
    try {
      const res = await onSave(
        {
          tag,
          recipientName: recipientName.trim() || null,
          contactNumber: cleanPhone || null,
          doorNo: cleanDoor,
          addressLine2: addressLine2.trim() || null,
          street: cleanStreet,
          locality: locality.trim() || null,
          city: city.trim() || null,
          state: stateVal.trim() || null,
          pin: cleanPin,
          deliveryInstructions: deliveryInstructions.trim() || null,
          isDefault,
        },
        editingAddress?.id ?? null
      );
      if (!res.ok) {
        setError(res.error || "Could not save address.");
        return;
      }
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ProfileDialog
      open={open}
      onClose={onClose}
      title={editingAddress ? "Edit Address" : "Add New Address"}
      subtitle="Saved delivery addresses are verified server-side for faster checkout."
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="addr-tag"
              className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#4E433A]"
            >
              Address Label
            </label>
            <CustomDropdown
              id="addr-tag"
              ariaLabel="Address label"
              value={tag}
              onChange={(val) => setTag(val as AddressTag)}
              options={TAG_OPTIONS}
              buttonClassName="min-h-[44px] border-[#DECBB8]"
            />
          </div>

          <div>
            <label
              htmlFor="addr-recipient"
              className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#4E433A]"
            >
              Recipient Name
            </label>
            <input
              id="addr-recipient"
              type="text"
              maxLength={80}
              placeholder="Who should receive the order?"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#DECBB8] bg-white px-3 text-sm outline-none focus:border-saffron"
            />
          </div>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="addr-contact"
              className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#4E433A]"
            >
              Contact Number
            </label>
            <input
              id="addr-contact"
              type="tel"
              inputMode="tel"
              placeholder="+91 98765 43210"
              value={contactNumber}
              onChange={(e) => setContactNumber(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#DECBB8] bg-white px-3 text-sm outline-none focus:border-saffron"
            />
          </div>

          <div>
            <label
              htmlFor="addr-door"
              className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#4E433A]"
            >
              Address Line 1 / Door No. <span className="text-[#C2410C]">*</span>
            </label>
            <input
              id="addr-door"
              type="text"
              required
              autoFocus
              maxLength={120}
              placeholder="Flat / House / Door No."
              value={doorNo}
              onChange={(e) => setDoorNo(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#DECBB8] bg-white px-3 text-sm outline-none focus:border-saffron"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="addr-line2"
            className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#4E433A]"
          >
            Address Line 2 (Optional)
          </label>
          <input
            id="addr-line2"
            type="text"
            maxLength={160}
            placeholder="Building, floor, apartment complex"
            value={addressLine2}
            onChange={(e) => setAddressLine2(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-[#DECBB8] bg-white px-3 text-sm outline-none focus:border-saffron"
          />
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="addr-street"
              className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#4E433A]"
            >
              Street / Landmark <span className="text-[#C2410C]">*</span>
            </label>
            <input
              id="addr-street"
              type="text"
              required
              minLength={3}
              maxLength={200}
              placeholder="Main road, near landmark"
              value={street}
              onChange={(e) => setStreet(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#DECBB8] bg-white px-3 text-sm outline-none focus:border-saffron"
            />
          </div>

          <div>
            <label
              htmlFor="addr-locality"
              className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#4E433A]"
            >
              Locality / Area
            </label>
            <input
              id="addr-locality"
              type="text"
              maxLength={120}
              placeholder="e.g. Thagarapuvalasa"
              value={locality}
              onChange={(e) => setLocality(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#DECBB8] bg-white px-3 text-sm outline-none focus:border-saffron"
            />
          </div>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-3">
          <div>
            <label
              htmlFor="addr-city"
              className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#4E433A]"
            >
              City
            </label>
            <input
              id="addr-city"
              type="text"
              maxLength={80}
              placeholder="Visakhapatnam"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#DECBB8] bg-white px-3 text-sm outline-none focus:border-saffron"
            />
          </div>

          <div>
            <label
              htmlFor="addr-state"
              className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#4E433A]"
            >
              State
            </label>
            <input
              id="addr-state"
              type="text"
              maxLength={80}
              placeholder="Andhra Pradesh"
              value={stateVal}
              onChange={(e) => setStateVal(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#DECBB8] bg-white px-3 text-sm outline-none focus:border-saffron"
            />
          </div>

          <div>
            <label
              htmlFor="addr-pin"
              className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#4E433A]"
            >
              PIN Code <span className="text-[#C2410C]">*</span>
            </label>
            <input
              id="addr-pin"
              type="text"
              inputMode="numeric"
              required
              pattern="\d{6}"
              maxLength={6}
              placeholder="531162"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className="min-h-[44px] w-full rounded-xl border border-[#DECBB8] bg-white px-3 text-sm tabular-nums outline-none focus:border-saffron"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="addr-instructions"
            className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#4E433A]"
          >
            Delivery Instructions (Optional)
          </label>
          <textarea
            id="addr-instructions"
            rows={2}
            maxLength={300}
            placeholder="Gate code, call on arrival, leave at reception, etc."
            value={deliveryInstructions}
            onChange={(e) => setDeliveryInstructions(e.target.value)}
            className="w-full rounded-xl border border-[#DECBB8] bg-white px-3 py-2.5 text-sm outline-none focus:border-saffron"
          />
        </div>

        <label className="flex cursor-pointer items-center gap-2.5 rounded-xl bg-[#FAF2E7] px-3.5 py-2.5 text-xs font-semibold text-[#241309]">
          <input
            type="checkbox"
            checked={isDefault}
            onChange={(e) => setIsDefault(e.target.checked)}
            className="h-4 w-4 accent-[#EA580C]"
          />
          Set as my default delivery address
        </label>

        {error && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-[#F3C8CD] bg-[#FCECED] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </p>
        )}

        <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-full border border-[#DECBB8] bg-white px-5 text-sm font-semibold text-[#4E433A] hover:bg-[#FCF6EA]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] rounded-full bg-[linear-gradient(90deg,#EA580C_0%,#C2410C_100%)] px-6 text-sm font-bold text-white shadow-[0_6px_16px_rgba(194,65,12,0.22)] hover:opacity-95 disabled:opacity-60"
          >
            {busy
              ? "Saving…"
              : editingAddress
                ? "Update Address"
                : "Save Address"}
          </button>
        </div>
      </form>
    </ProfileDialog>
  );
}
