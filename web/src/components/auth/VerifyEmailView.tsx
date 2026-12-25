"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  CloudOff,
  MailQuestion,
  MailX,
  RefreshCw,
} from "lucide-react";
import {
  AuthButton,
  AuthLoadingIndicator,
  AuthStatusMessage,
  AuthTextField,
  AuthTransitionContainer,
  MfcBrandMark,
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

const RAIL_COLORS: Record<VerifyStatus, string> = {
  verifying: "bg-saffron",
  verified: "bg-[#15803d]",
  expired: "bg-[#d97706]",
  invalid: "bg-[#dc2626]",
  missing: "bg-[#18181b]",
  unavailable: "bg-[#475569]",
};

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

  const runVerification = useCallback(
    async (rawToken: string, force = false) => {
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
    },
    []
  );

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

  const showResendRecovery =
    status === "expired" || status === "invalid" || status === "missing";

  return (
    <div
      data-auth-composition="verify-status-stage"
      className="flex min-h-screen flex-col bg-[#F5F1EB]"
    >
      {/* Minimal centered utility bar */}
      <header className="px-4 py-5 sm:px-8">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <MfcBrandMark tone="light" compact />
          <Link
            href="/"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#DCD3C7] bg-white px-4 text-xs font-semibold text-charcoal transition hover:border-saffron hover:text-saffron"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Home
          </Link>
        </div>
      </header>

      {/* Large tactile status ticket/poster */}
      <main className="mx-auto flex w-full max-w-2xl flex-1 items-center px-4 pb-14 pt-4 sm:px-6">
        <AuthTransitionContainer stepKey={`verify-${status}`} className="w-full">
          <article className="overflow-hidden rounded-[28px] border border-[#E2D8CB] bg-white shadow-[0_22px_60px_rgba(24,24,27,0.08)]">
            {/* Bold status-colored top rail */}
            <div className={`h-2.5 w-full ${RAIL_COLORS[status]}`} aria-hidden="true" />

            {/* STATE 1: Verifying */}
            {status === "verifying" && (
              <div className="px-6 py-12 text-center sm:px-12 sm:py-16">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-saffron">
                  Email Verification
                </p>
                <h1 className="mt-2 font-serif text-3xl font-bold text-charcoal outline-none sm:text-4xl">
                  Verifying your email
                </h1>
                <AuthLoadingIndicator
                  title="Checking your verification link…"
                  subtitle="Hold on just a moment while we confirm your address."
                />
              </div>
            )}

            {/* STATE 2: Verified */}
            {status === "verified" && (
              <div>
                <div className="bg-[#0F5132] px-6 py-10 text-center text-white sm:px-12 sm:py-12">
                  <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white/15 text-[#86EFAC]">
                    <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
                  </span>
                  <p className="mt-4 text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#86EFAC]">
                    Confirmed
                  </p>
                  <h1 className="mt-2 font-serif text-3xl font-bold outline-none sm:text-4xl">
                    Email verified
                  </h1>
                  <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-white/85">
                    {AUTH_MESSAGES.verificationSuccess}
                  </p>
                </div>
                <div className="px-6 py-8 text-center sm:px-12">
                  <Link
                    href={buildAuthHref("/login", safeNext)}
                    className="inline-flex min-h-[50px] w-full max-w-sm items-center justify-center gap-2 rounded-xl bg-saffron px-6 text-sm font-bold text-white shadow-[0_6px_18px_rgba(234,88,12,0.24)] transition hover:bg-saffron-deep"
                  >
                    Continue to Sign In
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <p className="mt-4 text-xs text-grey">
                    Your account is now ready for ordering, live tracking, and table bookings.
                  </p>
                </div>
              </div>
            )}

            {/* STATE 3: Service Unavailable */}
            {status === "unavailable" && (
              <div className="px-6 py-10 text-center sm:px-12 sm:py-12">
                <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#F1F5F9] text-[#475569]">
                  <CloudOff className="h-8 w-8" aria-hidden="true" />
                </span>
                <p className="mt-4 text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#475569]">
                  Temporary Issue
                </p>
                <h1 className="mt-2 font-serif text-3xl font-bold text-charcoal outline-none sm:text-4xl">
                  Service unavailable
                </h1>
                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-grey">
                  {message || AUTH_MESSAGES.verificationUnavailable}
                </p>
                <div className="mx-auto mt-7 flex max-w-sm flex-col gap-3">
                  <AuthButton onClick={() => void runVerification(token, true)}>
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    Retry Verification
                  </AuthButton>
                  <Link
                    href={buildAuthHref("/login", safeNext)}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl text-xs font-bold text-grey transition hover:text-saffron"
                  >
                    Back to Sign In
                  </Link>
                </div>
              </div>
            )}

            {/* STATES 4, 5, 6: Expired / Invalid / Missing -> Split Poster + Resend */}
            {showResendRecovery && (
              <div className="grid grid-cols-1 md:grid-cols-12">
                <div
                  className={`flex flex-col justify-between p-6 sm:p-8 md:col-span-5 ${
                    status === "expired"
                      ? "bg-[#FFF5E4]"
                      : status === "invalid"
                        ? "bg-[#FDF0F2]"
                        : "bg-[#F8F5F0]"
                  }`}
                >
                  <div>
                    <span
                      className={`inline-flex h-14 w-14 items-center justify-center rounded-2xl ${
                        status === "expired"
                          ? "bg-[#d97706]/15 text-[#b45309]"
                          : status === "invalid"
                            ? "bg-[#dc2626]/12 text-[#b81429]"
                            : "bg-[#18181b]/10 text-charcoal"
                      }`}
                    >
                      {status === "expired" ? (
                        <Clock className="h-7 w-7" aria-hidden="true" />
                      ) : status === "invalid" ? (
                        <MailX className="h-7 w-7" aria-hidden="true" />
                      ) : (
                        <MailQuestion className="h-7 w-7" aria-hidden="true" />
                      )}
                    </span>

                    <p className="mt-5 text-[11px] font-extrabold uppercase tracking-[0.18em] text-grey">
                      {status === "expired"
                        ? "Link Expired"
                        : status === "invalid"
                          ? "Invalid Link"
                          : "Verification"}
                    </p>
                    <h1 className="mt-1.5 font-serif text-3xl font-bold leading-tight text-charcoal outline-none">
                      {status === "expired"
                        ? "Link expired"
                        : status === "invalid"
                          ? "Invalid link"
                          : "Verify your email"}
                    </h1>
                    <p className="mt-2.5 text-sm leading-relaxed text-[#574E45]">
                      {status === "missing"
                        ? "Enter the email address you registered with to receive a fresh verification link."
                        : message}
                    </p>
                  </div>

                  {savedEmail && (
                    <div className="mt-6 rounded-xl border border-black/8 bg-white/70 px-3.5 py-2.5">
                      <p className="text-[11px] font-semibold text-grey">Last used email</p>
                      <p className="mt-0.5 break-all text-xs font-bold text-charcoal">
                        {savedEmail}
                      </p>
                    </div>
                  )}
                </div>

                <div className="p-6 sm:p-8 md:col-span-7">
                  <h2 className="text-base font-bold text-charcoal">
                    {resending ? "Sending a new link…" : "Request a new verification link"}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-grey">
                    We&apos;ll send a single-use link to confirm your account safely.
                  </p>

                  <form onSubmit={handleResend} className="mt-5 space-y-4">
                    <AuthTextField
                      id={emailId}
                      name="email"
                      label="Email Address"
                      type="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      value={email}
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

                    <AuthButton
                      type="submit"
                      loading={resending}
                      loadingLabel="Sending verification email…"
                      disabled={cooldown.isCoolingDown}
                    >
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                      {cooldown.isCoolingDown
                        ? `Resend available in ${cooldown.remaining}s`
                        : "Send Verification Link"}
                    </AuthButton>
                  </form>

                  <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[#EAE0D4] pt-4 text-xs">
                    <Link
                      href={buildAuthHref("/login", safeNext)}
                      className="font-bold text-saffron hover:underline"
                    >
                      Back to Sign In
                    </Link>
                    <Link
                      href={buildAuthHref("/register", safeNext)}
                      className="font-semibold text-grey hover:text-charcoal hover:underline"
                    >
                      Change email / Register
                    </Link>
                  </div>
                </div>
              </div>
            )}
          </article>
        </AuthTransitionContainer>
      </main>
    </div>
  );
}
