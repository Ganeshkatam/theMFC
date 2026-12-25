"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { getPublicApiBase } from "@/lib/env";
import { buildAuthHref, sanitizeNextPath } from "@/lib/safeRedirect";

type VerifyState = "verifying" | "verified" | "error" | "missing";

export function VerifyEmailClient({
  token,
  nextPath = "",
}: {
  token: string;
  nextPath?: string;
}) {
  const safeNext = sanitizeNextPath(nextPath);
  const [state, setState] = useState<VerifyState>(token ? "verifying" : "missing");
  const [message, setMessage] = useState<string>("");
  const [email, setEmail] = useState("");
  const [resendMsg, setResendMsg] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    const run = async () => {
      try {
        const res = await fetch(`${getPublicApiBase()}/customer/auth/verify-email`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
          cache: "no-store",
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (cancelled) return;
        if (res.ok) {
          setState("verified");
          setMessage("Your email address has been verified. You can now sign in and place orders.");
        } else {
          setState("error");
          setMessage(data.error || "This verification link is invalid or expired.");
        }
      } catch {
        if (!cancelled) {
          setState("error");
          setMessage("Unable to verify right now. Please try again shortly.");
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSending(true);
    setResendMsg("");
    try {
      const res = await fetch(`${getPublicApiBase()}/customer/auth/resend-verification`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
      };
      setResendMsg(
        res.ok
          ? data.message || "If an unverified account exists for this email, a new link has been sent."
          : data.error || "Could not send verification email."
      );
    } catch {
      setResendMsg("Couldn't connect right now. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-14 sm:px-6">
      <div className="mfc-card-shadow rounded-[16px] border border-border-warm bg-surface p-6 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-grey">
          Account Verification
        </p>
        <h1 className="mt-1 font-serif text-3xl font-bold text-charcoal">
          {state === "verified"
            ? "Email Verified"
            : state === "verifying"
              ? "Verifying Email…"
              : "Verify Your Email"}
        </h1>

        {state === "verifying" && (
          <p className="mt-4 text-sm text-grey">
            Confirming your verification link. Please wait a moment…
          </p>
        )}

        {state === "verified" && (
          <div className="mt-4 space-y-5">
            <p className="rounded-[12px] border border-[#C9E7D4] bg-[#EAF6EE] p-4 text-sm text-[#166534]">
              {message}
            </p>
            <Link
              href={safeNext ? buildAuthHref("/login", safeNext) : "/login"}
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-[10px] bg-saffron px-5 py-2.5 text-sm font-semibold text-cream hover:bg-saffron-deep"
            >
              {safeNext ? "Sign In to Continue" : "Sign In"}
            </Link>
          </div>
        )}

        {(state === "error" || state === "missing") && (
          <div className="mt-4 space-y-5">
            <p className="rounded-[12px] border border-[#F3C8CD] bg-[#FCECED] p-4 text-sm text-[#991B1B]">
              {state === "missing"
                ? "This link looks incomplete. Please ask for a new email below."
                : message}
            </p>

            <form onSubmit={handleResend} className="space-y-3 border-t border-border-warm pt-4">
              <p className="text-sm font-medium text-charcoal">
                Need a fresh verification link?
              </p>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="min-h-[44px] w-full rounded-[10px] border border-border-warm bg-white px-3.5 text-sm text-charcoal outline-none focus:border-saffron"
              />
              <button
                type="submit"
                disabled={sending}
                className="min-h-[44px] w-full rounded-[10px] bg-saffron px-5 py-2.5 text-sm font-semibold text-cream hover:bg-saffron-deep disabled:opacity-50"
              >
                {sending ? "Sending…" : "Resend Verification Email"}
              </button>
              {resendMsg && (
                <p className="text-xs text-grey">{resendMsg}</p>
              )}
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
