"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  MailCheck,
  MailWarning,
  RefreshCw,
} from "lucide-react";
import { useCustomerAuth } from "@/components/CustomerAuthContext";
import { AuthShell, type AuthStepItem } from "@/components/auth/AuthShell";
import { AuthAlert, PasswordField } from "@/components/auth/AuthFields";
import { AUTH_MESSAGES } from "@/lib/authMessages";
import { getPublicApiBase } from "@/lib/env";
import { buildAuthHref, sanitizeNextPath } from "@/lib/safeRedirect";

const PENDING_EMAIL_KEY = "mfc_pending_verify_email";

function savePendingVerifyEmail(email: string) {
  try {
    if (email.trim()) {
      window.sessionStorage.setItem(PENDING_EMAIL_KEY, email.trim().toLowerCase());
    }
  } catch {
    // Best-effort email prefill
  }
}

function describeReturnDestination(nextPath: string): string | null {
  if (!nextPath) return null;
  if (nextPath.startsWith("/checkout")) return "You'll go straight back to checkout after signing in.";
  if (nextPath.startsWith("/orders")) return "You'll return to your orders right after signing in.";
  if (nextPath.startsWith("/reservations")) return "You'll return to table reservations right after signing in.";
  if (nextPath.startsWith("/qr")) return "You'll return to your table menu right after signing in.";
  if (nextPath.startsWith("/cart")) return "You'll return to your bag right after signing in.";
  if (nextPath.startsWith("/account")) return "You'll open your account right after signing in.";
  return "You'll return to where you left off right after signing in.";
}

const VERIFY_STEPS: AuthStepItem[] = [
  { label: "Details", state: "done" },
  { label: "Verify Email", state: "current" },
  { label: "Sign In", state: "upcoming" },
];

const REGISTER_STEPS: AuthStepItem[] = [
  { label: "Details", state: "current" },
  { label: "Verify Email", state: "upcoming" },
  { label: "Sign In", state: "upcoming" },
];

export function CustomerAuthForm({
  mode,
  nextPath = "",
  reason,
}: {
  mode: "login" | "register";
  nextPath?: string;
  reason?: "session-expired";
}) {
  const router = useRouter();
  const { login, register } = useCustomerAuth();
  const safeNext = sanitizeNextPath(nextPath);
  const returnHint = describeReturnDestination(safeNext || "");

  const nameId = useId();
  const emailId = useId();
  const passwordId = useId();
  const errorId = useId();
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const inFlightRef = useRef(false);
  const resendInFlightRef = useRef(false);
  const shouldFocusEmailRef = useRef(false);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Dedicated states for recovery & post-registration handoff
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);
  const [emailSentOnRegister, setEmailSentOnRegister] = useState(true);
  const [resending, setResending] = useState(false);
  const [resendNotice, setResendNotice] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!registeredEmail && shouldFocusEmailRef.current) {
      shouldFocusEmailRef.current = false;
      emailInputRef.current?.focus();
    }
  }, [registeredEmail]);

  const handleResendVerification = async (targetEmail: string) => {
    const clean = targetEmail.trim().toLowerCase();
    if (!clean || resendInFlightRef.current) return;
    resendInFlightRef.current = true;
    setResending(true);
    setResendNotice(null);
    savePendingVerifyEmail(clean);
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
        setEmailSentOnRegister(true);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setError("");
    setResendNotice(null);
    setSubmitting(true);
    try {
      if (mode === "login") {
        const res = await login(email, password);
        if (!res.ok) {
          if (res.code === "EMAIL_NOT_VERIFIED") {
            const clean = email.trim().toLowerCase();
            savePendingVerifyEmail(clean);
            setUnverifiedEmail(clean);
            return;
          }
          setError(res.error || AUTH_MESSAGES.invalidCredentials);
          return;
        }
        router.replace(safeNext || "/account");
      } else {
        const clean = email.trim().toLowerCase();
        const res = await register(name, clean, password);
        if (!res.ok) {
          setError(res.error || "We couldn't create your account right now.");
          return;
        }
        savePendingVerifyEmail(clean);
        const sent = res.verificationEmailSent === true;
        setEmailSentOnRegister(sent);
        setRegisteredEmail(clean);
        setPassword("");
      }
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  // Dedicated Verification-Pending Handoff after Registration (AUTH-003)
  if (mode === "register" && registeredEmail) {
    return (
      <AuthShell
        stepKey="verification-pending"
        steps={VERIFY_STEPS}
        eyebrow="Verify Your Email"
        title="Check your inbox"
        subtitle={
          emailSentOnRegister
            ? AUTH_MESSAGES.registrationSuccess
            : AUTH_MESSAGES.registrationEmailNotSent
        }
        panelTitle="Welcome to the MFC family."
        panelSubtitle="Confirm your email address so we can keep your orders and updates safely linked to you."
      >
        <div className="space-y-4">
          <div
            className={`flex flex-col items-center rounded-2xl border p-5 text-center ${
              emailSentOnRegister
                ? "border-[#EFE3D7] bg-[#FFF9F3]"
                : "border-[#F3D7B3] bg-[#FFF5E8]"
            }`}
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-saffron/15 text-saffron">
              {emailSentOnRegister ? (
                <MailCheck className="h-6 w-6" aria-hidden="true" />
              ) : (
                <MailWarning className="h-6 w-6" aria-hidden="true" />
              )}
            </span>
            <p className="mt-3 text-sm font-bold text-charcoal">
              {emailSentOnRegister
                ? "Verification link sent to:"
                : "Verification email pending for:"}
            </p>
            <p className="mt-1 break-all text-sm font-semibold text-saffron-deep">
              {registeredEmail}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-[#5C4940]">
              {emailSentOnRegister
                ? "Open the email from MFC and tap the verification link inside. Check your spam folder if it doesn't arrive in a minute."
                : "We couldn't deliver the email automatically right now. Tap resend below to send a new link."}
            </p>
          </div>

          {resendNotice && (
            <AuthAlert tone={resendNotice.tone}>{resendNotice.text}</AuthAlert>
          )}

          <button
            type="button"
            disabled={resending}
            onClick={() => void handleResendVerification(registeredEmail)}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#E6D5C5] bg-white px-4 text-sm font-bold text-charcoal transition hover:border-saffron hover:text-saffron disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${resending ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {resending ? "Sending email…" : "Resend Verification Email"}
          </button>

          <Link
            href={buildAuthHref("/login", safeNext)}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-saffron px-5 text-sm font-bold text-white shadow-xs transition hover:bg-saffron-deep"
          >
            Go to Sign In
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>

          <button
            type="button"
            onClick={() => {
              shouldFocusEmailRef.current = true;
              setRegisteredEmail(null);
              setResendNotice(null);
              setError("");
            }}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl text-xs font-semibold text-grey transition hover:text-saffron"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Change email address
          </button>
        </div>
      </AuthShell>
    );
  }

  // Dedicated Unverified-Account Recovery State on Login (AUTH-002)
  if (mode === "login" && unverifiedEmail) {
    return (
      <AuthShell
        stepKey="unverified-recovery"
        steps={VERIFY_STEPS}
        eyebrow="Verification Required"
        title="Verify before signing in"
        subtitle={AUTH_MESSAGES.unverifiedEmail}
      >
        <div className="space-y-4">
          <div className="flex flex-col items-center rounded-2xl border border-[#F3D7B3] bg-[#FFF5E8] p-5 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-saffron/15 text-saffron">
              <MailWarning className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-bold text-charcoal">
              {AUTH_MESSAGES.unverifiedEmail}
            </p>
            <p className="mt-1 break-all text-sm font-semibold text-saffron-deep">
              {unverifiedEmail}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-[#6E4C2D]">
              Request a fresh verification link, open it in your inbox, and then continue to sign in.
            </p>
          </div>

          {resendNotice && (
            <AuthAlert tone={resendNotice.tone}>{resendNotice.text}</AuthAlert>
          )}

          <button
            type="button"
            disabled={resending}
            onClick={() => void handleResendVerification(unverifiedEmail)}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-saffron px-5 text-sm font-bold text-white shadow-xs transition hover:bg-saffron-deep disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${resending ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {resending ? "Sending link…" : "Send a New Verification Link"}
          </button>

          <button
            type="button"
            onClick={() => {
              setUnverifiedEmail(null);
              setResendNotice(null);
              setError("");
            }}
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#E6D5C5] bg-white px-4 text-sm font-semibold text-charcoal transition hover:border-saffron hover:text-saffron"
          >
            Back to Sign In
          </button>

          <p className="text-center text-xs text-grey">
            Have another email to verify?{" "}
            <Link
              href={buildAuthHref("/verify-email", safeNext)}
              className="font-semibold text-saffron hover:underline"
            >
              Open verification page
            </Link>
          </p>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      stepKey={mode === "login" ? "sign-in" : "register"}
      steps={mode === "register" ? REGISTER_STEPS : undefined}
      eyebrow="Customer Account"
      title={mode === "login" ? "Sign In" : "Create Account"}
      subtitle={
        mode === "login"
          ? "Welcome back! Sign in to track orders, save addresses, and book tables."
          : "Create your MFC account in under a minute."
      }
      panelTitle={
        mode === "login"
          ? "Fresh flavours, right where you left off."
          : "Great food starts with an easy order."
      }
      panelSubtitle={
        mode === "login"
          ? "Order freshly prepared biryanis, curries, tandoori grills, and Indo-Chinese favourites from Manikanta Food Court."
          : "Save your favourite addresses, follow every order live, and reserve family tables anytime."
      }
    >
      <div className="space-y-4">
        {mode === "login" && reason === "session-expired" && (
          <AuthAlert tone="warning">{AUTH_MESSAGES.sessionExpired}</AuthAlert>
        )}

        {mode === "login" && returnHint && (
          <AuthAlert tone="info">{returnHint}</AuthAlert>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <div>
              <label
                htmlFor={nameId}
                className="mb-1.5 block text-xs font-bold text-charcoal"
              >
                Full Name
              </label>
              <input
                id={nameId}
                name="name"
                type="text"
                required
                minLength={2}
                maxLength={120}
                autoComplete="name"
                placeholder="Your full name"
                value={name}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError("");
                }}
                className="min-h-[46px] w-full rounded-xl border border-[#E6D5C5] bg-[#FFFDF9] px-3.5 text-sm text-charcoal outline-none transition placeholder:text-grey/70 focus:border-saffron focus:bg-white focus:ring-2 focus:ring-saffron/15"
              />
            </div>
          )}

          <div>
            <label
              htmlFor={emailId}
              className="mb-1.5 block text-xs font-bold text-charcoal"
            >
              Email Address
            </label>
            <input
              ref={emailInputRef}
              id={emailId}
              name="email"
              type="email"
              required
              autoComplete="email"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="you@example.com"
              value={email}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError("");
              }}
              className="min-h-[46px] w-full rounded-xl border border-[#E6D5C5] bg-[#FFFDF9] px-3.5 text-sm text-charcoal outline-none transition placeholder:text-grey/70 focus:border-saffron focus:bg-white focus:ring-2 focus:ring-saffron/15"
            />
          </div>

          <PasswordField
            id={passwordId}
            label="Password"
            value={password}
            onChange={(val) => {
              setPassword(val);
              if (error) setError("");
            }}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            placeholder={mode === "login" ? "Enter your password" : "Create a password"}
            invalid={Boolean(error)}
            describedBy={error ? errorId : undefined}
            showStrength={mode === "register"}
            labelRight={
              mode === "login" ? (
                <Link
                  href={buildAuthHref("/reset-password", safeNext)}
                  className="text-xs font-semibold text-saffron hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                >
                  Forgot password?
                </Link>
              ) : null
            }
          />

          {error && (
            <AuthAlert id={errorId} tone="error">
              {error}
            </AuthAlert>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-saffron px-5 text-sm font-bold text-white shadow-[0_6px_18px_rgba(234,88,12,0.24)] transition hover:bg-saffron-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron disabled:opacity-60"
          >
            <span>
              {submitting
                ? mode === "login"
                  ? "Signing in…"
                  : "Creating account…"
                : mode === "login"
                  ? "Sign In"
                  : "Create Account"}
            </span>
            {!submitting && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
          </button>
        </form>

        <div className="border-t border-[#EFE3D7] pt-4 text-center text-xs text-grey">
          {mode === "login" ? (
            <p>
              New to MFC?{" "}
              <Link
                href={buildAuthHref("/register", safeNext)}
                className="font-bold text-saffron hover:underline"
              >
                Create an account
              </Link>
              <span className="mx-1.5 text-[#DFCBB8]">·</span>
              <Link
                href={buildAuthHref("/verify-email", safeNext)}
                className="font-semibold text-charcoal hover:text-saffron hover:underline"
              >
                Verify email
              </Link>
            </p>
          ) : (
            <p>
              Already have an account?{" "}
              <Link
                href={buildAuthHref("/login", safeNext)}
                className="font-bold text-saffron hover:underline"
              >
                Sign in
              </Link>
            </p>
          )}
        </div>
      </div>
    </AuthShell>
  );
}
