"use client";

import React, { useEffect, useState } from "react";
import { KeyRound, X } from "lucide-react";
import { apiFetch, GENDER_OPTIONS, type Branch, type GenderValue } from "@/lib/api";
import { getBranchLabel } from "@/lib/branchScope";
import type { RiderRecord } from "./deliveryTypes";

interface EditRiderModalProps {
  rider: RiderRecord | null;
  branches: Branch[];
  onClose: () => void;
  onUpdated: (rider: RiderRecord) => void;
  onNotify: (msg: string) => void;
}

export function EditRiderModal({
  rider,
  branches,
  onClose,
  onUpdated,
  onNotify,
}: EditRiderModalProps) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [gender, setGender] = useState<"" | GenderValue>("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [showResetPw, setShowResetPw] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState("");

  useEffect(() => {
    if (!rider) return;
    setName(rider.name || "");
    setPhone(rider.phone || "");
    setGender((rider.gender as GenderValue) || "");
    setFormError("");
    setShowResetPw(false);
    setNewPassword("");
    setConfirmPassword("");
    setResetError("");
  }, [rider]);

  useEffect(() => {
    if (!rider) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [rider, onClose]);

  if (!rider) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const cleanName = name.trim();
    const cleanPhone = phone.replace(/\s+/g, "");
    if (cleanName.length < 2 || cleanName.length > 80) {
      setFormError("Name must be between 2 and 80 characters.");
      return;
    }
    if (cleanPhone.length < 7 || cleanPhone.length > 20) {
      setFormError("Enter a valid mobile number.");
      return;
    }
    setSaving(true);
    setFormError("");
    try {
      const res = await apiFetch<{ rider: RiderRecord }>(
        `/admin/v1/branches/${encodeURIComponent(rider.branchId)}/riders/${encodeURIComponent(rider.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: cleanName,
            phone: cleanPhone,
            gender: gender || null,
          }),
        }
      );
      onUpdated({ ...rider, ...res.rider, branchId: rider.branchId });
      onNotify(`Updated ${cleanName}.`);
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not update rider.");
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async () => {
    if (resetting) return;
    if (newPassword.length < 8 || newPassword.length > 128) {
      setResetError("Temporary password must be 8 to 128 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetError("Passwords do not match.");
      return;
    }
    setResetting(true);
    setResetError("");
    try {
      await apiFetch(
        `/admin/v1/branches/${encodeURIComponent(rider.branchId)}/riders/${encodeURIComponent(rider.id)}/reset-password`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ newPassword }),
        }
      );
      setNewPassword("");
      setConfirmPassword("");
      setShowResetPw(false);
      onNotify(`Password reset for ${rider.name}. Active sessions were signed out.`);
    } catch (err) {
      setResetError(err instanceof Error ? err.message : "Could not reset password.");
    } finally {
      setResetting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-rider-title"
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
            <h2 id="edit-rider-title" className="text-lg font-bold text-ink">
              Edit Rider
            </h2>
            <p className="font-mono text-[11px] text-muted">
              {rider.riderCode || rider.id} · {getBranchLabel(branches, rider.branchId)}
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
          <div className="rounded-xl border border-border/80 bg-page/60 px-3.5 py-2.5 text-[11.5px] text-muted">
            Email: <span className="font-semibold text-ink">{rider.email}</span>
          </div>

          <label className="block">
            <span className="font-semibold text-ink">Full name *</span>
            <input
              required
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
            />
          </label>

          <label className="block">
            <span className="font-semibold text-ink">Mobile number *</span>
            <input
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
            />
          </label>

          <label className="block">
            <span className="font-semibold text-ink">Gender</span>
            <select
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
            disabled={saving}
            className="rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save Changes"}
          </button>
        </div>

        <div className="mt-5 border-t border-border pt-4 text-xs">
          <button
            type="button"
            onClick={() => {
              setShowResetPw((v) => !v);
              setResetError("");
              setNewPassword("");
              setConfirmPassword("");
            }}
            className="inline-flex items-center gap-1.5 font-semibold text-[#991B1B] hover:underline"
          >
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            {showResetPw ? "Hide password reset" : "Reset rider password"}
          </button>

          {showResetPw && (
            <div className="mt-3 space-y-2.5 rounded-xl border border-[#F3C8CD] bg-[#FCECED]/45 p-3.5">
              <p className="text-[11px] leading-relaxed text-[#7F1D1D]">
                Existing passwords are never shown. Setting a new temporary password immediately signs out all active sessions for this rider.
              </p>
              {resetError && (
                <p className="text-[11px] font-semibold text-[#991B1B]">{resetError}</p>
              )}
              <input
                type="password"
                autoComplete="new-password"
                minLength={8}
                placeholder="New temporary password (min 8 chars)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-lg border border-border bg-white px-3 py-2 text-xs text-ink outline-none focus:border-brand"
              />
              <input
                type="password"
                autoComplete="new-password"
                minLength={8}
                placeholder="Confirm temporary password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-lg border border-border bg-white px-3 py-2 text-xs text-ink outline-none focus:border-brand"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={resetting}
                  onClick={() => void handleResetPassword()}
                  className="rounded-full bg-[#991B1B] px-4 py-1.5 text-[11px] font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  {resetting ? "Resetting…" : "Confirm Password Reset"}
                </button>
              </div>
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
