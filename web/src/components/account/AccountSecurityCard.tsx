"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  KeyRound,
  Lock,
  Monitor,
  Shield,
  ShieldCheck,
} from "lucide-react";
import { formatAccountDateTime } from "@/lib/accountCore";
import type { CustomerSession } from "./types";

interface AccountSecurityCardProps {
  sessions: CustomerSession[];
  onChangePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onRevokeSession: (id: string) => Promise<void>;
  onRevokeOthers: () => Promise<void>;
  disabled?: boolean;
  defaultShowPasswordForm?: boolean;
  showSessionsList?: boolean;
}

export function AccountSecurityCard({
  sessions,
  onChangePassword,
  onRevokeSession,
  onRevokeOthers,
  disabled = false,
  defaultShowPasswordForm = false,
  showSessionsList = true,
}: AccountSecurityCardProps) {
  const [showPwForm, setShowPwForm] = useState(defaultShowPasswordForm);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState("");
  const [pwSuccess, setPwSuccess] = useState("");

  const otherSessionsCount = sessions.filter((s) => !s.current).length;

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError("");
    setPwSuccess("");

    if (!currentPassword) {
      setPwError("Enter your current password.");
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      setPwError("New password must be between 8 and 128 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError("New password and confirmation do not match.");
      return;
    }
    if (newPassword === currentPassword) {
      setPwError("Choose a password different from your current one.");
      return;
    }

    setPwBusy(true);
    try {
      const res = await onChangePassword(currentPassword, newPassword);
      if (!res.ok) {
        setPwError(res.error || "Could not update password.");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwSuccess("Password updated. Other active sessions were signed out.");
      if (!defaultShowPasswordForm) setShowPwForm(false);
    } finally {
      setPwBusy(false);
    }
  };

  return (
    <section
      aria-labelledby="account-security-heading"
      className="rounded-[22px] border border-[#EEDEC9] bg-[#FFFCF8] p-5 shadow-[0_4px_18px_rgba(36,19,9,0.04)] sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE1D2] pb-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FDF2E7] text-[#C2410C]">
            <Shield className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
          </span>
          <h2
            id="account-security-heading"
            className="font-serif text-xl font-bold text-[#241309]"
          >
            Account &amp; Security
          </h2>
        </div>
        {showSessionsList && otherSessionsCount > 0 && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => void onRevokeOthers()}
            className="inline-flex min-h-[32px] items-center rounded-full border border-[#F3C8CD] bg-[#FCECED] px-3 text-[11.5px] font-bold text-[#991B1B] hover:bg-[#FAD7DC] disabled:opacity-50"
          >
            Sign out others
          </button>
        )}
      </div>

      <div className="mt-3 divide-y divide-[#F2E5D6]">
        {/* Change Password Row */}
        <div className="py-2.5">
          <button
            type="button"
            disabled={disabled}
            aria-expanded={showPwForm}
            onClick={() => {
              setPwError("");
              setPwSuccess("");
              setShowPwForm((prev) => !prev);
            }}
            className="flex min-h-[40px] w-full items-center justify-between gap-3 rounded-xl px-1 text-left transition hover:bg-[#FAF2E7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron disabled:opacity-50"
          >
            <span className="flex items-center gap-3 text-sm font-semibold text-[#241309]">
              <Lock className="h-4 w-4 text-[#6B5B4E]" aria-hidden="true" />
              Change Password
            </span>
            <ChevronRight
              className={`h-4 w-4 text-[#6B5B4E] transition-transform ${
                showPwForm ? "rotate-90 text-saffron" : ""
              }`}
              aria-hidden="true"
            />
          </button>

          {pwSuccess && (
            <p
              role="status"
              className="mt-2 flex items-center gap-2 rounded-xl border border-[#C6E6D0] bg-[#E7F5EC] px-3 py-2 text-xs font-medium text-[#166534]"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              {pwSuccess}
            </p>
          )}

          {showPwForm && (
            <form
              onSubmit={handlePasswordSubmit}
              className="mt-3 space-y-3 rounded-2xl border border-[#EFE1D2] bg-white p-4"
            >
              <div>
                <label
                  htmlFor="sec-current-password"
                  className="mb-1 block text-[11.5px] font-bold text-[#4E433A]"
                >
                  Current Password
                </label>
                <input
                  id="sec-current-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-[#DECBB8] bg-white px-3 text-sm outline-none focus:border-saffron"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="sec-new-password"
                    className="mb-1 block text-[11.5px] font-bold text-[#4E433A]"
                  >
                    New Password
                  </label>
                  <input
                    id="sec-new-password"
                    type="password"
                    required
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#DECBB8] bg-white px-3 text-sm outline-none focus:border-saffron"
                  />
                </div>
                <div>
                  <label
                    htmlFor="sec-confirm-password"
                    className="mb-1 block text-[11.5px] font-bold text-[#4E433A]"
                  >
                    Confirm New Password
                  </label>
                  <input
                    id="sec-confirm-password"
                    type="password"
                    required
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#DECBB8] bg-white px-3 text-sm outline-none focus:border-saffron"
                  />
                </div>
              </div>
              {pwError && (
                <p
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#F3C8CD] bg-[#FCECED] px-3 py-2 text-xs font-medium text-[#991B1B]"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {pwError}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowPwForm(false);
                    setPwError("");
                  }}
                  className="min-h-[38px] rounded-full border border-[#DECBB8] px-4 text-xs font-semibold text-[#4E433A] hover:bg-[#FCF6EA]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pwBusy || disabled}
                  className="min-h-[38px] rounded-full bg-[linear-gradient(90deg,#EA580C_0%,#C2410C_100%)] px-5 text-xs font-bold text-white hover:opacity-95 disabled:opacity-60"
                >
                  {pwBusy ? "Updating…" : "Update Password"}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Forgot / Reset Password Link */}
        <div className="py-2.5">
          <Link
            href="/reset-password"
            className="flex min-h-[40px] items-center justify-between gap-3 rounded-xl px-1 text-sm font-semibold text-[#241309] transition hover:bg-[#FAF2E7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
          >
            <span className="flex items-center gap-3">
              <KeyRound className="h-4 w-4 text-[#6B5B4E]" aria-hidden="true" />
              Password Reset via Email
            </span>
            <ChevronRight className="h-4 w-4 text-[#6B5B4E]" aria-hidden="true" />
          </Link>
        </div>

        {/* Honest 2FA status — NO fake toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-3.5 px-1">
          <div className="min-w-0">
            <p className="flex items-center gap-3 text-sm font-semibold text-[#241309]">
              <ShieldCheck className="h-4 w-4 text-[#6B5B4E]" aria-hidden="true" />
              Two-Factor Authentication
            </p>
            <p className="mt-0.5 pl-7 text-[11.5px] text-[#6B5B4E]">
              Authenticator-app or SMS MFA is not supported yet.
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-[#F4ECE3] px-2.5 py-1 text-[11px] font-bold text-[#6B5B4E]">
            Not available
          </span>
        </div>
      </div>

      {/* Real Active Sessions */}
      {showSessionsList && (
        <div className="mt-3 border-t border-[#EFE1D2] pt-3.5">
          <div className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#6B5B4E]">
            <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
            Active Sessions ({sessions.length})
          </div>
          {sessions.length === 0 ? (
            <p className="rounded-xl bg-[#FAF2E7] px-3.5 py-3 text-xs text-[#6B5B4E]">
              No active session details available.
            </p>
          ) : (
            <div className="space-y-2">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EFE1D2] bg-white px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-[#241309]">
                      {s.userAgent || "Unknown device"}
                      {s.current && (
                        <span className="ml-2 rounded-full bg-[#E7F5EC] px-2 py-0.5 text-[10px] font-bold text-[#166534]">
                          Current
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#6B5B4E]">
                      Started {formatAccountDateTime(s.createdAt)}
                    </p>
                  </div>
                  {!s.current && (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => void onRevokeSession(s.id)}
                      className="rounded-full px-2.5 py-1 text-[11.5px] font-bold text-[#991B1B] hover:bg-[#FCECED] disabled:opacity-50"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
