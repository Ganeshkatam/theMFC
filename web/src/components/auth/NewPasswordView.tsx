"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  MailX,
} from "lucide-react";
import {
  BuildingSketch,
  MfcWordmark,
  OrangeBottomWave,
  RibbonCheckBadge,
  ScallopedCheckBadge,
} from "@/components/auth/AuthArtwork";
import {
  AuthButton,
  AuthLoadingIndicator,
  AuthTransitionContainer,
  InlineFieldError,
  evaluatePasswordRules,
  evaluatePasswordStrength,
} from "@/components/auth/primitives";
import { useToast } from "@/components/feedback/ToastProvider";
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
  const errorId = useId();
  const inFlightRef = useRef(false);

  const [stage, setStage] = useState<ResetStage>("validating");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [touched, setTouched] = useState<{ password?: boolean; confirm?: boolean }>({});
  const toast = useToast();

  useEffect(() => {
    const clean = token.trim();
    if (!clean || clean.length < 4 || /\s/.test(clean)) {
      setStage("expired");
      return;
    }
    const timer = window.setTimeout(() => setStage("form"), 200);
    return () => window.clearTimeout(timer);
  }, [token]);

  const rules = evaluatePasswordRules(newPassword);
  const strength = evaluatePasswordStrength(newPassword);

  const passwordError =
    touched.password && !rules.lengthOk ? AUTH_MESSAGES.passwordLength : null;
  const mismatchError =
    confirmPassword.length > 0 && confirmPassword !== newPassword
      ? AUTH_MESSAGES.passwordMismatch
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlightRef.current) return;
    setTouched({ password: true, confirm: true });
    setError("");

    if (!rules.lengthOk) {
      setError(AUTH_MESSAGES.passwordLength);
      toast.error(AUTH_MESSAGES.passwordLength);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(AUTH_MESSAGES.passwordMismatch);
      toast.error(AUTH_MESSAGES.passwordMismatch);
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
      const msg = data.error || "Unable to update your password right now.";
      setStage("form");
      setError(msg);
      toast.error(msg);
    } catch {
      setStage("form");
      setError(AUTH_MESSAGES.networkFailure);
      toast.error(AUTH_MESSAGES.networkFailure);
    } finally {
      inFlightRef.current = false;
    }
  };

  const isUpdated = stage === "updated";

  return (
    <div
      data-auth-composition="new-password-security-console"
      className="relative flex min-h-screen flex-col justify-between overflow-x-clip bg-[#FCF6EA]"
    >
      {/* Simple Centered Header */}
      <header className="relative z-10 mx-auto flex w-full max-w-[1280px] items-center justify-center px-5 pt-7 sm:px-8 sm:pt-8">
        {!isUpdated && (
          <Link
            href={buildAuthHref("/login", safeNext)}
            aria-label="Back to Sign In"
            className="absolute left-4 top-7 flex h-10 w-10 items-center justify-center rounded-full text-[#241309] transition hover:bg-black/5 sm:left-8"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </Link>
        )}
        <MfcWordmark tone="light" centered compact showSwoosh />
      </header>

      {/* Main Content */}
      <main
        className={`relative z-10 mx-auto my-auto flex w-full flex-1 items-center px-6 py-8 sm:px-4 ${
          isUpdated ? "max-w-[680px] md:pb-16" : "max-w-[460px]"
        }`}
      >
        <AuthTransitionContainer
          stepKey={stage === "submitting" ? "form" : stage}
          className="w-full"
        >
          {stage === "validating" && (
            <div className="py-10 text-center">
              <h1 className="sr-only">Preparing password reset</h1>
              <AuthLoadingIndicator
                title="Preparing your reset…"
                subtitle="Checking your link."
              />
            </div>
          )}

          {stage === "expired" && (
            <section className="text-center sm:rounded-[26px] sm:border sm:border-[#EFE1D2] sm:bg-[#FFFCF8] sm:px-9 sm:py-10 sm:shadow-[0_18px_46px_rgba(36,19,9,0.08)]">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#FCECED] text-[#B81429]">
                <MailX className="h-8 w-8" aria-hidden="true" />
              </span>
              <h1 className="mt-4 font-serif text-[30px] font-bold text-[#241309] outline-none sm:text-[34px]">
                Reset link expired
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[#574E45]">
                {AUTH_MESSAGES.resetLinkExpired}
              </p>
              <div className="mt-6 space-y-3">
                <Link
                  href={buildAuthHref("/reset-password", safeNext)}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[linear-gradient(90deg,#D95E18_0%,#B83B0B_100%)] px-6 text-sm font-bold text-white shadow-xs transition hover:brightness-105"
                >
                  Request a New Reset Link
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href={buildAuthHref("/login", safeNext)}
                  className="inline-flex items-center gap-1.5 text-sm font-bold text-[#C2410C] hover:underline"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Back to Sign In
                </Link>
              </div>
            </section>
          )}

          {stage === "updated" && (
            <section className="text-center">
              {/* Mobile green scalloped check badge */}
              <div className="md:hidden">
                <ScallopedCheckBadge className="w-[196px] sm:w-[220px]" />
              </div>
              {/* Desktop extracted 3D orange ribbon check badge with golden laurels */}
              <div className="hidden md:block">
                <RibbonCheckBadge className="w-[260px] lg:w-[300px]" />
              </div>

              <h1 className="mt-3 font-serif text-[36px] font-bold leading-tight tracking-tight text-[#241309] outline-none sm:text-[42px] md:text-[52px]">
                Password{" "}
                <span className="md:text-[#D94F04]">Updated!</span>
              </h1>
              <p className="mx-auto mt-3 max-w-[330px] text-[15.5px] leading-relaxed text-[#4E433A] md:max-w-[430px] md:text-[17px]">
                {AUTH_MESSAGES.passwordUpdated}
              </p>
              <p className="mx-auto mt-1.5 max-w-[360px] text-xs text-[#6B5A50]">
                You&apos;ve been signed out from other devices for your safety.
              </p>

              <div className="mx-auto mt-7 max-w-[340px] md:mt-8 md:max-w-[280px]">
                <Link
                  href={buildAuthHref("/login", safeNext)}
                  className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[linear-gradient(90deg,#D95E18_0%,#B83B0B_100%)] px-8 text-[15px] font-bold text-white shadow-[0_10px_24px_rgba(184,59,11,0.28)] transition hover:brightness-105"
                >
                  <span className="md:hidden">Go to Sign In</span>
                  <span className="hidden md:inline">Continue to Sign In</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </section>
          )}

          {(stage === "form" || stage === "submitting") && (
            <section className="sm:rounded-[26px] sm:border sm:border-[#EFE1D2] sm:bg-[#FFFCF8] sm:px-9 sm:py-9 sm:shadow-[0_18px_46px_rgba(36,19,9,0.08)]">
              {/* Soft peach padlock emblem */}
              <div
                aria-hidden="true"
                className="relative mx-auto mb-4 flex h-[80px] w-[136px] items-center justify-center"
              >
                <span className="h-[68px] w-[124px] -rotate-6 rounded-[42%_58%_52%_48%/54%_46%_54%_46%] bg-[#FCE9D5]" />
                <Lock className="absolute h-11 w-11 text-[#D94F04]" strokeWidth={2.2} />
                <svg
                  viewBox="0 0 28 28"
                  fill="none"
                  className="absolute right-3 top-0 h-7 w-7 text-[#D94F04]"
                >
                  <path d="M6 12L10 4" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
                  <path d="M13 18L22 12" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
                </svg>
              </div>

              <div className="text-center">
                <h1 className="font-serif text-[30px] font-bold leading-tight tracking-tight text-[#241309] outline-none sm:text-[34px]">
                  Set a New Password
                </h1>
                <p className="mx-auto mt-1.5 max-w-[290px] text-[14.5px] leading-snug text-[#4E433A]">
                  Choose a strong password for your MFC account.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="mt-6 space-y-3.5" noValidate>
                <div>
                  <label htmlFor={newPasswordId} className="sr-only">
                    New password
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
                      aria-describedby={passwordError ? `${newPasswordId}-error` : undefined}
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
                    <div className="mt-2 flex items-center gap-2">
                      <div className="grid flex-1 grid-cols-4 gap-1" aria-hidden="true">
                        {[1, 2, 3, 4].map((step) => (
                          <span
                            key={step}
                            className={`h-1.5 rounded-full transition-colors ${
                              step <= strength.score ? strength.barClass : "bg-[#E6DFD5]"
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-[11px] font-semibold text-[#4E433A]">
                        {strength.label}
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <label htmlFor={confirmPasswordId} className="sr-only">
                    Confirm password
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

                <AuthButton
                  type="submit"
                  loading={stage === "submitting"}
                  loadingLabel="Updating password…"
                  className="min-h-[50px] text-[15px]"
                >
                  Update Password
                </AuthButton>

                <p className="pt-1 text-center text-[11.5px] text-[#6B5A50]">
                  At least 8 characters. You&apos;ll be signed out from other devices.
                </p>

                <div className="pt-1 text-center">
                  <Link
                    href={buildAuthHref("/login", safeNext)}
                    className="inline-flex items-center gap-1.5 text-sm font-bold text-[#C2410C] hover:underline"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Back to Sign In
                  </Link>
                </div>
              </form>
            </section>
          )}
        </AuthTransitionContainer>
      </main>

      {/* Desktop Password Updated flanking uncropped assets */}
      {isUpdated && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-10 left-4 z-10 hidden w-[210px] select-none lg:block xl:bottom-12 xl:left-8 xl:w-[270px]"
          >
            <Image
              src="/images/auth/verify-biryani.webp"
              alt=""
              width={900}
              height={602}
              priority
              sizes="(max-width: 1023px) 0vw, 270px"
              className="h-auto w-full object-contain drop-shadow-[0_14px_24px_rgba(68,32,12,0.20)]"
            />
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-14 right-4 z-10 hidden w-[240px] select-none lg:block xl:bottom-16 xl:right-8 xl:w-[320px]"
          >
            <Image
              src="/images/auth/mfc-storefront-sketch.webp"
              alt=""
              width={600}
              height={200}
              priority
              sizes="(max-width: 1023px) 0vw, 320px"
              className="h-auto w-full object-contain opacity-80"
            />
          </div>
        </>
      )}

      {/* Footer: mobile Password Updated includes MFC storefront sketch above wave */}
      {isUpdated ? (
        <div className="relative z-10">
          <div className="lg:hidden">
            <BuildingSketch className="px-4 pb-1" opacityClass="opacity-80" />
          </div>
          <OrangeBottomWave />
        </div>
      ) : (
        <OrangeBottomWave />
      )}
    </div>
  );
}
