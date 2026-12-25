"use client";

import React, { useId, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  CalendarCheck2,
  MailWarning,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useCustomerAuth } from "@/components/CustomerAuthContext";
import {
  AuthButton,
  AuthStatusMessage,
  AuthTextField,
  AuthTransitionContainer,
  MfcBrandMark,
  PasswordField,
  useCooldown,
} from "@/components/auth/primitives";
import {
  AUTH_MESSAGES,
  describeReturnDestination,
  savePendingVerifyEmail,
} from "@/lib/authMessages";
import { getPublicApiBase } from "@/lib/env";
import { buildAuthHref, sanitizeNextPath } from "@/lib/safeRedirect";

const HIGHLIGHTS = [
  {
    Icon: BellRing,
    title: "Live order updates",
    body: "Follow your meal from the kitchen straight to your door or table.",
  },
  {
    Icon: CalendarCheck2,
    title: "Easy table reservations",
    body: "Book a table ahead for family dinners at either MFC branch.",
  },
  {
    Icon: ShieldCheck,
    title: "Saved details & peace of mind",
    body: "Keep your addresses, past orders, and rewards safely in one place.",
  },
] as const;

export function LoginView({
  nextPath = "",
  reason,
}: {
  nextPath?: string;
  reason?: "session-expired";
}) {
  const router = useRouter();
  const { login } = useCustomerAuth();
  const safeNext = sanitizeNextPath(nextPath);
  const returnHint = describeReturnDestination(safeNext || "");

  const emailId = useId();
  const passwordId = useId();
  const errorId = useId();
  const inFlightRef = useRef(false);
  const resendInFlightRef = useRef(false);
  const cooldown = useCooldown(0);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [resendNotice, setResendNotice] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setError("");
    setResendNotice(null);
    setSubmitting(true);
    try {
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
    } catch {
      setError(AUTH_MESSAGES.networkFailure);
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!unverifiedEmail || resendInFlightRef.current || cooldown.isCoolingDown) return;
    resendInFlightRef.current = true;
    setResending(true);
    setResendNotice(null);
    try {
      const res = await fetch(`${getPublicApiBase()}/customer/auth/resend-verification`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: unverifiedEmail }),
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

  const viewState = unverifiedEmail ? "unverified" : "credentials";

  return (
    <div
      data-auth-composition="login-editorial-split"
      className="grid min-h-screen grid-cols-1 bg-[#FFF9F2] lg:grid-cols-12"
    >
      {/* Left Branded Editorial Photography Column (Desktop) */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#1A0D06] p-10 text-white lg:col-span-5 lg:flex xl:p-14">
        <Image
          src="/images/hero-bg.webp"
          alt=""
          fill
          priority
          sizes="(max-width: 1024px) 0vw, 42vw"
          aria-hidden="true"
          className="object-cover object-center opacity-55"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(165deg,rgba(26,13,6,0.92)_0%,rgba(26,13,6,0.72)_45%,rgba(124,45,18,0.68)_100%)]"
        />

        <div className="relative z-10">
          <MfcBrandMark tone="dark" />
        </div>

        <div className="relative z-10 my-auto py-8">
          <span aria-hidden="true" className="block h-[2.5px] w-12 rounded-full bg-[#F97316]" />
          <h2 className="mt-5 font-serif text-3xl font-bold leading-[1.12] text-white xl:text-[38px]">
            Fresh flavours, right where you left off.
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-white/82">
            Sign in to order freshly prepared biryanis, curries, tandoori grills, and Indo-Chinese favourites from Manikanta Food Court.
          </p>

          <div className="relative mt-7 aspect-[16/9] w-full max-w-md overflow-hidden rounded-2xl border border-white/15 bg-black/25 p-2 backdrop-blur-xs">
            <Image
              src="/images/hero-spread.webp"
              alt="Freshly prepared Manikanta Food Court biryani, curry, naan, and tandoori dishes"
              fill
              priority
              sizes="(max-width: 1024px) 0vw, 380px"
              className="object-contain p-2 drop-shadow-[0_14px_26px_rgba(0,0,0,0.45)]"
            />
          </div>

          <ul className="mt-7 space-y-3.5">
            {HIGHLIGHTS.map(({ Icon, title, body }) => (
              <li key={title} className="flex items-start gap-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F97316]/20 text-[#FDBA74]">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-bold text-white">{title}</p>
                  <p className="text-xs leading-relaxed text-white/75">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative z-10 text-xs text-white/60">
          Serving Thagarapuvalasa &amp; Sangivalasa · Fresh every day
        </p>
      </aside>

      {/* Mobile Compact Brand Banner */}
      <div className="relative flex items-center justify-between overflow-hidden bg-[#1A0D06] px-4 py-4 text-white lg:hidden">
        <MfcBrandMark tone="dark" compact />
        <Link
          href="/"
          className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-white/25 bg-white/10 px-3.5 text-xs font-semibold text-white transition hover:bg-white/20"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Home
        </Link>
      </div>

      {/* Right Open Editorial Form Region (NO nested card box) */}
      <main className="flex flex-col justify-between px-5 py-8 sm:px-10 sm:py-12 lg:col-span-7 lg:px-14 xl:px-20">
        <div className="hidden items-center justify-between lg:flex">
          <span className="text-xs font-semibold text-grey">Returning Customer</span>
          <Link
            href="/"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E6D5C5] bg-white px-4 text-xs font-semibold text-charcoal transition hover:border-saffron hover:text-saffron"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Home
          </Link>
        </div>

        <div className="mx-auto my-auto w-full max-w-[440px] py-4 sm:py-8">
          <AuthTransitionContainer stepKey={viewState}>
            {viewState === "unverified" && unverifiedEmail ? (
              <div className="space-y-6">
                <div className="flex items-start gap-4 border-l-4 border-saffron pl-4">
                  <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-saffron/15 text-saffron">
                    <MailWarning className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-saffron">
                      Verification Required
                    </p>
                    <h1 className="mt-1 font-serif text-3xl font-bold leading-tight text-charcoal outline-none">
                      Verify your email
                    </h1>
                    <p className="mt-1.5 text-sm leading-relaxed text-grey">
                      {AUTH_MESSAGES.unverifiedEmail}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#F3D7B3] bg-[#FFF5E8] p-4">
                  <p className="text-xs font-semibold text-[#6E4C2D]">Account email</p>
                  <p className="mt-0.5 break-all text-sm font-bold text-charcoal">
                    {unverifiedEmail}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-[#6E4C2D]">
                    Request a fresh verification link, open it from your inbox, and come right back to sign in.
                  </p>
                </div>

                {resendNotice && (
                  <AuthStatusMessage tone={resendNotice.tone}>
                    {resendNotice.text}
                  </AuthStatusMessage>
                )}

                <div className="space-y-3">
                  <AuthButton
                    onClick={() => void handleResend()}
                    loading={resending}
                    loadingLabel="Sending link…"
                    disabled={cooldown.isCoolingDown}
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    {cooldown.isCoolingDown
                      ? `Resend available in ${cooldown.remaining}s`
                      : "Send a New Verification Link"}
                  </AuthButton>

                  <AuthButton
                    variant="outline"
                    onClick={() => {
                      setUnverifiedEmail(null);
                      setResendNotice(null);
                      setError("");
                    }}
                  >
                    Back to Sign In
                  </AuthButton>
                </div>

                <p className="text-center text-xs text-grey">
                  Need to enter a different email?{" "}
                  <Link
                    href={buildAuthHref("/verify-email", safeNext)}
                    className="font-semibold text-saffron hover:underline"
                  >
                    Open verification page
                  </Link>
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-saffron">
                    Welcome Back
                  </p>
                  <h1 className="mt-2 font-serif text-[34px] font-bold leading-[1.1] tracking-tight text-charcoal outline-none sm:text-[40px]">
                    Sign In
                  </h1>
                  <p className="mt-2 text-sm leading-relaxed text-grey">
                    Enter your account details to continue to your orders, saved addresses, and table bookings.
                  </p>
                </div>

                {reason === "session-expired" && (
                  <AuthStatusMessage tone="warning">
                    {AUTH_MESSAGES.sessionExpired}
                  </AuthStatusMessage>
                )}

                {returnHint && (
                  <AuthStatusMessage tone="info">{returnHint}</AuthStatusMessage>
                )}

                <form onSubmit={handleSubmit} className="space-y-5">
                  <AuthTextField
                    id={emailId}
                    name="email"
                    label="Email Address"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    describedBy={error ? errorId : undefined}
                    onChange={(val) => {
                      setEmail(val);
                      if (error) setError("");
                    }}
                  />

                  <PasswordField
                    id={passwordId}
                    label="Password"
                    value={password}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    describedBy={error ? errorId : undefined}
                    onChange={(val) => {
                      setPassword(val);
                      if (error) setError("");
                    }}
                    labelRight={
                      <Link
                        href={buildAuthHref("/reset-password", safeNext)}
                        className="text-xs font-semibold text-saffron hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                      >
                        Forgot password?
                      </Link>
                    }
                  />

                  {error && (
                    <AuthStatusMessage id={errorId} tone="error">
                      {error}
                    </AuthStatusMessage>
                  )}

                  <AuthButton
                    type="submit"
                    loading={submitting}
                    loadingLabel="Signing in…"
                  >
                    <span>Sign In</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </AuthButton>
                </form>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EAE0D5] pt-5 text-xs text-grey">
                  <span>
                    New to MFC?{" "}
                    <Link
                      href={buildAuthHref("/register", safeNext)}
                      className="font-bold text-saffron hover:underline"
                    >
                      Create an account
                    </Link>
                  </span>
                  <Link
                    href={buildAuthHref("/verify-email", safeNext)}
                    className="font-semibold text-charcoal hover:text-saffron hover:underline"
                  >
                    Verify email
                  </Link>
                </div>
              </div>
            )}
          </AuthTransitionContainer>
        </div>

        <p className="mt-6 text-xs text-grey lg:text-left text-center">
          Thagarapuvalasa &amp; Sangivalasa · Freshly prepared every day
        </p>
      </main>
    </div>
  );
}
