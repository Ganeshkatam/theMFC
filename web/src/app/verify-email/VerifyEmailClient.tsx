"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  MailQuestion,
  MailX,
  RefreshCw,
} from "lucide-react";
import { AuthShell, type AuthStepItem } from "@/components/auth/AuthShell";
import { AuthAlert } from "@/components/auth/AuthFields";
import { AUTH_MESSAGES } from "@/lib/authMessages";
import { getPublicApiBase } from "@/lib/env";
import { buildAuthHref, sanitizeNextPath } from "@/lib/safeRedirect";

type VerifyState = "verifying" | "verified" | "expired" | "invalid" | "missing";

const PENDING_EMAIL_KEY = "mfc_pending_verify_email";

// Module-level deduplication prevents React StrictMode double-mounts from
// consuming a single-use verification link twice during local development.
const inFlightVerifications = new Map<string, Promise<{ ok: boolean; error?: string }>>();

function verifyOnce(linkCode: string): Promise<{ ok: boolean; error?: string }> {
  const existing = inFlightVerifications.get(linkCode);
  if (existing) return existing;

  const request = fetch(`${getPublicApiBase()}/customer/auth/verify-email`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: linkCode }),
    cache: "no-store",
  })
    .then(async (res) => {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      return res.ok ? { ok: true } : { ok: false, error: data.error };
    })
    .catch(() => ({
      ok: false,
      error: AUTH_MESSAGES.networkFailure,
    }))
    .finally(() => {
      window.setTimeout(() => inFlightVerifications.delete(linkCode), 1500);
    });

  inFlightVerifications.set(linkCode, request);
  return request;
}

export function VerifyEmailClient({
  token,
  nextPath = "",
}: {
  token: string;
  nextPath?: string;
}) {
  const safeNext = sanitizeNextPath(nextPath);
  const emailId = useId();
  const startedRef = useRef<string | null>(null);
  const resendInFlightRef = useRef(false);

  const [state, setState] = useState<VerifyState>(token ? "verifying" : "missing");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [resendDone, setResendDone] = useState(false);
  const [resendMsg, setResendMsg] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  // Prefill email smoothly from registration or login recovery (AUTH-008)
  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(PENDING_EMAIL_KEY);
      if (saved) setEmail(saved);
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    if (startedRef.current === token) return;
    startedRef.current = token;
    let cancelled = false;

    void verifyOnce(token).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        try {
          window.sessionStorage.removeItem(PENDING_EMAIL_KEY);
        } catch {
          // Ignore storage restrictions
        }
        setState("verified");
        setMessage(AUTH_MESSAGES.verificationSuccess);
        return;
      }

      const raw = (result.error || "").toLowerCase();
      if (raw.includes("unable to connect")) {
        setState("invalid");
        setMessage(AUTH_MESSAGES.networkFailure);
      } else if (raw.includes("expired")) {
        setState("expired");
        setMessage(AUTH_MESSAGES.verificationExpired);
      } else {
        setState("invalid");
        setMessage(result.error || AUTH_MESSAGES.verificationInvalid);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!clean || resendInFlightRef.current) return;
    resendInFlightRef.current = true;
    setSending(true);
    setResendMsg(null);
    setResendDone(false);
    try {
      window.sessionStorage.setItem(PENDING_EMAIL_KEY, clean);
    } catch {
      // Ignore storage restrictions
    }
    try {
      const res = await fetch(`${getPublicApiBase()}/customer/auth/resend-verification`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: clean }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
        emailSent?: boolean;
      };
      if (res.ok && data.emailSent !== false) {
        setResendDone(true);
        setResendMsg({
          tone: "success",
          text: AUTH_MESSAGES.verificationEmailSent,
        });
      } else {
        setResendMsg({
          tone: "error",
          text: data.error || AUTH_MESSAGES.verificationEmailFailed,
        });
      }
    } catch {
      setResendMsg({
        tone: "error",
        text: AUTH_MESSAGES.networkFailure,
      });
    } finally {
      resendInFlightRef.current = false;
      setSending(false);
    }
  };

  const steps: AuthStepItem[] =
    state === "verified"
      ? [
          { label: "Details", state: "done" },
          { label: "Verified", state: "done" },
          { label: "Sign In", state: "current" },
        ]
      : [
          { label: "Details", state: "done" },
          { label: "Verify Email", state: "current" },
          { label: "Sign In", state: "upcoming" },
        ];

  const title =
    state === "verified"
      ? "Email verified"
      : state === "verifying"
        ? "Verifying your email"
        : state === "expired"
          ? "Link expired"
          : state === "invalid"
            ? "Couldn't verify link"
            : "Verify your email";

  const subtitle =
    state === "verified"
      ? AUTH_MESSAGES.verificationSuccess
      : state === "verifying"
        ? "Please wait just a moment while we verify your link."
        : "Request a fresh verification link anytime.";

  return (
    <AuthShell
      stepKey={`verify-${state}`}
      steps={steps}
      eyebrow="Email Verification"
      title={title}
      subtitle={subtitle}
      panelTitle="Keeping your MFC account safe."
      panelSubtitle="Verifying your email helps make sure order updates and table bookings reach the right inbox."
    >
      {state === "verifying" && (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col items-center rounded-2xl border border-[#EFE3D7] bg-[#FFF9F3] px-5 py-8 text-center"
        >
          <Loader2 className="h-9 w-9 animate-spin text-saffron" aria-hidden="true" />
          <p className="mt-3 text-sm font-bold text-charcoal">Checking your link…</p>
          <p className="mt-1 text-xs text-grey">This usually takes just a second.</p>
          <div className="mt-5 h-1.5 w-full max-w-[200px] overflow-hidden rounded-full bg-[#EFE3D7]">
            <div className="h-full w-2/3 animate-pulse rounded-full bg-saffron" />
          </div>
        </div>
      )}

      {state === "verified" && (
        <div className="space-y-4">
          <div className="flex flex-col items-center rounded-2xl border border-[#C4E4CE] bg-[#EDF8F1] px-5 py-7 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#15803d]/15 text-[#15803d]">
              <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-bold text-[#14532D]">You&apos;re all set!</p>
            <p className="mt-1 text-xs leading-relaxed text-[#166534]">{message}</p>
          </div>

          <Link
            href={buildAuthHref("/login", safeNext)}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-saffron px-5 text-sm font-bold text-white shadow-xs transition hover:bg-saffron-deep"
          >
            Continue to Sign In
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      )}

      {(state === "expired" || state === "invalid" || state === "missing") && (
        <div className="space-y-5">
          <div
            className={`flex flex-col items-center rounded-2xl border px-5 py-6 text-center ${
              state === "expired"
                ? "border-[#F3D7B3] bg-[#FFF5E8]"
                : state === "invalid"
                  ? "border-[#F3C8CD] bg-[#FCECED]"
                  : "border-[#EFE3D7] bg-[#FFF9F3]"
            }`}
          >
            <span
              className={`flex h-12 w-12 items-center justify-center rounded-full ${
                state === "expired"
                  ? "bg-saffron/15 text-[#9e5705]"
                  : state === "invalid"
                    ? "bg-[#dc2626]/12 text-[#b81429]"
                    : "bg-saffron/15 text-saffron"
              }`}
            >
              {state === "expired" ? (
                <Clock className="h-6 w-6" aria-hidden="true" />
              ) : state === "invalid" ? (
                <MailX className="h-6 w-6" aria-hidden="true" />
              ) : (
                <MailQuestion className="h-6 w-6" aria-hidden="true" />
              )}
            </span>
            <p className="mt-3 text-sm font-bold text-charcoal">
              {state === "expired"
                ? "This link is no longer active"
                : state === "invalid"
                  ? "We couldn't verify this link"
                  : "Need a verification link?"}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#5C4940]">
              {state === "missing"
                ? "Enter your email below and we'll send you a fresh verification link."
                : message}
            </p>
          </div>

          <form onSubmit={handleResend} className="space-y-3 border-t border-[#EFE3D7] pt-4">
            <div>
              <label htmlFor={emailId} className="mb-1.5 block text-xs font-bold text-charcoal">
                Email Address
              </label>
              <input
                id={emailId}
                name="email"
                type="email"
                required
                autoComplete="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (resendMsg) setResendMsg(null);
                }}
                placeholder="you@example.com"
                className="min-h-[46px] w-full rounded-xl border border-[#E6D5C5] bg-[#FFFDF9] px-3.5 text-sm text-charcoal outline-none transition placeholder:text-grey/70 focus:border-saffron focus:bg-white focus:ring-2 focus:ring-saffron/15"
              />
            </div>

            {resendMsg && (
              <AuthAlert tone={resendMsg.tone}>{resendMsg.text}</AuthAlert>
            )}

            <button
              type="submit"
              disabled={sending}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-saffron px-5 text-sm font-bold text-white shadow-xs transition hover:bg-saffron-deep disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${sending ? "animate-spin" : ""}`} aria-hidden="true" />
              {sending
                ? "Sending email…"
                : resendDone
                  ? "Resend Verification Link"
                  : "Send Verification Email"}
            </button>
          </form>

          <div className="border-t border-[#EFE3D7] pt-4 text-center text-xs text-grey">
            <Link
              href={buildAuthHref("/login", safeNext)}
              className="font-bold text-saffron hover:underline"
            >
              Back to Sign In
            </Link>
            <span className="mx-1.5 text-[#DFCBB8]">·</span>
            <Link
              href={buildAuthHref("/register", safeNext)}
              className="font-semibold text-charcoal hover:text-saffron hover:underline"
            >
              Change email
            </Link>
          </div>
        </div>
      )}
    </AuthShell>
  );
}
