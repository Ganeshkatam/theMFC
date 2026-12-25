"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCustomerAuth } from "@/components/CustomerAuthContext";
import { buildAuthHref, sanitizeNextPath } from "@/lib/safeRedirect";

export function CustomerAuthForm({
  mode,
  nextPath = "",
}: {
  mode: "login" | "register";
  nextPath?: string;
}) {
  const router = useRouter();
  const { login, register } = useCustomerAuth();
  const safeNext = sanitizeNextPath(nextPath);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setSubmitting(true);
    try {
      if (mode === "login") {
        const res = await login(email, password);
        if (!res.ok) {
          setError(res.error || "Sign in failed.");
          return;
        }
        router.replace(safeNext || "/account");
      } else {
        const res = await register(name, email, password);
        if (!res.ok) {
          setError(res.error || "Registration failed.");
          return;
        }
        setSuccess(
          res.verificationEmailSent === false
            ? "Account created. If you did not receive a verification email, use the verify page to resend it."
            : "Account created! Check your inbox for the verification link from MFC Notifications."
        );
        setName("");
        setPassword("");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-14 sm:px-6">
      <div className="mfc-card-shadow rounded-[16px] border border-border-warm bg-surface p-6 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-grey">
          Customer Account
        </p>
        <h1 className="mt-1 font-serif text-3xl font-bold text-charcoal">
          {mode === "login" ? "Sign In" : "Create Account"}
        </h1>
        <p className="mt-1.5 text-sm text-grey">
          {mode === "login"
            ? "Track your orders, manage saved addresses, and view live notifications."
            : "Create an MFC account with your email address."}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {mode === "register" && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-charcoal">
                Full Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="min-h-[44px] w-full rounded-[10px] border border-border-warm bg-white px-3.5 text-sm text-charcoal outline-none focus:border-saffron"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-charcoal">
              Email Address
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-h-[44px] w-full rounded-[10px] border border-border-warm bg-white px-3.5 text-sm text-charcoal outline-none focus:border-saffron"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-semibold text-charcoal">
                Password
              </label>
              {mode === "login" && (
                <Link
                  href="/reset-password"
                  className="text-xs font-medium text-saffron hover:underline"
                >
                  Forgot password?
                </Link>
              )}
            </div>
            <input
              type="password"
              required
              minLength={8}
              maxLength={128}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="min-h-[44px] w-full rounded-[10px] border border-border-warm bg-white px-3.5 text-sm text-charcoal outline-none focus:border-saffron"
            />
          </div>

          {error && (
            <p className="rounded-[10px] border border-[#F3C8CD] bg-[#FCECED] p-3 text-xs text-[#991B1B]">
              {error}
            </p>
          )}
          {success && (
            <p className="rounded-[10px] border border-[#C9E7D4] bg-[#EAF6EE] p-3 text-xs text-[#166534]">
              {success}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] w-full rounded-[10px] bg-saffron px-5 py-2.5 text-sm font-semibold text-cream hover:bg-saffron-deep disabled:opacity-50"
          >
            {submitting
              ? mode === "login"
                ? "Signing in…"
                : "Creating account…"
              : mode === "login"
                ? "Sign In"
                : "Create Account"}
          </button>
        </form>

        <div className="mt-6 border-t border-border-warm pt-4 text-center text-xs text-grey">
          {mode === "login" ? (
            <>
              New to MFC?{" "}
              <Link
                href={buildAuthHref("/register", safeNext)}
                className="font-semibold text-saffron hover:underline"
              >
                Create an account
              </Link>
              {" · "}
              <Link
                href={buildAuthHref("/verify-email", safeNext)}
                className="font-semibold text-saffron hover:underline"
              >
                Verify email
              </Link>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <Link
                href={buildAuthHref("/login", safeNext)}
                className="font-semibold text-saffron hover:underline"
              >
                Sign in
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
