"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  MailX,
  ShieldCheck,
} from "lucide-react";
import {
  BuildingSketch,
  MfcWordmark,
  OrangeBottomWave,
  RibbonCheckBadge,
  ScallopedCheckBadge,
  ShieldPedestalArtwork,
} from "@/components/auth/AuthArtwork";
import {
  AuthButton,
  AuthLoadingIndicator,
  AuthStatusMessage,
  AuthTransitionContainer,
  InlineFieldError,
  evaluatePasswordRules,
  evaluatePasswordStrength,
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
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [touched, setTouched] = useState<{ password?: boolean; confirm?: boolean }>({});

  useEffect(() => {
    const clean = token.trim();
    if (!clean || clean.length < 4 || /\s/.test(clean)) {
      setStage("expired");
      return;
    }
    const timer = window.setTimeout(() => setStage("form"), 240);
    return () => window.clearTimeout(timer);
  }, [token]);

  const rules = evaluatePasswordRules(newPassword);
  const strength = evaluatePasswordStrength(newPassword);
  const hasLower = /[a-z]/.test(newPassword);
  const hasUpper = /[A-Z]/.test(newPassword);
  const hasDigit = /\d/.test(newPassword);
  const hasSpecial = /[^A-Za-z0-9]/.test(newPassword);

  const passwordError =
    touched.password && !rules.lengthOk ? AUTH_MESSAGES.passwordLength : null;
  const mismatchError =
    confirmPassword.length > 0 && confirmPassword !== newPassword
      ? AUTH_MESSAGES.passwordMismatch
      : null;

  const requirements = [
    { met: rules.lengthOk, label: "At least 8 characters", mobile: true },
    { met: hasUpper, label: "One uppercase letter (A–Z)", mobile: true },
    { met: hasLower, label: "One lowercase letter (a–z)", mobile: true },
    { met: hasDigit, label: "One number (0–9)", mobile: true },
    { met: hasSpecial, label: "One special character (! @ # $ % & *)", mobile: false },
  ];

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

  /* Password Updated Celebration Screen (Desktop #6 orange ribbon badge & Mobile #12 green scalloped badge) */
  if (stage === "updated") {
    return (
      <div
        data-auth-composition="new-password-security-console"
        className="flex min-h-screen flex-col justify-between bg-[#FDF5EA]"
      >
        <header className="flex justify-center px-5 pt-8 sm:pt-10">
          <MfcWordmark tone="light" centered compact />
        </header>

        <main className="mx-auto flex w-full max-w-2xl flex-1 items-center px-5 py-8 text-center">
          <AuthTransitionContainer stepKey="updated" className="w-full">
            <div className="hidden sm:block">
              <RibbonCheckBadge className="w-52" />
            </div>
            <div className="sm:hidden">
              <ScallopedCheckBadge className="w-36" />
            </div>

            <h1 className="mt-3 font-serif text-[36px] font-bold leading-tight text-[#241309] outline-none sm:text-[48px]">
              Password <span className="text-saffron">Updated!</span>
            </h1>
            <p className="mx-auto mt-3 max-w-md text-[15px] leading-relaxed text-[#4E433A]">
              {AUTH_MESSAGES.passwordUpdated}
            </p>
            <p className="mt-2 text-xs text-grey">
              All other signed-in devices have been signed out for your protection.
            </p>

            <div className="mx-auto mt-7 max-w-xs">
              <Link
                href={buildAuthHref("/login", safeNext)}
                className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-[linear-gradient(90deg,#D95E18_0%,#B83B0B_100%)] px-8 text-sm font-bold text-white shadow-[0_8px_22px_rgba(184,59,11,0.28)] transition hover:brightness-105"
              >
                Continue to Sign In
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </AuthTransitionContainer>
        </main>

        <div>
          <BuildingSketch className="px-4 pb-1" opacityClass="opacity-45" />
          <OrangeBottomWave />
        </div>
      </div>
    );
  }

  /* Expired / Invalid Reset Link Screen */
  if (stage === "expired") {
    return (
      <div
        data-auth-composition="new-password-security-console"
        className="flex min-h-screen flex-col justify-between bg-[#FDF5EA]"
      >
        <header className="flex justify-center px-5 pt-8">
          <MfcWordmark tone="light" centered compact />
        </header>

        <main className="mx-auto flex w-full max-w-lg flex-1 items-center px-5 py-8 text-center">
          <AuthTransitionContainer stepKey="expired" className="w-full">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FCECED] text-[#B81429]">
              <MailX className="h-8 w-8" aria-hidden="true" />
            </span>
            <h1 className="mt-4 font-serif text-3xl font-bold text-[#241309] outline-none sm:text-4xl">
              Reset link expired
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-[#574E45]">
              {AUTH_MESSAGES.resetLinkExpired}
            </p>
            <div className="mx-auto mt-7 flex max-w-sm flex-col gap-3">
              <Link
                href={buildAuthHref("/reset-password", safeNext)}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[linear-gradient(90deg,#D95E18_0%,#B83B0B_100%)] px-6 text-sm font-bold text-white shadow-xs transition hover:brightness-105"
              >
                Request a New Reset Link
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href={buildAuthHref("/login", safeNext)}
                className="text-sm font-bold text-[#C2410C] hover:underline"
              >
                Back to Sign In
              </Link>
            </div>
          </AuthTransitionContainer>
        </main>

        <OrangeBottomWave />
      </div>
    );
  }

  return (
    <div
      data-auth-composition="new-password-security-console"
      className="grid min-h-screen grid-cols-1 bg-[#FCF6EA] lg:grid-cols-12"
    >
      {/* Desktop Dark Curved-Wave Left Security Panel (Matches Mockup #5) */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#16130E] p-10 pr-24 text-white lg:col-span-5 lg:flex xl:p-14 xl:pr-28">
        <div className="relative z-10">
          <MfcWordmark tone="dark" showSwoosh={false} />
        </div>

        <div className="relative z-10 my-auto py-4">
          <h2 className="font-serif text-[42px] font-bold leading-[1.08] tracking-tight text-white xl:text-[48px]">
            Set a
            <span className="block text-[#F97316]">New Password</span>
          </h2>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#F5E6D3]/85">
            Create a strong and secure password for your MFC account.
          </p>
          <span aria-hidden="true" className="mt-5 block h-[3px] w-12 rounded-full bg-[#F97316]" />

          <div className="mt-6">
            <ShieldPedestalArtwork className="w-64 xl:w-72" />
          </div>
        </div>

        <p className="relative z-10 text-xs text-white/55">
          Protected account recovery · Manikanta Food Court
        </p>

        {/* Curved Orange S-Wave Divider */}
        <svg
          viewBox="0 0 120 800"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-20 h-full w-20 xl:w-24"
        >
          <path
            d="M120,0 L76,0 C12,180 12,340 48,490 C78,615 50,720 10,800 L120,800 Z"
            fill="#FCF6EA"
          />
          <path
            d="M76,0 C12,180 12,340 48,490 C78,615 50,720 10,800"
            fill="none"
            stroke="#EA580C"
            strokeWidth="10"
          />
        </svg>
      </aside>

      {/* Right Panel (Desktop card / Mobile clean open layout matching Mockup #11) */}
      <main className="flex min-h-screen flex-col justify-between lg:col-span-7 lg:min-h-0">
        {/* Top bar */}
        <div className="relative flex items-center justify-center px-5 pt-7 lg:justify-end lg:px-10">
          <Link
            href={buildAuthHref("/login", safeNext)}
            aria-label="Back to Sign In"
            className="absolute left-4 top-7 flex h-10 w-10 items-center justify-center rounded-full text-charcoal transition hover:bg-black/5 lg:hidden"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </Link>
          <div className="lg:hidden">
            <MfcWordmark tone="light" centered compact />
          </div>
          <Link
            href={buildAuthHref("/login", safeNext)}
            className="hidden min-h-[38px] items-center gap-1.5 rounded-full border border-[#B5A08B] bg-white px-4 text-xs font-bold text-[#241309] transition hover:border-saffron hover:text-saffron lg:inline-flex"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Sign In
          </Link>
        </div>

        <div className="mx-auto my-auto w-full max-w-[460px] px-6 py-5 sm:px-8 lg:max-w-[700px] lg:py-6">
          <AuthTransitionContainer stepKey={stage === "submitting" ? "form" : stage}>
            {stage === "validating" ? (
              <div className="py-10">
                <h1 className="sr-only">Preparing password reset</h1>
                <AuthLoadingIndicator
                  title="Preparing your secure reset…"
                  subtitle="Checking your single-use link."
                />
              </div>
            ) : (
              <section className="lg:rounded-[28px] lg:border lg:border-[#EFE1D2] lg:bg-[#FFFCF8] lg:p-8 lg:shadow-[0_18px_48px_rgba(36,19,9,0.08)]">
                {/* Desktop link-ready status bar */}
                <div className="mb-5 hidden items-center gap-3 rounded-2xl border border-[#C7E5CF] bg-[#EEF8F0] px-4 py-3 text-left lg:flex">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[#2E7D32]" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-bold text-[#14532D]">Reset link ready</p>
                    <p className="text-[11.5px] text-[#166534]">
                      You can now set a new password for your account.
                    </p>
                  </div>
                </div>

                {/* Mobile padlock emblem matching reference */}
                <div aria-hidden="true" className="relative mx-auto mb-5 flex h-[86px] w-[144px] items-center justify-center lg:hidden">
                  <span className="h-[72px] w-[132px] -rotate-6 rounded-[42%_58%_52%_48%/54%_46%_54%_46%] bg-[#FCE9D5]" />
                  <Lock
                    className="absolute h-12 w-12 text-[#D94F04]"
                    strokeWidth={2.2}
                  />
                  <svg
                    viewBox="0 0 30 30"
                    fill="none"
                    className="absolute right-3 top-0.5 h-8 w-8 text-[#D94F04]"
                  >
                    <path d="M5 10L9 3" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
                    <path d="M11 16L20 10" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
                    <path d="M14 23L23 22" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
                  </svg>
                </div>

                <div className="flex items-center gap-3 text-center lg:text-left">
                  <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FCE6CE] text-[#C2410C] lg:flex">
                    <Lock className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="w-full">
                    <h1 className="font-serif text-[32px] font-bold leading-tight tracking-tight text-[#241309] outline-none sm:text-[36px] lg:text-[32px]">
                      Set a New Password
                    </h1>
                    <p className="mx-auto mt-1.5 max-w-[260px] text-[15px] leading-snug text-[#4E433A] lg:mx-0 lg:mt-0.5 lg:max-w-none lg:text-sm lg:text-[#574E45]">
                      Choose a strong password for your MFC account.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
                  <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                    {/* Single pair of accessible password inputs (mobile: sr-only label, desktop: visible label) */}
                    <div className="space-y-3.5 lg:col-span-6 lg:space-y-4">
                      <div>
                        <label
                          htmlFor={newPasswordId}
                          className="sr-only lg:not-sr-only lg:mb-1.5 lg:block lg:text-xs lg:font-bold lg:text-[#241309]"
                        >
                          New Password <span className="hidden text-saffron lg:inline">*</span>
                        </label>
                        <div className="relative">
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#2E2219]"
                          >
                            <Lock className="h-[18px] w-[18px]" strokeWidth={1.7} />
                          </span>
                          <input
                            id={newPasswordId}
                            name="newPassword"
                            type={showNewPassword ? "text" : "password"}
                            required
                            minLength={8}
                            maxLength={128}
                            autoComplete="new-password"
                            placeholder="New password"
                            value={newPassword}
                            aria-invalid={passwordError ? true : false}
                            aria-describedby={
                              [reqsId, passwordError ? `${newPasswordId}-error` : undefined]
                                .filter(Boolean)
                                .join(" ")
                            }
                            onChange={(e) => {
                              setNewPassword(e.target.value);
                              if (error) setError("");
                            }}
                            onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                            className={`min-h-[48px] w-full rounded-[12px] border bg-[#FFFCF8] pl-11 pr-11 text-base sm:text-sm text-[#241309] outline-none transition placeholder:text-[#574E45] focus:bg-white focus:ring-2 ${
                              passwordError
                                ? "border-[#dc2626] focus:border-[#dc2626] focus:ring-[#dc2626]/15"
                                : "border-[#C4B8AB] focus:border-saffron focus:ring-saffron/15"
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowNewPassword((v) => !v)}
                            aria-label={showNewPassword ? "Hide password" : "Show password"}
                            aria-pressed={showNewPassword}
                            className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-[#2E2219] hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                          >
                            {showNewPassword ? (
                              <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
                            ) : (
                              <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                        <InlineFieldError id={`${newPasswordId}-error`} message={passwordError} />

                        {newPassword.length > 0 && (
                          <div className="mt-2 hidden items-center gap-2 lg:flex">
                            <div className="grid flex-1 grid-cols-4 gap-1" aria-hidden="true">
                              {[1, 2, 3, 4].map((step) => (
                                <span
                                  key={step}
                                  className={`h-1.5 rounded-full transition-colors ${
                                    step <= strength.score
                                      ? strength.barClass
                                      : "bg-[#E6DFD5]"
                                  }`}
                                />
                              ))}
                            </div>
                            <span className="text-[11px] font-bold text-[#3C700A]">
                              {strength.label}
                            </span>
                          </div>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor={confirmPasswordId}
                          className="sr-only lg:not-sr-only lg:mb-1.5 lg:block lg:text-xs lg:font-bold lg:text-[#241309]"
                        >
                          Confirm New Password{" "}
                          <span className="hidden text-saffron lg:inline">*</span>
                        </label>
                        <div className="relative">
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#2E2219]"
                          >
                            <Lock className="h-[18px] w-[18px]" strokeWidth={1.7} />
                          </span>
                          <input
                            id={confirmPasswordId}
                            name="confirmPassword"
                            type={showConfirmPassword ? "text" : "password"}
                            required
                            minLength={8}
                            maxLength={128}
                            autoComplete="new-password"
                            placeholder="Confirm password"
                            value={confirmPassword}
                            aria-invalid={mismatchError ? true : false}
                            aria-describedby={
                              [
                                mismatchError ? `${confirmPasswordId}-error` : undefined,
                                error ? errorId : undefined,
                              ]
                                .filter(Boolean)
                                .join(" ") || undefined
                            }
                            onChange={(e) => {
                              setConfirmPassword(e.target.value);
                              if (error) setError("");
                            }}
                            onBlur={() => setTouched((t) => ({ ...t, confirm: true }))}
                            className={`min-h-[48px] w-full rounded-[12px] border bg-[#FFFCF8] pl-11 pr-11 text-base sm:text-sm text-[#241309] outline-none transition placeholder:text-[#574E45] focus:bg-white focus:ring-2 ${
                              mismatchError
                                ? "border-[#dc2626] focus:border-[#dc2626] focus:ring-[#dc2626]/15"
                                : "border-[#C4B8AB] focus:border-saffron focus:ring-saffron/15"
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPassword((v) => !v)}
                            aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                            aria-pressed={showConfirmPassword}
                            className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-[#2E2219] hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                          >
                            {showConfirmPassword ? (
                              <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
                            ) : (
                              <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                        <InlineFieldError id={`${confirmPasswordId}-error`} message={mismatchError} />
                      </div>
                    </div>

                    {/* Requirements Box (Mobile: left orange shield + divider + 4 checks; Desktop: full 5-rule checklist) */}
                    <aside
                      id={reqsId}
                      className="rounded-2xl border border-[#F3DFCA] bg-[#FFF0DF] p-4 lg:col-span-6"
                    >
                      <div className="flex items-start gap-4 lg:block">
                        <div className="flex shrink-0 items-center self-stretch border-r border-[#E6D4C2] pr-4 pt-1 lg:hidden">
                          <ShieldCheck
                            className="h-6 w-6 text-[#D94F04]"
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="mb-2 text-[13.5px] font-bold text-[#241309] lg:mb-2.5 lg:text-xs">
                            <span className="lg:hidden">Password must have:</span>
                            <span className="hidden lg:inline">Password Requirements</span>
                          </p>
                          <ul className="space-y-1.5 text-[13px] lg:space-y-2 lg:text-[12px]">
                            {requirements.map((item) => (
                              <li
                                key={item.label}
                                className={`${item.mobile ? "flex" : "hidden lg:flex"} items-center gap-2 ${
                                  item.met ? "font-semibold text-[#3C700A]" : "text-[#4E433A]"
                                }`}
                              >
                                <Check
                                  aria-hidden="true"
                                  strokeWidth={3}
                                  className={`h-3.5 w-3.5 shrink-0 ${
                                    item.met ? "text-[#4D8B0E]" : "text-[#9A8B7E]"
                                  }`}
                                />
                                <span className="leading-snug">{item.label}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </aside>
                  </div>

                  {error && (
                    <AuthStatusMessage id={errorId} tone="error">
                      {error}
                    </AuthStatusMessage>
                  )}

                  <AuthButton
                    type="submit"
                    loading={stage === "submitting"}
                    loadingLabel="Updating password…"
                    className="min-h-[50px] text-[15px]"
                  >
                    <ShieldCheck className="hidden h-4 w-4 lg:inline" aria-hidden="true" />
                    <span>Update Password</span>
                  </AuthButton>

                  <p className="hidden items-center justify-center gap-2 border-t border-[#ECE0D2] pt-4 text-center text-xs text-grey lg:flex">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-[#B89A7C]" aria-hidden="true" />
                    <span>
                      Your password will be updated securely, and you&apos;ll be signed out from other devices for your safety.
                    </span>
                  </p>
                </form>
              </section>
            )}
          </AuthTransitionContainer>
        </div>

        <OrangeBottomWave className="lg:hidden" />
      </main>
    </div>
  );
}
