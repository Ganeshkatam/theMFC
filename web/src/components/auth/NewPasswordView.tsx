"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  KeyRound,
  LogOut,
  MailX,
  ShieldCheck,
} from "lucide-react";
import {
  AuthButton,
  AuthLoadingIndicator,
  AuthStatusMessage,
  AuthTransitionContainer,
  MfcBrandMark,
  PasswordField,
  PasswordRequirements,
  evaluatePasswordRules,
} from "@/components/auth/primitives";
import { AUTH_MESSAGES } from "@/lib/authMessages";
import { getPublicApiBase } from "@/lib/env";
import { buildAuthHref, sanitizeNextPath } from "@/lib/safeRedirect";

type ResetStage = "validating" | "form" | "submitting" | "expired" | "updated";

export function NewPasswordView({
  token,
  nextPath = "",
}: {
  token: string;
  nextPath?: string;
}) {
  const safeNext = sanitizeNextPath(nextPath);
  const newPasswordId = useId();
  const confirmPasswordId = useId();
  const reqsId = useId();
  const errorId = useId();
  const inFlightRef = useRef(false);

  const [stage, setStage] = useState<ResetStage>("validating");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [touched, setTouched] = useState<{ password?: boolean; confirm?: boolean }>({});

  // Brief non-consuming client readiness transition so obvious malformed links
  // route immediately to expired recovery without consuming a single-use token.
  useEffect(() => {
    const clean = token.trim();
    if (!clean || clean.length < 4 || /\s/.test(clean)) {
      setStage("expired");
      return;
    }
    const timer = window.setTimeout(() => setStage("form"), 260);
    return () => window.clearTimeout(timer);
  }, [token]);

  const rules = evaluatePasswordRules(newPassword);
  const passwordError =
    touched.password && !rules.lengthOk ? AUTH_MESSAGES.passwordLength : null;
  const mismatchError =
    (touched.confirm || confirmPassword.length > 0) &&
    confirmPassword.length > 0 &&
    confirmPassword !== newPassword
      ? AUTH_MESSAGES.passwordMismatch
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlightRef.current) return;
    setTouched({ password: true, confirm: true });
    setError("");

    if (!rules.lengthOk) {
      setError(AUTH_MESSAGES.passwordLength);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(AUTH_MESSAGES.passwordMismatch);
      return;
    }

    inFlightRef.current = true;
    setStage("submitting");
    try {
      const res = await fetch(`${getPublicApiBase()}/customer/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.trim(), newPassword }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.ok) {
        setNewPassword("");
        setConfirmPassword("");
        setStage("updated");
        return;
      }
      const raw = (data.error || "").toLowerCase();
      if (res.status === 400 && (raw.includes("invalid") || raw.includes("expired"))) {
        setStage("expired");
        return;
      }
      setStage("form");
      setError(data.error || "Unable to update your password right now.");
    } catch {
      setStage("form");
      setError(AUTH_MESSAGES.networkFailure);
    } finally {
      inFlightRef.current = false;
    }
  };

  return (
    <div
      data-auth-composition="new-password-security-console"
      className="flex min-h-screen flex-col bg-[#F5F4F0]"
    >
      {/* Distinct Dark Charcoal Security Top Ribbon */}
      <header className="bg-[#18181b] text-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <MfcBrandMark tone="dark" compact />
            <span className="hidden rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#FDBA74] sm:inline-flex">
              Password Security
            </span>
          </div>
          <Link
            href={buildAuthHref("/login", safeNext)}
            className="text-xs font-semibold text-white/80 transition hover:text-white"
          >
            Back to Sign In
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <AuthTransitionContainer
          stepKey={stage === "submitting" ? "form" : stage}
          className="w-full"
        >
          {stage === "validating" && (
            <div className="mx-auto max-w-md rounded-2xl border border-[#DFDDD7] bg-white px-6 py-12 shadow-xs">
              <h1 className="sr-only">Preparing password reset</h1>
              <AuthLoadingIndicator
                title="Preparing your secure reset…"
                subtitle="Checking your single-use link."
              />
            </div>
          )}

          {stage === "updated" && (
            <div className="mx-auto max-w-xl overflow-hidden rounded-3xl border border-[#C4E4CE] bg-white shadow-[0_18px_48px_rgba(24,24,27,0.06)]">
              <div className="bg-[#15803d] px-6 py-8 text-center text-white sm:px-10">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white/20">
                  <ShieldCheck className="h-8 w-8" aria-hidden="true" />
                </span>
                <h1 className="mt-4 font-serif text-3xl font-bold outline-none">
                  Password updated
                </h1>
                <p className="mt-2 text-sm text-white/90">
                  {AUTH_MESSAGES.passwordUpdated}
                </p>
              </div>
              <div className="space-y-5 px-6 py-7 sm:px-10">
                <div className="flex items-start gap-3 rounded-xl bg-[#F4F6F4] p-4 text-xs leading-relaxed text-[#374151]">
                  <LogOut className="mt-0.5 h-4 w-4 shrink-0 text-[#15803d]" aria-hidden="true" />
                  <p>
                    For your protection, all other devices signed in to your MFC account have been signed out automatically.
                  </p>
                </div>
                <Link
                  href={buildAuthHref("/login", safeNext)}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#18181b] px-6 text-sm font-bold text-white transition hover:bg-[#2a2a30]"
                >
                  Continue to Sign In
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          )}

          {stage === "expired" && (
            <div className="mx-auto max-w-lg rounded-3xl border border-[#F3C8CD] bg-white p-7 text-center shadow-xs sm:p-10">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FCECED] text-[#b81429]">
                <MailX className="h-7 w-7" aria-hidden="true" />
              </span>
              <p className="mt-4 text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#b81429]">
                Link Unavailable
              </p>
              <h1 className="mt-2 font-serif text-3xl font-bold text-charcoal outline-none">
                Reset link expired
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-grey">
                {AUTH_MESSAGES.resetLinkExpired}
              </p>
              <div className="mt-6 flex flex-col gap-3">
                <Link
                  href={buildAuthHref("/reset-password", safeNext)}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-saffron px-6 text-sm font-bold text-white transition hover:bg-saffron-deep"
                >
                  Request a New Reset Link
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href={buildAuthHref("/login", safeNext)}
                  className="inline-flex min-h-[42px] items-center justify-center text-xs font-bold text-grey transition hover:text-charcoal"
                >
                  Back to Sign In
                </Link>
              </div>
            </div>
          )}

          {(stage === "form" || stage === "submitting") && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
              {/* Left 4-col Security Sidebar */}
              <aside className="order-2 rounded-2xl border border-[#E2DFD9] bg-[#EEEDE9] p-6 lg:order-1 lg:col-span-4">
                <div className="flex items-center gap-2 text-charcoal">
                  <KeyRound className="h-4 w-4 text-saffron" aria-hidden="true" />
                  <h2 className="text-sm font-bold">Password checklist</h2>
                </div>
                <div className="mt-4">
                  <PasswordRequirements
                    id={reqsId}
                    password={newPassword}
                    variant="detailed"
                  />
                </div>
                <div className="mt-6 border-t border-[#D8D4CC] pt-4 text-xs leading-relaxed text-[#52525b]">
                  <p className="font-semibold text-charcoal">What happens next?</p>
                  <p className="mt-1">
                    After saving your new password, any other active devices are signed out and you&apos;ll sign in again here.
                  </p>
                </div>
              </aside>

              {/* Right 8-col Crisp Bordered Password Panel */}
              <section className="order-1 rounded-2xl border border-[#DFDDD7] bg-white p-6 shadow-[0_12px_34px_rgba(24,24,27,0.05)] sm:p-8 lg:order-2 lg:col-span-8">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-saffron">
                  Secure Password Reset
                </p>
                <h1 className="mt-2 font-serif text-3xl font-bold leading-tight text-charcoal outline-none sm:text-[36px]">
                  Create a new password
                </h1>
                <p className="mt-1.5 text-sm text-grey">
                  Choose a strong password you don&apos;t use anywhere else.
                </p>

                <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
                  <PasswordField
                    id={newPasswordId}
                    name="newPassword"
                    label="New Password"
                    value={newPassword}
                    autoComplete="new-password"
                    placeholder="Enter your new password"
                    tone="clean"
                    error={passwordError}
                    describedBy={reqsId}
                    onChange={(val) => {
                      setNewPassword(val);
                      if (error) setError("");
                    }}
                    onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                  />

                  <PasswordField
                    id={confirmPasswordId}
                    name="confirmPassword"
                    label="Confirm New Password"
                    value={confirmPassword}
                    autoComplete="new-password"
                    placeholder="Re-enter your new password"
                    tone="clean"
                    error={mismatchError}
                    describedBy={error ? errorId : undefined}
                    onChange={(val) => {
                      setConfirmPassword(val);
                      if (error) setError("");
                    }}
                    onBlur={() => setTouched((t) => ({ ...t, confirm: true }))}
                  />

                  {error && (
                    <AuthStatusMessage id={errorId} tone="error">
                      {error}
                    </AuthStatusMessage>
                  )}

                  <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
                    <AuthButton
                      type="submit"
                      variant="dark"
                      loading={stage === "submitting"}
                      loadingLabel="Updating password…"
                      className="sm:w-auto sm:min-w-[210px]"
                    >
                      <span>Save New Password</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </AuthButton>
                    <Link
                      href={buildAuthHref("/reset-password", safeNext)}
                      className="text-center text-xs font-semibold text-grey transition hover:text-saffron sm:text-left"
                    >
                      Need a different link?
                    </Link>
                  </div>
                </form>
              </section>
            </div>
          )}
        </AuthTransitionContainer>
      </main>
    </div>
  );
}
