"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Lock,
  MailX,
  ShieldCheck,
} from "lucide-react";
import {
  BuildingSketch,
  MfcWordmark,
  OrangeBottomWave,
  PadlockEmblem,
  RibbonCheckBadge,
  ScallopedCheckBadge,
  ShieldPedestalArtwork,
} from "@/components/auth/AuthArtwork";
import {
  AuthButton,
  AuthLoadingIndicator,
  AuthStatusMessage,
  AuthTransitionContainer,
  PasswordField,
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
    { met: rules.lengthOk, label: "At least 8 characters" },
    { met: hasUpper, label: "One uppercase letter (A–Z)" },
    { met: hasLower, label: "One lowercase letter (a–z)" },
    { met: hasDigit, label: "One number (0–9)" },
    { met: hasSpecial, label: "One special character (! @ # $ % & *)" },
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
        className="flex min-h-screen flex-col justify-between bg-[#FFF8F0]"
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
        className="flex min-h-screen flex-col justify-between bg-[#FFF8F0]"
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
      className="grid min-h-screen grid-cols-1 bg-[#FFF8F0] lg:grid-cols-12"
    >
      {/* Desktop Dark Curved-Wave Left Security Panel (Matches Mockup #5) */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#16100C] p-10 pr-24 text-white lg:col-span-5 lg:flex xl:p-14 xl:pr-28">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_45%_72%,rgba(234,88,12,0.22)_0%,rgba(22,16,12,0.96)_70%)]"
        />

        <div className="relative z-10">
          <MfcWordmark tone="dark" />
        </div>

        <div className="relative z-10 my-auto py-6">
          <h2 className="font-serif text-[42px] font-bold leading-[1.08] tracking-tight text-white xl:text-[48px]">
            Set a
            <span className="block text-[#F97316]">New Password</span>
          </h2>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#F5E6D3]/85">
            Create a strong and secure password for your MFC account.
          </p>
          <span aria-hidden="true" className="mt-5 block h-[3px] w-12 rounded-full bg-[#F97316]" />

          <div className="mt-8">
            <ShieldPedestalArtwork className="w-56 xl:w-64" />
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
            fill="#FFF8F0"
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

        <div className="mx-auto my-auto w-full max-w-2xl px-5 py-6 sm:px-8">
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

                {/* Mobile padlock emblem */}
                <div className="mb-4 lg:hidden">
                  <PadlockEmblem className="w-28" />
                </div>

                <div className="flex items-center gap-3 text-center lg:text-left">
                  <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FCE6CE] text-[#C2410C] lg:flex">
                    <Lock className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="w-full">
                    <h1 className="font-serif text-[30px] font-bold leading-tight text-[#241309] outline-none sm:text-[32px]">
                      Set a New Password
                    </h1>
                    <p className="mt-0.5 text-sm text-[#574E45]">
                      Choose a strong password for your MFC account.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
                  <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                    {/* Inputs column */}
                    <div className="space-y-4 lg:col-span-7">
                      <div>
                        <PasswordField
                          id={newPasswordId}
                          name="newPassword"
                          label="New Password"
                          value={newPassword}
                          autoComplete="new-password"
                          placeholder="New password"
                          error={passwordError}
                          describedBy={reqsId}
                          onChange={(val) => {
                            setNewPassword(val);
                            if (error) setError("");
                          }}
                          onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                        />

                        {newPassword.length > 0 && (
                          <div className="mt-2 flex items-center gap-2">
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

                      <PasswordField
                        id={confirmPasswordId}
                        name="confirmPassword"
                        label="Confirm New Password"
                        value={confirmPassword}
                        autoComplete="new-password"
                        placeholder="Confirm password"
                        error={mismatchError}
                        describedBy={error ? errorId : undefined}
                        onChange={(val) => {
                          setConfirmPassword(val);
                          if (error) setError("");
                        }}
                        onBlur={() => setTouched((t) => ({ ...t, confirm: true }))}
                      />
                    </div>

                    {/* Side Requirements Box */}
                    <aside
                      id={reqsId}
                      className="rounded-2xl border border-[#F3DFCA] bg-[#FFF0DF] p-4 lg:col-span-5"
                    >
                      <div className="mb-2.5 flex items-center gap-2 text-xs font-bold text-[#241309]">
                        <ShieldCheck className="h-4 w-4 text-saffron lg:hidden" aria-hidden="true" />
                        <span className="lg:hidden">Password must have:</span>
                        <span className="hidden lg:inline">Password Requirements</span>
                      </div>
                      <ul className="space-y-1.5 text-xs">
                        {requirements.map((item) => (
                          <li
                            key={item.label}
                            className={`flex items-center gap-2 ${
                              item.met ? "font-semibold text-[#3C700A]" : "text-[#574E45]"
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                                item.met
                                  ? "bg-[#4D8B0E]/15 text-[#4D8B0E]"
                                  : "border border-[#C9B7A5]"
                              }`}
                            >
                              {item.met && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                            </span>
                            <span>{item.label}</span>
                          </li>
                        ))}
                      </ul>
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
                  >
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    <span>Update Password</span>
                  </AuthButton>

                  <p className="flex items-center justify-center gap-2 border-t border-[#ECE0D2] pt-4 text-center text-xs text-grey">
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
