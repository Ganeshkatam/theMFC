"use client";

import React, { useState } from "react";
import { AlertCircle, LogOut, Trash2 } from "lucide-react";
import { ProfileDialog } from "./ProfileDialog";

interface AccountManagementCardProps {
  onSignOut: () => void;
  onDeleteAccount: (
    confirmText: string,
    currentPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  disabled?: boolean;
}

export function AccountManagementCard({
  onSignOut,
  onDeleteAccount,
  disabled = false,
}: AccountManagementCardProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleClose = () => {
    if (busy) return;
    setConfirmOpen(false);
    setConfirmText("");
    setCurrentPassword("");
    setError("");
  };

  const handleConfirmDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (confirmText !== "DELETE") {
      setError('Type "DELETE" exactly to confirm account deletion.');
      return;
    }
    if (!currentPassword) {
      setError("Enter your current password to confirm.");
      return;
    }
    setBusy(true);
    try {
      const res = await onDeleteAccount(confirmText, currentPassword);
      if (!res.ok) {
        setError(res.error || "Could not delete account right now.");
        return;
      }
      setConfirmOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-labelledby="account-management-heading"
      className="rounded-[22px] border border-[#EEDEC9] bg-[#FFFCF8] p-5 shadow-[0_4px_18px_rgba(36,19,9,0.04)] sm:p-6"
    >
      <div className="border-b border-[#EFE1D2] pb-3">
        <h2
          id="account-management-heading"
          className="font-serif text-xl font-bold text-[#241309]"
        >
          Account Actions
        </h2>
      </div>

      <div className="mt-3 divide-y divide-[#F2E5D6]">
        <div className="py-2">
          <button
            type="button"
            onClick={onSignOut}
            className="flex min-h-[42px] w-full items-center gap-3 rounded-xl px-2 text-sm font-bold text-[#C2410C] transition hover:bg-[#FFF5EC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
          >
            <LogOut className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
            Log Out
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3.5">
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#991B1B]">Delete Account</p>
            <p className="mt-0.5 text-xs text-[#6B5B4E]">
              Permanently deactivates your profile, removes saved addresses and preferences, and signs out all devices. Past order records are retained as anonymized history.
            </p>
          </div>
          <button
            type="button"
            disabled={disabled}
            onClick={() => setConfirmOpen(true)}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full border border-[#E5B4BA] bg-[#FCECED] px-4 text-xs font-bold text-[#991B1B] transition hover:bg-[#FAD7DC] disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete Account
          </button>
        </div>
      </div>

      <ProfileDialog
        open={confirmOpen}
        onClose={handleClose}
        title="Delete Your Account?"
        subtitle="This action cannot be undone. Your profile, saved addresses, and preferences will be permanently removed."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleConfirmDelete} className="space-y-4">
          <p className="rounded-xl border border-[#F3C8CD] bg-[#FCECED] px-3.5 py-2.5 text-xs leading-relaxed text-[#7F1D1D]">
            Active sessions will be revoked immediately. Existing restaurant order records remain anonymized for legal and accounting compliance.
          </p>

          <div>
            <label
              htmlFor="delete-confirm-input"
              className="mb-1 block text-xs font-bold text-[#4E433A]"
            >
              Type <span className="font-mono text-[#991B1B]">DELETE</span> to confirm
            </label>
            <input
              id="delete-confirm-input"
              type="text"
              autoComplete="off"
              placeholder="DELETE"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E5B4BA] bg-white px-3 text-sm font-semibold outline-none focus:border-[#991B1B]"
            />
          </div>

          <div>
            <label
              htmlFor="delete-confirm-password"
              className="mb-1 block text-xs font-bold text-[#4E433A]"
            >
              Current Password
            </label>
            <input
              id="delete-confirm-password"
              type="password"
              autoComplete="current-password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E5B4BA] bg-white px-3 text-sm outline-none focus:border-[#991B1B]"
            />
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
              autoFocus
              disabled={busy}
              onClick={handleClose}
              className="min-h-[42px] rounded-full border border-[#DECBB8] bg-white px-5 text-sm font-semibold text-[#241309] hover:bg-[#FCF6EA]"
            >
              Keep Account
            </button>
            <button
              type="submit"
              disabled={busy || confirmText !== "DELETE" || !currentPassword}
              className="min-h-[42px] rounded-full bg-[#B91C1C] px-5 text-sm font-bold text-white transition hover:bg-[#991B1B] disabled:cursor-not-allowed disabled:opacity-55"
            >
              {busy ? "Deleting…" : "Permanently Delete"}
            </button>
          </div>
        </form>
      </ProfileDialog>
    </section>
  );
}
