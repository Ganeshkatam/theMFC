"use client";

import React, { useId, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  KeyRound,
  MailCheck,
  MailX,
  RefreshCw,
} from "lucide-react";
import { AuthShell, type AuthStepItem } from "@/components/auth/AuthShell";
import { AuthAlert, PasswordField } from "@/components/auth/AuthFields";
import { AUTH_MESSAGES } from "@/lib/authMessages";
import { getPublicApiBase } from "@/lib/env";
import { buildAuthHref, sanitizeNextPath } from "@/lib/safeRedirect";

export function ResetPasswordClient({
  token,
  nextPath = "",
}: {
  token: string;
  nextPath?: string;
}) {
  const isResetStep = Boolean(token);
  const safeNext = sanitizeNextPath(nextPath);

  const emailId = useId();
  const newPasswordId = useId();
  const confirmPasswordId = useId();
  const errorId = useId();
  const inFlightRef = useRef(false);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<
    "idle" | "submitting" | "done" | "error" | "link-invalid"
  >("idle");
  const [message, setMessage] = useState("");

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlightRef.current) return;
    setMessage("");
    if (newPassword.length < 8 || newPassword.length > 128) {
      setStatus("error");
      setMessage(AUTH_MESSAGES.passwordLength);
      return;
    }
    if (newPassword !== confirmPassword) {
      setStatus("error");
      setMessage(AUTH_MESSAGES.passwordMismatch);
      return;
    }

    inFlightRef.current = true;
    setStatus("submitting");
    try {
      const res = await fetch(`${getPublicApiBase()}/customer/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.ok) {
        setStatus("done");
        setMessage(AUTH_MESSAGES.passwordUpdated);
        setNewPassword("");
        setConfirmPassword("");
      } else {
        const raw = (data.error || "").toLowerCase();
        if (raw.includes("invalid") || raw.includes("expired") || res.status === 400) {
          setStatus("link-invalid");
          setMessage(AUTH_MESSAGES.resetLinkExpired);
        } else {
          setStatus("error");
          setMessage(data.error || "Couldn't update your password right now.");
        }
      }
    } catch {
      setStatus("error");
      setMessage(AUTH_MESSAGES.networkFailure);
    } finally {
      inFlightRef.current = false;
    }
  };

  const handleRequestLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setStatus("submitting");
    setMessage("");
    try {
      const res = await fetch(`${getPublicApiBase()}/customer/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
        emailSent?: boolean;
      };
      if (res.ok && data.emailSent !== false) {
        setStatus("done");
        setMessage(AUTH_MESSAGES.resetEmailRequested);
      } else {
        setStatus("error");
        setMessage(data.error || AUTH_MESSAGES.resetEmailFailed);
      }
    } catch {
      setStatus("error");
      setMessage(AUTH_MESSAGES.networkFailure);
    } finally {
      inFlightRef.current = false;
    }
  };

  // --- Workflow A: Request a reset link (no token) ---
  if (!isResetStep) {
    if (status === "done") {
      const steps: AuthStepItem[] = [
        { label: "Request", state: "done" },
        { label: "Check Inbox", state: "current" },
        { label: "Reset", state: "upcoming" },
      ];
      return (
        <AuthShell
          stepKey="forgot-confirmed"
          steps={steps}
          eyebrow="Request Sent"
          title="Check your inbox"
          subtitle={AUTH_MESSAGES.resetEmailRequested}
          panelTitle="We'll get you back in quickly."
          panelSubtitle="Open the email from MFC and follow the link inside to set a new password."
        >
          <div className="space-y-4">
            <div className="flex flex-col items-center rounded-2xl border border-[#C4E4CE] bg-[#EDF8F1] px-5 py-6 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#15803d]/15 text-[#15803d]">
                <MailCheck className="h-6 w-6" aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-bold text-[#14532D]">Reset link requested</p>
              <p className="mt-1 text-xs leading-relaxed text-[#166534]">{message}</p>
            </div>

            <button
              type="button"
              onClick={() => {
                setStatus("idle");
                setMessage("");
              }}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#E6D5C5] bg-white px-4 text-sm font-bold text-charcoal transition hover:border-saffron hover:text-saffron"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Request Another Link
            </button>

            <Link
              href={buildAuthHref("/login", safeNext)}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-saffron px-5 text-sm font-bold text-white shadow-xs transition hover:bg-saffron-deep"
            >
              Back to Sign In
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </AuthShell>
      );
    }

    const requestSteps: AuthStepItem[] = [
      { label: "Request", state: "current" },
      { label: "Check Inbox", state: "upcoming" },
      { label: "Reset", state: "upcoming" },
    ];

    return (
      <AuthShell
        stepKey="forgot-request"
        steps={requestSteps}
        eyebrow="Forgot Password"
        title="Forgot your password?"
        subtitle="Enter your email address and we'll send you a single-use reset link."
        panelTitle="Forgot your password? No worries."
        panelSubtitle="It happens to everyone. We'll email you a quick link so you can choose a new password safely."
      >
        <form onSubmit={handleRequestLink} className="space-y-4">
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
              aria-invalid={status === "error" ? true : undefined}
              aria-describedby={status === "error" ? errorId : undefined}
              onChange={(e) => {
                setEmail(e.target.value);
                if (status === "error") {
                  setStatus("idle");
                  setMessage("");
                }
              }}
              placeholder="you@example.com"
              className="min-h-[46px] w-full rounded-xl border border-[#E6D5C5] bg-[#FFFDF9] px-3.5 text-sm text-charcoal outline-none transition placeholder:text-grey/70 focus:border-saffron focus:bg-white focus:ring-2 focus:ring-saffron/15"
            />
          </div>

          {status === "error" && message && (
            <AuthAlert id={errorId} tone="error">
              {message}
            </AuthAlert>
          )}

          <button
            type="submit"
            disabled={status === "submitting"}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-saffron px-5 text-sm font-bold text-white shadow-[0_6px_18px_rgba(234,88,12,0.24)] transition hover:bg-saffron-deep disabled:opacity-60"
          >
            <span>{status === "submitting" ? "Sending link…" : "Send Reset Link"}</span>
            {status !== "submitting" && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
          </button>

          <p className="border-t border-[#EFE3D7] pt-4 text-center text-xs text-grey">
            Remembered it?{" "}
            <Link
              href={buildAuthHref("/login", safeNext)}
              className="font-bold text-saffron hover:underline"
            >
              Back to Sign In
            </Link>
          </p>
        </form>
      </AuthShell>
    );
  }

  // --- Workflow B: Choose a new password (with link) ---
  if (status === "done") {
    const doneSteps: AuthStepItem[] = [
      { label: "Request", state: "done" },
      { label: "New Password", state: "done" },
      { label: "Updated", state: "current" },
    ];
    return (
      <AuthShell
        stepKey="reset-updated"
        steps={doneSteps}
        eyebrow="Password Updated"
        title="Password updated"
        subtitle={AUTH_MESSAGES.passwordUpdated}
        panelTitle="Welcome back to MFC."
        panelSubtitle="For your safety, all other signed-in devices have been signed out automatically."
      >
        <div className="space-y-4">
          <div className="flex flex-col items-center rounded-2xl border border-[#C4E4CE] bg-[#EDF8F1] px-5 py-7 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#15803d]/15 text-[#15803d]">
              <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-bold text-[#14532D]">Password updated</p>
            <p className="mt-1 text-xs leading-relaxed text-[#166534]">{message}</p>
            <p className="mt-2 text-[11px] text-[#166534]/90">
              Your other signed-in devices have been signed out.
            </p>
          </div>

          <Link
            href={buildAuthHref("/login", safeNext)}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-saffron px-5 text-sm font-bold text-white shadow-xs transition hover:bg-saffron-deep"
          >
            Continue to Sign In
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </AuthShell>
    );
  }

  if (status === "link-invalid") {
    const expiredSteps: AuthStepItem[] = [
      { label: "Request", state: "done" },
      { label: "Link Expired", state: "current" },
      { label: "Updated", state: "upcoming" },
    ];
    return (
      <AuthShell
        stepKey="reset-expired"
        steps={expiredSteps}
        eyebrow="Reset Password"
        title="Reset link expired"
        subtitle={AUTH_MESSAGES.resetLinkExpired}
      >
        <div className="space-y-4">
          <div className="flex flex-col items-center rounded-2xl border border-[#F3C8CD] bg-[#FCECED] px-5 py-6 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#dc2626]/12 text-[#b81429]">
              <MailX className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-bold text-[#8E1B28]">Couldn&apos;t use this link</p>
            <p className="mt-1 text-xs leading-relaxed text-[#8E1B28]">{message}</p>
          </div>

          <Link
            href={buildAuthHref("/reset-password", safeNext)}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-saffron px-5 text-sm font-bold text-white shadow-xs transition hover:bg-saffron-deep"
          >
            Request a New Reset Link
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>

          <p className="text-center text-xs text-grey">
            <Link
              href={buildAuthHref("/login", safeNext)}
              className="font-bold text-saffron hover:underline"
            >
              Back to Sign In
            </Link>
          </p>
        </div>
      </AuthShell>
    );
  }

  const passwordsMatch = confirmPassword.length > 0 && confirmPassword === newPassword;
  const resetSteps: AuthStepItem[] = [
    { label: "Request", state: "done" },
    { label: "New Password", state: "current" },
    { label: "Updated", state: "upcoming" },
  ];

  return (
    <AuthShell
      stepKey="reset-entry"
      steps={resetSteps}
      eyebrow="Reset Password"
      title="Create a new password"
      subtitle="Pick a fresh password you haven't used before."
      panelTitle="Choose a strong new password."
      panelSubtitle="Once updated, all other devices will be signed out to keep your account safe."
    >
      <form onSubmit={handleReset} className="space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full bg-[#FFF2E4] px-3 py-1 text-xs font-semibold text-saffron-deep">
          <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
          Single-use reset link ready
        </div>

        <PasswordField
          id={newPasswordId}
          label="New Password"
          value={newPassword}
          onChange={(val) => {
            setNewPassword(val);
            if (status === "error") {
              setStatus("idle");
              setMessage("");
            }
          }}
          autoComplete="new-password"
          placeholder="Enter a new password"
          showStrength
          invalid={status === "error"}
          describedBy={status === "error" ? errorId : undefined}
        />

        <div>
          <PasswordField
            id={confirmPasswordId}
            label="Confirm New Password"
            value={confirmPassword}
            onChange={(val) => {
              setConfirmPassword(val);
              if (status === "error") {
                setStatus("idle");
                setMessage("");
              }
            }}
            autoComplete="new-password"
            placeholder="Re-enter your new password"
            invalid={confirmPassword.length > 0 && !passwordsMatch}
            describedBy={status === "error" ? errorId : undefined}
          />
          {confirmPassword.length > 0 && (
            <p
              className={`mt-1.5 text-[11px] font-semibold ${
                passwordsMatch ? "text-[#15803d]" : "text-[#b81429]"
              }`}
            >
              {passwordsMatch ? "Passwords match." : AUTH_MESSAGES.passwordMismatch}
            </p>
          )}
        </div>

        {status === "error" && message && (
          <AuthAlert id={errorId} tone="error">
            {message}
          </AuthAlert>
        )}

        <button
          type="submit"
          disabled={status === "submitting"}
          className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-saffron px-5 text-sm font-bold text-white shadow-[0_6px_18px_rgba(234,88,12,0.24)] transition hover:bg-saffron-deep disabled:opacity-60"
        >
          <span>{status === "submitting" ? "Updating password…" : "Update Password"}</span>
          {status !== "submitting" && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
        </button>

        <p className="border-t border-[#EFE3D7] pt-4 text-center text-xs text-grey">
          Need a different link?{" "}
          <Link
            href={buildAuthHref("/reset-password", safeNext)}
            className="font-bold text-saffron hover:underline"
          >
            Request a new one
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
