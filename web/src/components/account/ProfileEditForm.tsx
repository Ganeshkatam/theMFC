"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle } from "lucide-react";
import type {
  CustomerProfile,
  CustomerProfilePatch,
} from "@/components/CustomerAuthContext";
import { CustomDropdown } from "@/components/ui/CustomDropdown";
import { ProfileDialog } from "./ProfileDialog";
import type { GenderValue } from "./types";

interface ProfileEditFormProps {
  open: boolean;
  onClose: () => void;
  customer: CustomerProfile;
  onSave: (
    patch: CustomerProfilePatch
  ) => Promise<{ ok: boolean; error?: string }>;
}

const GENDER_OPTIONS: { value: "" | GenderValue; label: string }[] = [
  { value: "", label: "Prefer not to say / leave blank" },
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "other", label: "Other" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
];

export function ProfileEditForm({
  open,
  onClose,
  customer,
  onSave,
}: ProfileEditFormProps) {
  const [name, setName] = useState(customer.name);
  const [phone, setPhone] = useState(customer.phone || "");
  const [dateOfBirth, setDateOfBirth] = useState(customer.dateOfBirth || "");
  const [gender, setGender] = useState<"" | GenderValue>(customer.gender || "");
  const [city, setCity] = useState(customer.city || "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(customer.name || "");
    setPhone(customer.phone || "");
    setDateOfBirth(customer.dateOfBirth || "");
    setGender(customer.gender || "");
    setCity(customer.city || "");
    setError("");
  }, [open, customer]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const cleanName = name.trim();
    if (cleanName.length < 2 || cleanName.length > 80) {
      setError("Full name must be between 2 and 80 characters.");
      return;
    }

    const cleanPhone = phone.trim();
    if (cleanPhone) {
      const stripped = cleanPhone.replace(/[\s\-()]/g, "");
      if (!/^(?:\+?91)?[6-9]\d{9}$/.test(stripped)) {
        setError("Enter a valid 10-digit Indian mobile number (or leave blank).");
        return;
      }
    }

    const cleanCity = city.trim();
    if (cleanCity && (cleanCity.length < 2 || cleanCity.length > 80)) {
      setError("City must be between 2 and 80 characters.");
      return;
    }

    setBusy(true);
    try {
      const res = await onSave({
        name: cleanName,
        phone: cleanPhone || null,
        dateOfBirth: dateOfBirth.trim() || null,
        gender: gender || null,
        city: cleanCity || null,
      });
      if (!res.ok) {
        setError(res.error || "Could not update profile.");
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
      title="Edit Profile"
      subtitle="Update your name and optional contact details. Email changes require separate verification."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="edit-profile-name"
            className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#4E433A]"
          >
            Full Name <span className="text-[#C2410C]">*</span>
          </label>
          <input
            id="edit-profile-name"
            type="text"
            required
            autoFocus
            minLength={2}
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="min-h-[46px] w-full rounded-xl border border-[#DECBB8] bg-white px-3.5 text-sm font-medium text-[#241309] outline-none focus:border-saffron focus:ring-2 focus:ring-saffron/15"
          />
        </div>

        <div>
          <label
            htmlFor="edit-profile-email"
            className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#4E433A]"
          >
            Email Address
          </label>
          <input
            id="edit-profile-email"
            type="email"
            disabled
            value={customer.email}
            className="min-h-[46px] w-full rounded-xl border border-[#E9DAC9] bg-[#F5EFE6] px-3.5 text-sm text-[#574E45]"
          />
          <p className="mt-1 text-[11px] text-[#6B5B4E]">
            Your email is tied to sign-in verification and cannot be edited directly here.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="edit-profile-phone"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#4E433A]"
            >
              Mobile Number
            </label>
            <input
              id="edit-profile-phone"
              type="tel"
              inputMode="tel"
              placeholder="+91 98765 43210"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[#DECBB8] bg-white px-3.5 text-sm font-medium text-[#241309] outline-none focus:border-saffron focus:ring-2 focus:ring-saffron/15"
            />
          </div>

          <div>
            <label
              htmlFor="edit-profile-dob"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#4E433A]"
            >
              Date of Birth
            </label>
            <input
              id="edit-profile-dob"
              type="date"
              max={new Date().toISOString().slice(0, 10)}
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[#DECBB8] bg-white px-3.5 text-sm font-medium text-[#241309] outline-none focus:border-saffron focus:ring-2 focus:ring-saffron/15"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="edit-profile-gender"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#4E433A]"
            >
              Gender
            </label>
            <CustomDropdown
              id="edit-profile-gender"
              ariaLabel="Gender"
              value={gender}
              onChange={(val) => setGender(val as "" | GenderValue)}
              options={GENDER_OPTIONS}
              placeholder="Select gender"
              buttonClassName="min-h-[46px] border-[#DECBB8]"
            />
          </div>

          <div>
            <label
              htmlFor="edit-profile-city"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#4E433A]"
            >
              City
            </label>
            <input
              id="edit-profile-city"
              type="text"
              maxLength={80}
              placeholder="e.g. Visakhapatnam"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[#DECBB8] bg-white px-3.5 text-sm font-medium text-[#241309] outline-none focus:border-saffron focus:ring-2 focus:ring-saffron/15"
            />
          </div>
        </div>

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
            className="min-h-[44px] rounded-full border border-[#DECBB8] bg-white px-5 text-sm font-semibold text-[#4E433A] transition hover:bg-[#FCF6EA]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] rounded-full bg-[linear-gradient(90deg,#EA580C_0%,#C2410C_100%)] px-6 text-sm font-bold text-white shadow-[0_6px_16px_rgba(194,65,12,0.22)] transition hover:opacity-95 disabled:opacity-60"
          >
            {busy ? "Saving…" : "Save Changes"}
          </button>
        </div>
      </form>
    </ProfileDialog>
  );
}
