"use client";

import React, { useId, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, CheckCircle2, Info, Lock, Mail } from "lucide-react";
import {
  BiryaniCreamArtwork,
  MfcWordmark,
  OrangeBottomWave,
} from "@/components/auth/AuthArtwork";
import {
  AuthButton,
  AuthStatusMessage,
  AuthTransitionContainer,
  useCooldown,
} from "@/components/auth/primitives";
import { AUTH_MESSAGES } from "@/lib/authMessages";
import { getPublicApiBase } from "@/lib/env";
import { buildAuthHref, sanitizeNextPath } from "@/lib/safeRedirect";

export function ForgotPasswordView({ nextPath = "" }: { nextPath?: string }) {
  const safeNext = sanitizeNextPath(nextPath);
  const emailId = useId();
  const errorId = useId();
  const inFlightRef = useRef(false);
  const cooldown = useCooldown(0);

  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "confirmed" | "error">(
    "idle"
  );
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlightRef.current || cooldown.isCoolingDown) return;
    inFlightRef.current = true;
    setStatus("submitting");
    setError("");
    try {
      const res = await fetch(`${getPublicApiBase()}/customer/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        emailSent?: boolean;
      };
      if (res.ok && data.emailSent !== false) {
        cooldown.start(30);
        setStatus("confirmed");
      } else {
        setStatus("error");
        setError(data.error || AUTH_MESSAGES.resetEmailFailed);
      }
    } catch {
      setStatus("error");
      setError(AUTH_MESSAGES.networkFailure);
    } finally {
      inFlightRef.current = false;
    }
  };

  return (
    <div
      data-auth-composition="forgot-minimal-recovery"
      className="relative flex min-h-screen flex-col justify-between overflow-x-clip bg-[#FCF6EA] lg:h-dvh lg:overflow-hidden"
    >
      {/* Desktop Warm Cream Background (leaves, stone pedestal, MFC building sketch) */}
      <Image
        src="/images/auth/forgot-desktop-bg.webp"
        alt=""
        fill
        priority
        sizes="(max-width: 1023px) 0vw, 100vw"
        aria-hidden="true"
        className="pointer-events-none hidden select-none object-cover object-bottom lg:block"
      />

      {/* Top Bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-[1280px] shrink-0 items-center justify-center px-5 pt-7 sm:px-8 lg:justify-start lg:px-12 lg:pt-6">
        <Link
          href={buildAuthHref("/login", safeNext)}
          aria-label="Back to Sign In"
          className="absolute left-4 top-7 flex h-10 w-10 items-center justify-center rounded-full text-[#241309] transition hover:bg-black/5 lg:hidden"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </Link>
        <MfcWordmark tone="light" compact showSwoosh />
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto flex w-full max-w-[1280px] flex-1 items-center px-6 py-6 sm:px-8 lg:min-h-0 lg:px-12 lg:py-3">
        <div className="grid w-full grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Desktop Left Heading + Full Uncropped Existing Biryani Handi */}
          <div className="hidden lg:col-span-5 lg:flex lg:flex-col lg:justify-center lg:gap-6">
            <div>
              <h2 className="font-serif text-[42px] font-bold leading-[1.05] tracking-tight text-[#241309] xl:text-[52px]">
                Forgot Your
                <span className="block text-saffron">Password?</span>
              </h2>
              <p className="mt-3 max-w-sm text-[14.5px] leading-relaxed text-[#3D2E25] xl:text-[15.5px]">
                No worries. Enter your registered email address and we&apos;ll send you a link to reset your password.
              </p>
              <span
                aria-hidden="true"
                className="mt-4 block h-[3.5px] w-14 rounded-full bg-saffron"
              />
            </div>

            <div className="max-w-[290px] xl:max-w-[355px]">
              <BiryaniCreamArtwork className="w-full" />
            </div>
          </div>

          {/* Right Elevated Card (Open on mobile matching reference) */}
          <div className="mx-auto w-full max-w-[440px] lg:col-span-7 lg:max-w-[580px] lg:justify-self-center">
            <AuthTransitionContainer stepKey={status === "confirmed" ? "confirmed" : "request"}>
              <section className="lg:rounded-[28px] lg:border lg:border-[#EFE1D2] lg:bg-[#FFFCF8]/96 lg:px-10 lg:py-8 lg:shadow-[0_20px_54px_rgba(36,19,9,0.09)]">
                {/* Mobile padlock emblem matching reference */}
                <div
                  aria-hidden="true"
                  className="relative mx-auto mb-5 flex h-[84px] w-[140px] items-center justify-center lg:hidden"
                >
                  <span className="h-[70px] w-[128px] -rotate-6 rounded-[42%_58%_52%_48%/54%_46%_54%_46%] bg-[#FCE9D5]" />
                  <Lock
                    className="absolute h-12 w-12 text-[#D94F04]"
                    strokeWidth={2.2}
                  />
                  <svg
                    viewBox="0 0 28 28"
                    fill="none"
                    className="absolute right-3 top-0 h-7 w-7 text-[#D94F04]"
                  >
                    <path d="M6 12L10 4" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
                    <path d="M13 18L22 12" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
                  </svg>
                </div>

                {/* Desktop mail badge */}
                <div className="mx-auto mb-5 hidden h-16 w-16 items-center justify-center rounded-2xl bg-[#FFF0E0] text-saffron lg:flex">
                  <Mail className="h-8 w-8" strokeWidth={1.8} aria-hidden="true" />
                </div>

                <div className="text-center">
                  <h1 className="font-serif text-[32px] font-bold leading-tight tracking-tight text-[#241309] outline-none sm:text-[36px]">
                    <span className="lg:hidden">Forgot Password?</span>
                    <span className="hidden lg:inline">Reset Your Password</span>
                  </h1>
                  <p className="mx-auto mt-2 max-w-[330px] text-[15px] leading-snug text-[#4E433A] lg:max-w-sm lg:text-sm">
                    <span className="lg:hidden">
                      Enter your registered email and we&apos;ll send you a link to reset your password.
                    </span>
                    <span className="hidden lg:inline">
                      Enter your email address to receive a password reset link.
                    </span>
                  </p>
                </div>

                <form onSubmit={handleSubmit} className="mx-auto mt-6 max-w-md space-y-4">
                  <div>
                    <label htmlFor={emailId} className="sr-only">
                      Email address
                    </label>
                    <div className="relative">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#2E2219]"
                      >
                        <Mail className="h-[19px] w-[19px]" strokeWidth={1.7} />
                      </span>
                      <input
                        id={emailId}
                        name="email"
                        type="email"
                        required
                        autoComplete="email"
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        placeholder="Enter your registered email"
                        value={email}
                        aria-invalid={error ? true : false}
                        aria-describedby={error ? errorId : undefined}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (error) {
                            setError("");
                            setStatus("idle");
                          }
                        }}
                        className={`min-h-[50px] w-full rounded-[12px] border bg-[#FFFCF8] pl-12 pr-4 text-base sm:text-sm text-[#241309] outline-none transition placeholder:text-[#574E45] focus:bg-white focus:ring-2 ${
                          error
                            ? "border-[#dc2626] focus:border-[#dc2626] focus:ring-[#dc2626]/15"
                            : "border-[#B8AEA4] focus:border-saffron focus:ring-saffron/15"
                        }`}
                      />
                    </div>
                  </div>

                  {error && (
                    <AuthStatusMessage id={errorId} tone="error">
                      {error}
                    </AuthStatusMessage>
                  )}

                  <AuthButton
                    type="submit"
                    loading={status === "submitting"}
                    loadingLabel="Sending reset link…"
                    disabled={cooldown.isCoolingDown}
                    className="min-h-[50px] text-[15px]"
                  >
                    {cooldown.isCoolingDown
                      ? `Send Reset Link (${cooldown.remaining}s)`
                      : "Send Reset Link"}
                  </AuthButton>
                </form>

                {/* Mobile subtle privacy note before submit */}
                {status !== "confirmed" && (
                  <div className="mx-auto mt-5 flex max-w-md items-center gap-4 rounded-2xl border border-[#F3DFCA] bg-[#FFF0DF] px-4 py-3.5 text-left lg:hidden">
                    <span className="flex shrink-0 items-center self-stretch border-r border-[#E6D4C2] pr-4 text-[#D94F04]">
                      <Info className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
                    </span>
                    <p className="text-[13px] leading-snug text-[#241309]">
                      {AUTH_MESSAGES.resetEmailRequested}
                    </p>
                  </div>
                )}

                {/* Confirmed state (enumeration-safe & explicitly notes no password changed yet) */}
                {status === "confirmed" && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="mx-auto mt-5 flex max-w-md items-center gap-3.5 rounded-2xl border border-[#C7E5CF] bg-[#EEF8F0] p-4 text-left"
                  >
                    <CheckCircle2 className="h-6 w-6 shrink-0 text-[#2E7D32]" aria-hidden="true" />
                    <span aria-hidden="true" className="h-9 w-px shrink-0 bg-[#B6DFC1]" />
                    <div className="text-[12.5px] leading-relaxed text-[#14532D]">
                      <p className="font-semibold">{AUTH_MESSAGES.resetEmailRequested}</p>
                      <p className="mt-0.5 text-xs text-[#166534]">
                        No password has been changed yet.
                      </p>
                    </div>
                  </div>
                )}

                <div className="mx-auto mt-6 flex max-w-md items-center gap-3">
                  <span aria-hidden="true" className="hidden h-px flex-1 bg-[#E5D6C6] lg:block" />
                  <Link
                    href={buildAuthHref("/login", safeNext)}
                    className="mx-auto inline-flex items-center gap-1.5 text-[14.5px] font-bold text-[#C2410C] hover:underline lg:mx-0 lg:text-sm"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Back to Sign In
                  </Link>
                  <span aria-hidden="true" className="hidden h-px flex-1 bg-[#E5D6C6] lg:block" />
                </div>
              </section>
            </AuthTransitionContainer>
          </div>
        </div>
      </main>

      {/* Mobile & Tablet Orange Bottom Wave (Desktop uses forgot-desktop-bg.webp sketch!) */}
      <OrangeBottomWave className="lg:hidden" />
    </div>
  );
}
