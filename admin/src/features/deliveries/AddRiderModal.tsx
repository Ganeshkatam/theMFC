"use client";

import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { apiFetch, GENDER_OPTIONS, type Branch, type GenderValue } from "@/lib/api";
import { getBranchLabel } from "@/lib/branchScope";
import type { RiderRecord } from "./deliveryTypes";

interface AddRiderModalProps {
  open: boolean;
  onClose: () => void;
  branches: Branch[];
  targetBranchIds: string[];
  singleBranchId: string;
  onCreated: (rider: RiderRecord) => void;
  onNotify: (msg: string) => void;
}

export function AddRiderModal({
  open,
  onClose,
  branches,
  targetBranchIds,
  singleBranchId,
  onCreated,
  onNotify,
}: AddRiderModalProps) {
  const [riderBranchId, setRiderBranchId] = useState(singleBranchId);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [gender, setGender] = useState<"" | GenderValue>("");
  const [password, setPassword] = useState("");
  const [unlockAutofill, setUnlockAutofill] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (!open) return;
    setRiderBranchId(singleBranchId || "");
    setName("");
    setEmail("");
    setPhone("");
    setGender("");
    setPassword("");
    setFormError("");
    setUnlockAutofill(false);
  }, [open, singleBranchId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
    const destinationBranchId = singleBranchId || riderBranchId;
    if (!destinationBranchId) {
      setFormError("Select a branch for this rider.");
      return;
    }
    setCreating(true);
    setFormError("");
    try {
      const res = await apiFetch<{ rider: RiderRecord; branchId: string }>(
        `/admin/v1/branches/${encodeURIComponent(destinationBranchId)}/riders`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            email,
            phone,
            password,
            ...(gender ? { gender } : {}),
          }),
        }
      );
      onClose();
      onNotify("Rider account created.");
      onCreated({
        ...res.rider,
        branchId: res.branchId || destinationBranchId,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not create rider.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-rider-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-xs"
        onClick={onClose}
      />
      <form
        onSubmit={handleSubmit}
        autoComplete="off"
        className="relative z-10 w-full max-w-md rounded-2xl border border-border bg-white p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div>
            <h2 id="add-rider-title" className="text-lg font-bold text-ink">
              Add Rider
            </h2>
            <p className="text-xs text-muted">
              {singleBranchId
                ? `Branch: ${getBranchLabel(branches, singleBranchId)}`
                : "Choose which branch this rider belongs to"}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="rounded-full p-1.5 text-muted hover:bg-subtle hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {formError && (
          <div className="mt-4 rounded-xl border border-[#F3C8CD] bg-[#FCECED] px-3 py-2 text-xs font-medium text-[#991B1B]">
            {formError}
          </div>
        )}

        <div className="mt-4 space-y-3 text-xs">
          {!singleBranchId && (
            <label className="block">
              <span className="font-semibold text-ink">Branch *</span>
              <select
                required
                value={riderBranchId}
                onChange={(e) => setRiderBranchId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
              >
                <option value="">Select branch…</option>
                {targetBranchIds.map((bId) => (
                  <option key={bId} value={bId}>
                    {getBranchLabel(branches, bId)}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="block">
            <span className="font-semibold text-ink">Full name *</span>
            <input
              required
              name="new_rider_full_name"
              autoComplete="off"
              placeholder="Enter rider's full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
            />
          </label>

          <label className="block">
            <span className="font-semibold text-ink">Email *</span>
            <input
              required
              name="new_rider_email"
              type="email"
              autoComplete="off"
              spellCheck={false}
              data-lpignore="true"
              data-1p-ignore="true"
              readOnly={!unlockAutofill}
              onFocus={() => setUnlockAutofill(true)}
              onPointerDown={() => setUnlockAutofill(true)}
              placeholder="rider@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
            />
          </label>

          <label className="block">
            <span className="font-semibold text-ink">Mobile number *</span>
            <input
              required
              name="new_rider_phone"
              autoComplete="off"
              placeholder="10-digit phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
            />
          </label>

          <label className="block">
            <span className="font-semibold text-ink">Gender (optional)</span>
            <select
              name="new_rider_gender"
              value={gender}
              onChange={(e) => setGender(e.target.value as "" | GenderValue)}
              className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
            >
              {GENDER_OPTIONS.map((opt) => (
                <option key={opt.value || "none"} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="font-semibold text-ink">Temporary password *</span>
            <input
              required
              name="new_rider_temp_password"
              type="password"
              autoComplete="new-password"
              data-lpignore="true"
              data-1p-ignore="true"
              readOnly={!unlockAutofill}
              onFocus={() => setUnlockAutofill(true)}
              onPointerDown={() => setUnlockAutofill(true)}
              minLength={8}
              placeholder="Minimum 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
            />
          </label>
        </div>

        <div className="mt-5 flex justify-end gap-2 border-t border-border pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-border bg-white px-5 py-2 text-xs font-semibold text-ink hover:bg-subtle"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={creating}
            className="rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
          >
            {creating ? "Creating…" : "Add Rider"}
          </button>
        </div>
      </form>
    </div>
  );
}
