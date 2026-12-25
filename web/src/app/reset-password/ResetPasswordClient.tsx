"use client";

import React, { useState } from "react";
import Link from "next/link";
import { getPublicApiBase } from "@/lib/env";

export function ResetPasswordClient({ token }: { token: string }) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage("");
    if (newPassword.length < 8 || newPassword.length > 128) {
      setStatus("error");
      setMessage("Password must be between 8 and 128 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setStatus("error");
      setMessage("Passwords do not match.");
      return;
    }

    setStatus("submitting");
    try {
      const res = await fetch(`${getPublicApiBase()}/customer/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.ok) {
        setStatus("done");
        setMessage("Your password has been updated. Your other devices have been signed out.");
      } else {
        setStatus("error");
        setMessage(data.error || "This reset link is invalid or expired.");
      }
    } catch {
      setStatus("error");
      setMessage("Couldn't connect right now. Please try again.");
    }
  };

  const handleRequestLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus("submitting");
    setMessage("");
    try {
      const res = await fetch(`${getPublicApiBase()}/customer/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
      };
      setStatus(res.ok ? "done" : "error");
      setMessage(
        res.ok
          ? data.message || "If an account exists for this email, a password reset link has been sent."
          : data.error || "Could not process reset request."
      );
    } catch {
      setStatus("error");
      setMessage("Couldn't connect right now. Please try again.");
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-14 sm:px-6">
      <div className="mfc-card-shadow rounded-[16px] border border-border-warm bg-surface p-6 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-grey">
          Account Security
        </p>
        <h1 className="mt-1 font-serif text-3xl font-bold text-charcoal">
          Reset Password
        </h1>

        {status === "done" ? (
          <div className="mt-4 space-y-5">
            <p className="rounded-[12px] border border-[#C9E7D4] bg-[#EAF6EE] p-4 text-sm text-[#166534]">
              {message}
            </p>
            <Link
              href="/menu"
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-[10px] bg-saffron px-5 py-2.5 text-sm font-semibold text-cream hover:bg-saffron-deep"
            >
              Return to Storefront
            </Link>
          </div>
        ) : token ? (
          <form onSubmit={handleReset} className="mt-5 space-y-4">
            <p className="text-sm text-grey">
              Choose a new password for your MFC account.
            </p>
            <div>
              <label className="mb-1 block text-xs font-semibold text-charcoal">
                New Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="min-h-[44px] w-full rounded-[10px] border border-border-warm bg-white px-3.5 text-sm text-charcoal outline-none focus:border-saffron"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-charcoal">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="min-h-[44px] w-full rounded-[10px] border border-border-warm bg-white px-3.5 text-sm text-charcoal outline-none focus:border-saffron"
              />
            </div>
            {message && (
              <p className="rounded-[10px] border border-[#F3C8CD] bg-[#FCECED] p-3 text-xs text-[#991B1B]">
                {message}
              </p>
            )}
            <button
              type="submit"
              disabled={status === "submitting"}
              className="min-h-[44px] w-full rounded-[10px] bg-saffron px-5 py-2.5 text-sm font-semibold text-cream hover:bg-saffron-deep disabled:opacity-50"
            >
              {status === "submitting" ? "Updating…" : "Update Password"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRequestLink} className="mt-5 space-y-4">
            <p className="text-sm text-grey">
              Enter your email address to receive a single-use password reset link.
            </p>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="min-h-[44px] w-full rounded-[10px] border border-border-warm bg-white px-3.5 text-sm text-charcoal outline-none focus:border-saffron"
            />
            {message && (
              <p className="rounded-[10px] border border-[#F3C8CD] bg-[#FCECED] p-3 text-xs text-[#991B1B]">
                {message}
              </p>
            )}
            <button
              type="submit"
              disabled={status === "submitting"}
              className="min-h-[44px] w-full rounded-[10px] bg-saffron px-5 py-2.5 text-sm font-semibold text-cream hover:bg-saffron-deep disabled:opacity-50"
            >
              {status === "submitting" ? "Sending…" : "Send Reset Link"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
