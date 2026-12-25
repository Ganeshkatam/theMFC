"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  CloudOff,
  Mail,
  MailX,
  MousePointerClick,
  Pencil,
  RefreshCw,
} from "lucide-react";
import {
  BuildingSketch,
  EnvelopeArtwork,
  MfcWordmark,
  OrangeBottomWave,
  ScallopedCheckBadge,
} from "@/components/auth/AuthArtwork";
import {
  AuthButton,
  AuthLoadingIndicator,
  AuthStatusMessage,
  AuthTextField,
  AuthTransitionContainer,
  useCooldown,
} from "@/components/auth/primitives";
import {
  AUTH_MESSAGES,
  clearPendingVerifyEmail,
  readPendingVerifyEmail,
  savePendingVerifyEmail,
} from "@/lib/authMessages";
import { getPublicApiBase } from "@/lib/env";
import { buildAuthHref, sanitizeNextPath } from "@/lib/safeRedirect";

export type VerifyStatus =
  | "verifying"
  | "verified"
  | "expired"
  | "invalid"
  | "missing"
  | "unavailable";

interface VerifyResult {
  kind: "verified" | "expired" | "invalid" | "unavailable";
  message: string;
}

// Module-level deduplication ensures React Strict Mode double-mounts never
// consume a single-use verification token twice.
const inFlightVerifications = new Map<string, Promise<VerifyResult>>();

function verifyTokenOnce(rawToken: string): Promise<VerifyResult> {
  const existing = inFlightVerifications.get(rawToken);
  if (existing) return existing;

  const promise = fetch(`${getPublicApiBase()}/customer/auth/verify-email`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: rawToken }),
    cache: "no-store",
  })
    .then(async (res): Promise<VerifyResult> => {
      if (res.ok) {
        return { kind: "verified", message: AUTH_MESSAGES.verificationSuccess };
      }
      if (res.status >= 500 || res.status === 429) {
        return {
          kind: "unavailable",
          message: AUTH_MESSAGES.verificationUnavailable,
        };
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      const raw = (data.error || "").toLowerCase();
      if (raw.includes("expired")) {
        return { kind: "expired", message: AUTH_MESSAGES.verificationExpired };
      }
      return {
        kind: "invalid",
        message: data.error || AUTH_MESSAGES.verificationInvalid,
      };
    })
    .catch((): VerifyResult => ({
      kind: "unavailable",
      message: AUTH_MESSAGES.verificationUnavailable,
    }))
    .finally(() => {
      window.setTimeout(() => inFlightVerifications.delete(rawToken), 1500);
    });

  inFlightVerifications.set(rawToken, promise);
  return promise;
}

export function VerifyEmailView({
  token,
  nextPath = "",
}: {
  token: string;
  nextPath?: string;
}) {
  const safeNext = sanitizeNextPath(nextPath);
  const emailId = useId();
  const startedTokenRef = useRef<string | null>(null);
  const resendInFlightRef = useRef(false);
  const cooldown = useCooldown(0);

  const [status, setStatus] = useState<VerifyStatus>(token ? "verifying" : "missing");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [savedEmail, setSavedEmail] = useState("");
  const [resending, setResending] = useState(false);
  const [resendNotice, setResendNotice] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    const stored = readPendingVerifyEmail();
    if (stored) {
      setSavedEmail(stored);
      setEmail(stored);
    }
  }, []);

  const runVerification = useCallback(async (rawToken: string, force = false) => {
    if (!rawToken) return;
    if (force) inFlightVerifications.delete(rawToken);
    setStatus("verifying");
    setMessage("");
    const result = await verifyTokenOnce(rawToken);
    if (result.kind === "verified") {
      clearPendingVerifyEmail();
    }
    setStatus(result.kind);
    setMessage(result.message);
  }, []);

  useEffect(() => {
    if (!token) return;
    if (startedTokenRef.current === token) return;
    startedTokenRef.current = token;
    let cancelled = false;
    setStatus("verifying");
    void verifyTokenOnce(token).then((result) => {
      if (cancelled) return;
      if (result.kind === "verified") {
        clearPendingVerifyEmail();
      }
      setStatus(result.kind);
      setMessage(result.message);
    });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!clean || resendInFlightRef.current || cooldown.isCoolingDown) return;
    resendInFlightRef.current = true;
    setResending(true);
    setResendNotice(null);
    savePendingVerifyEmail(clean);
    setSavedEmail(clean);
    try {
      const res = await fetch(`${getPublicApiBase()}/customer/auth/resend-verification`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: clean }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        emailSent?: boolean;
      };
      if (res.ok && data.emailSent !== false) {
        cooldown.start(30);
        setResendNotice({
          tone: "success",
          text: AUTH_MESSAGES.verificationEmailSent,
        });
      } else {
        setResendNotice({
          tone: "error",
          text: data.error || AUTH_MESSAGES.verificationEmailFailed,
        });
      }
    } catch {
      setResendNotice({
        tone: "error",
        text: AUTH_MESSAGES.networkFailure,
      });
    } finally {
      resendInFlightRef.current = false;
      setResending(false);
    }
  };

  return (
    <div
      data-auth-composition="verify-status-stage"
      className="flex min-h-screen flex-col justify-between bg-[#FFF8F0]"
    >
      {/* Centered MFC Brand Header */}
      <header className="relative flex items-center justify-center px-5 pt-7 sm:pt-9">
        <Link
          href={buildAuthHref("/login", safeNext)}
          aria-label="Back to Sign In"
          className="absolute left-4 top-7 flex h-10 w-10 items-center justify-center rounded-full text-charcoal transition hover:bg-black/5 lg:hidden"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </Link>
        <MfcWordmark tone="light" centered compact />
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center px-5 py-6 sm:px-8">
        <AuthTransitionContainer stepKey={`verify-${status}`} className="w-full">
          {/* STATE 1: Verifying */}
          {status === "verifying" && (
            <div className="mx-auto max-w-lg text-center">
              <EnvelopeArtwork className="w-44 sm:w-52" />
              <h1 className="mt-2 font-serif text-3xl font-bold text-[#241309] outline-none sm:text-4xl">
                Verifying your email
              </h1>
              <AuthLoadingIndicator
                title="Checking your verification link…"
                subtitle="Please wait just a moment while we confirm your address."
              />
            </div>
          )}

          {/* STATE 2: Email Verified! (Matches Mockup #13 cleanly across mobile & desktop) */}
          {status === "verified" && (
            <div className="mx-auto max-w-lg text-center">
              <ScallopedCheckBadge className="w-36 sm:w-44" />
              <h1 className="mt-3 font-serif text-[36px] font-bold leading-tight text-[#241309] outline-none sm:text-[46px]">
                Email Verified!
              </h1>
              <p className="mx-auto mt-2.5 max-w-md text-[15px] leading-relaxed text-[#4E433A]">
                {AUTH_MESSAGES.verificationSuccess} Your MFC account is now active.
              </p>

              <div className="mx-auto mt-7 max-w-sm">
                <Link
                  href={buildAuthHref("/login", safeNext)}
                  className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[linear-gradient(90deg,#D95E18_0%,#B83B0B_100%)] px-8 text-sm font-bold text-white shadow-[0_8px_22px_rgba(184,59,11,0.28)] transition hover:brightness-105"
                >
                  Continue to Sign In
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          )}

          {/* STATE 3: Service Unavailable */}
          {status === "unavailable" && (
            <div className="mx-auto max-w-lg text-center">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#EEF2F6] text-[#475569]">
                <CloudOff className="h-8 w-8" aria-hidden="true" />
              </span>
              <p className="mt-4 text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#475569]">
                Temporary Issue
              </p>
              <h1 className="mt-2 font-serif text-3xl font-bold text-[#241309] outline-none sm:text-4xl">
                Service unavailable
              </h1>
              <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-[#574E45]">
                {message || AUTH_MESSAGES.verificationUnavailable}
              </p>
              <div className="mx-auto mt-7 flex max-w-sm flex-col gap-3">
                <AuthButton onClick={() => void runVerification(token, true)}>
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Retry Verification
                </AuthButton>
                <Link
                  href={buildAuthHref("/login", safeNext)}
                  className="inline-flex min-h-[42px] items-center justify-center text-xs font-bold text-[#C2410C] hover:underline"
                >
                  Back to Sign In
                </Link>
              </div>
            </div>
          )}

          {/* STATES 4, 5, 6: Missing / Expired / Invalid (Matches Desktop #3 & Mobile #9) */}
          {(status === "missing" || status === "expired" || status === "invalid") && (
            <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-10">
              <div className="lg:col-span-5">
                <EnvelopeArtwork className="w-44 sm:w-56 lg:w-72" />
              </div>

              <div className="space-y-5 text-center lg:col-span-7 lg:text-left">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-semibold ${
                    status === "expired"
                      ? "border-[#F3D7B3] bg-[#FFF2DF] text-[#B45309]"
                      : status === "invalid"
                        ? "border-[#F3C8CD] bg-[#FCECED] text-[#B81429]"
                        : "border-[#F1D5B8] bg-[#FFF1E1] text-[#C2410C]"
                  }`}
                >
                  {status === "expired" ? (
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : status === "invalid" ? (
                    <MailX className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {status === "expired"
                    ? "Link Expired"
                    : status === "invalid"
                      ? "Invalid Link"
                      : "Email Verification"}
                </span>

                <div>
                  <h1 className="font-serif text-[34px] font-bold leading-[1.08] tracking-tight text-[#241309] outline-none sm:text-[44px]">
                    {status === "expired" ? (
                      <>
                        Link <span className="text-saffron">Expired</span>
                      </>
                    ) : status === "invalid" ? (
                      <>
                        Invalid <span className="text-saffron">Link</span>
                      </>
                    ) : (
                      <>
                        Verify Your <span className="block text-saffron">Email Address</span>
                      </>
                    )}
                  </h1>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#4E433A]">
                    {status === "missing"
                      ? "Enter your email address and we'll send you a fresh verification link."
                      : message}
                  </p>
                </div>

                {savedEmail && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EFE0D0] bg-white px-4 py-3 text-left shadow-xs">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF2E4] text-saffron">
                        <Mail className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-grey">
                          Destination email
                        </p>
                        <p className="break-all text-sm font-bold text-[#241309]">
                          {savedEmail}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF0D9] px-3 py-1 text-[11px] font-bold text-[#B45309]">
                      <span className="h-1.5 w-1.5 rounded-full bg-saffron" aria-hidden="true" />
                      Pending Verification
                    </span>
                  </div>
                )}

                {/* 3-Step Visual Tracker */}
                <ol className="hidden items-center justify-between gap-2 pt-1 sm:flex">
                  <li className="flex flex-col items-center gap-1.5 text-center">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-saffron text-white shadow-xs">
                      <Mail className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-bold text-[#C2410C]">Link Sent</span>
                  </li>
                  <span aria-hidden="true" className="h-px flex-1 border-t border-dashed border-[#D9C4AF]" />
                  <li className="flex flex-col items-center gap-1.5 text-center">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full border border-[#DFD2C4] bg-white text-grey">
                      <MousePointerClick className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-semibold text-[#5C4E43]">Verify Email</span>
                  </li>
                  <span aria-hidden="true" className="h-px flex-1 border-t border-dashed border-[#D9C4AF]" />
                  <li className="flex flex-col items-center gap-1.5 text-center">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full border border-[#DFD2C4] bg-white text-grey">
                      <Check className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-semibold text-[#5C4E43]">Account Active</span>
                  </li>
                </ol>

                <form onSubmit={handleResend} className="space-y-3 text-left">
                  <AuthTextField
                    id={emailId}
                    name="email"
                    label="Email Address"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    leftIcon={<Mail className="h-[18px] w-[18px]" strokeWidth={1.8} />}
                    onChange={(val) => {
                      setEmail(val);
                      if (resendNotice) setResendNotice(null);
                    }}
                  />

                  {resendNotice && (
                    <AuthStatusMessage tone={resendNotice.tone}>
                      {resendNotice.text}
                    </AuthStatusMessage>
                  )}

                  <div className="flex flex-col gap-3 sm:flex-row">
                    <AuthButton
                      type="submit"
                      loading={resending}
                      loadingLabel="Sending link…"
                      disabled={cooldown.isCoolingDown}
                      className="sm:flex-1"
                    >
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                      {cooldown.isCoolingDown
                        ? `Resend Verification Link (${cooldown.remaining}s)`
                        : "Resend Verification Link"}
                    </AuthButton>

                    <Link
                      href={buildAuthHref("/register", safeNext)}
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-[#D5C3B1] bg-white px-6 text-sm font-bold text-[#241309] transition hover:border-saffron hover:text-saffron"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                      Change Email
                    </Link>
                  </div>
                </form>

                <div className="flex items-center gap-3 pt-1">
                  <span aria-hidden="true" className="h-px flex-1 bg-[#E5D6C6]" />
                  <span className="text-xs font-medium text-grey">or</span>
                  <span aria-hidden="true" className="h-px flex-1 bg-[#E5D6C6]" />
                </div>

                <div className="text-center">
                  <Link
                    href={buildAuthHref("/login", safeNext)}
                    className="inline-flex items-center gap-1.5 text-sm font-bold text-[#C2410C] hover:underline"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Back to Sign In
                  </Link>
                </div>
              </div>
            </div>
          )}
        </AuthTransitionContainer>
      </main>

      <div>
        <BuildingSketch className="px-4 pb-1" opacityClass="opacity-45" />
        <OrangeBottomWave />
      </div>
    </div>
  );
}
