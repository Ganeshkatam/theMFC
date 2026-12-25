"use client";

import React, { useId, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, CheckCircle2, Mail } from "lucide-react";
import {
  BuildingSketch,
  MfcWordmark,
  OrangeBottomWave,
  PadlockEmblem,
} from "@/components/auth/AuthArtwork";
import {
  AuthButton,
  AuthStatusMessage,
  AuthTextField,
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
      className="flex min-h-screen flex-col justify-between bg-[#FFF8F0]"
    >
      {/* Top Bar */}
      <header className="relative mx-auto flex w-full max-w-6xl items-center justify-center px-5 pt-6 sm:px-8 sm:pt-8 lg:justify-start">
        <Link
          href={buildAuthHref("/login", safeNext)}
          aria-label="Back to Sign In"
          className="absolute left-4 top-6 flex h-10 w-10 items-center justify-center rounded-full text-charcoal transition hover:bg-black/5 lg:hidden"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </Link>
        <MfcWordmark tone="light" compact />
      </header>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-5 py-6 sm:px-8 lg:py-8">
        <div className="grid w-full grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
          {/* Desktop Left Heading + Full Uncropped Biryani */}
          <div className="hidden lg:col-span-5 lg:flex lg:flex-col">
            <h2 className="font-serif text-[44px] font-bold leading-[1.08] tracking-tight text-[#241309] xl:text-[50px]">
              Forgot Your
              <span className="block text-saffron">Password?</span>
            </h2>
            <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-[#4A3E35]">
              No worries. Enter your registered email address and we&apos;ll send you a link to reset your password.
            </p>
            <span aria-hidden="true" className="mt-5 block h-[3.5px] w-14 rounded-full bg-saffron" />

            <div className="mt-8">
              <Image
                src="/images/biryani.webp"
                alt="Manikanta Food Court signature biryani handi"
                width={250}
                height={250}
                priority
                className="h-auto w-56 object-contain mix-blend-multiply drop-shadow-[0_14px_24px_rgba(68,32,12,0.14)] xl:w-64"
              />
            </div>
          </div>

          {/* Right Elevated Card (Open on mobile matching Mockup #10) */}
          <div className="mx-auto w-full max-w-lg lg:col-span-7 lg:max-w-none">
            <AuthTransitionContainer stepKey={status === "confirmed" ? "confirmed" : "request"}>
              <section className="lg:rounded-[28px] lg:border lg:border-[#EFE1D2] lg:bg-[#FFFCF8] lg:p-10 lg:shadow-[0_18px_48px_rgba(36,19,9,0.08)]">
                {/* Mobile padlock emblem */}
                <div className="mb-4 lg:hidden">
                  <PadlockEmblem className="w-28" />
                </div>

                {/* Desktop mail badge */}
                <div className="mx-auto mb-5 hidden h-16 w-16 items-center justify-center rounded-2xl bg-[#FFF0E0] text-saffron lg:flex">
                  <Mail className="h-8 w-8" strokeWidth={1.8} aria-hidden="true" />
                </div>

                <div className="text-center">
                  <h1 className="font-serif text-[32px] font-bold leading-tight text-[#241309] outline-none sm:text-[36px]">
                    <span className="lg:hidden">Forgot Password?</span>
                    <span className="hidden lg:inline">Reset Your Password</span>
                  </h1>
                  <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[#574E45]">
                    Enter your registered email and we&apos;ll send you a link to reset your password.
                  </p>
                </div>

                <form onSubmit={handleSubmit} className="mx-auto mt-6 max-w-md space-y-4">
                  <AuthTextField
                    id={emailId}
                    name="email"
                    label="Email address"
                    type="email"
                    autoComplete="email"
                    placeholder="Enter your registered email"
                    value={email}
                    leftIcon={<Mail className="h-[18px] w-[18px]" strokeWidth={1.8} />}
                    describedBy={error ? errorId : undefined}
                    onChange={(val) => {
                      setEmail(val);
                      if (error) {
                        setError("");
                        setStatus("idle");
                      }
                    }}
                  />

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
                  >
                    {cooldown.isCoolingDown
                      ? `Send Reset Link (${cooldown.remaining}s)`
                      : "Send Reset Link"}
                  </AuthButton>
                </form>

                {/* Confirmation message (NEVER claims password was updated!) */}
                {status === "confirmed" && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="mx-auto mt-5 flex max-w-md items-start gap-3 rounded-2xl border border-[#C7E5CF] bg-[#EEF8F0] p-4 text-left"
                  >
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#2E7D32]" aria-hidden="true" />
                    <span aria-hidden="true" className="mt-0.5 h-8 w-px shrink-0 bg-[#B6DFC1]" />
                    <div className="text-xs leading-relaxed text-[#14532D]">
                      <p className="font-semibold">{AUTH_MESSAGES.resetEmailRequested}</p>
                      <p className="mt-0.5 text-[#166534]">
                        No password has been changed yet.
                      </p>
                    </div>
                  </div>
                )}

                <div className="mt-6 text-center">
                  <Link
                    href={buildAuthHref("/login", safeNext)}
                    className="inline-flex items-center gap-1.5 text-sm font-bold text-[#C2410C] hover:underline"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Back to Sign In
                  </Link>
                </div>
              </section>
            </AuthTransitionContainer>
          </div>
        </div>
      </main>

      <div>
        <BuildingSketch className="px-4 pb-1" opacityClass="opacity-45" />
        <OrangeBottomWave />
      </div>
    </div>
  );
}
