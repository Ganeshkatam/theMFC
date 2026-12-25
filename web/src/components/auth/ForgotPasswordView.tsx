"use client";

import React, { useId, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, ArrowRight, MailCheck, RefreshCw } from "lucide-react";
import {
  AuthButton,
  AuthStatusMessage,
  AuthTextField,
  AuthTransitionContainer,
  MfcBrandMark,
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
      className="relative flex min-h-screen flex-col overflow-hidden bg-[#FFFCF8]"
    >
      {/* Subtle architectural line-art watermark anchored along bottom edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 h-44 opacity-[0.12] sm:h-56"
      >
        <Image
          src="/images/categories-fort-sketch.webp"
          alt=""
          fill
          sizes="100vw"
          className="object-contain object-bottom"
        />
      </div>

      {/* Minimal Centered Masthead */}
      <header className="relative z-10 flex items-center justify-between px-5 py-6 sm:px-10">
        <MfcBrandMark tone="light" compact />
        <Link
          href={buildAuthHref("/login", safeNext)}
          className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-bold text-charcoal transition hover:text-saffron"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Sign In
        </Link>
      </header>

      {/* Open-canvas single-focus recovery column (NO card box, NO split screen) */}
      <main className="relative z-10 mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-5 pb-28 pt-6 sm:px-6">
        <AuthTransitionContainer stepKey={status === "confirmed" ? "confirmed" : "request"}>
          {status === "confirmed" ? (
            <div className="space-y-6 text-center">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-[#C4E4CE] bg-[#EDF8F1] text-[#15803d]">
                <MailCheck className="h-8 w-8" aria-hidden="true" />
              </span>

              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#15803d]">
                  Request Received
                </p>
                <h1 className="mt-2 font-serif text-3xl font-bold leading-tight text-charcoal outline-none sm:text-4xl">
                  Check your inbox
                </h1>
                <p className="mt-3 text-sm leading-relaxed text-[#4E463F]">
                  {AUTH_MESSAGES.resetEmailRequested}
                </p>
                <p className="mt-2 text-xs text-grey">
                  No password has been changed yet. Open the link from your email to choose a new password.
                </p>
              </div>

              <div className="mx-auto flex max-w-xs flex-col gap-3 pt-2">
                <Link
                  href={buildAuthHref("/login", safeNext)}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-saffron px-6 text-sm font-bold text-white shadow-[0_6px_18px_rgba(234,88,12,0.22)] transition hover:bg-saffron-deep"
                >
                  Back to Sign In
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>

                <AuthButton
                  variant="outline"
                  disabled={cooldown.isCoolingDown}
                  onClick={() => {
                    setStatus("idle");
                    setError("");
                  }}
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  {cooldown.isCoolingDown
                    ? `Try again in ${cooldown.remaining}s`
                    : "Try a different email"}
                </AuthButton>
              </div>
            </div>
          ) : (
            <div className="space-y-7">
              <div>
                <span aria-hidden="true" className="block h-[3px] w-10 rounded-full bg-saffron" />
                <p className="mt-4 text-[11px] font-extrabold uppercase tracking-[0.2em] text-saffron">
                  Account Recovery
                </p>
                <h1 className="mt-2 font-serif text-[34px] font-bold leading-[1.1] tracking-tight text-charcoal outline-none sm:text-[42px]">
                  Forgot your password?
                </h1>
                <p className="mt-3 text-sm leading-relaxed text-[#574E45]">
                  Enter the email address linked to your MFC account. We&apos;ll send you a single-use link so you can choose a new password safely.
                </p>
              </div>

              {/* Minimal 3-step explainer strip */}
              <ol className="grid grid-cols-3 gap-3 border-y border-[#EAE0D4] py-4 text-xs">
                <li>
                  <span className="font-bold text-saffron">01</span>
                  <p className="mt-0.5 font-semibold text-charcoal">Enter email</p>
                </li>
                <li>
                  <span className="font-bold text-saffron">02</span>
                  <p className="mt-0.5 font-semibold text-charcoal">Open link</p>
                </li>
                <li>
                  <span className="font-bold text-saffron">03</span>
                  <p className="mt-0.5 font-semibold text-charcoal">New password</p>
                </li>
              </ol>

              <form onSubmit={handleSubmit} className="space-y-5">
                <AuthTextField
                  id={emailId}
                  name="email"
                  label="Email Address"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  tone="clean"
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
                  variant="dark"
                  loading={status === "submitting"}
                  loadingLabel="Sending reset link…"
                  disabled={cooldown.isCoolingDown}
                >
                  <span>Send Reset Link</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </AuthButton>
              </form>

              <p className="text-xs text-grey">
                Remembered your password?{" "}
                <Link
                  href={buildAuthHref("/login", safeNext)}
                  className="font-bold text-saffron hover:underline"
                >
                  Return to Sign In
                </Link>
              </p>
            </div>
          )}
        </AuthTransitionContainer>
      </main>
    </div>
  );
}
