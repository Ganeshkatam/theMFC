"use client";

import React, { useId, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Mail,
  MailWarning,
  RefreshCw,
} from "lucide-react";
import { useCustomerAuth } from "@/components/CustomerAuthContext";
import {
  BuildingSketch,
  MfcWordmark,
  OrangeBottomWave,
} from "@/components/auth/AuthArtwork";
import {
  AuthButton,
  AuthStatusMessage,
  AuthTextField,
  AuthTransitionContainer,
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
      className="relative grid min-h-screen grid-cols-1 bg-[#FFF7ED] lg:grid-cols-12"
    >
      {/* Desktop Dark Left Editorial Column with Curved Orange S-Wave Divider */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#120A06] p-10 pr-24 text-white lg:col-span-6 lg:flex xl:p-14 xl:pr-28">
        <Image
          src="/images/hero-bg.webp"
          alt=""
          fill
          priority
          sizes="(max-width: 1024px) 0vw, 50vw"
          aria-hidden="true"
          className="object-cover object-center opacity-35"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_35%_75%,rgba(234,88,12,0.22)_0%,rgba(18,10,6,0.92)_68%)]"
        />

        {/* Brand Lockup */}
        <div className="relative z-10">
          <MfcWordmark tone="dark" />
        </div>

        {/* Welcome Heading + Full Uncropped Biryani Spread */}
        <div className="relative z-10 my-auto py-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.26em] text-[#F5E6D3]/85">
            Welcome Back
          </p>
          <h2 className="mt-3 font-serif text-[40px] font-bold leading-[1.08] tracking-tight text-white xl:text-[48px]">
            Sign In to Your
            <span className="block text-[#F97316]">MFC Account</span>
          </h2>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-[#F5E6D3]/85">
            Order your favourite dishes, track orders, manage reservations and enjoy exclusive offers.
          </p>

          {/* Full uncropped dish showcase */}
          <div className="relative mt-7 aspect-[16/10] w-full max-w-md">
            <Image
              src="/images/hero-spread.webp"
              alt="Freshly prepared Manikanta Food Court biryani, curry, naan, and tandoori dishes"
              fill
              priority
              sizes="(max-width: 1024px) 0vw, 448px"
              className="object-contain object-left drop-shadow-[0_18px_36px_rgba(0,0,0,0.55)]"
            />
          </div>
        </div>

        <p className="relative z-10 text-xs text-white/60">
          Thagarapuvalasa &amp; Sangivalasa · Freshly prepared every day
        </p>

        {/* Curved Orange S-Wave Divider */}
        <svg
          viewBox="0 0 120 800"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-20 h-full w-24 xl:w-28"
        >
          <path
            d="M120,0 L76,0 C12,180 12,340 48,490 C78,615 50,720 10,800 L120,800 Z"
            fill="#FFF7ED"
          />
          <path
            d="M76,0 C12,180 12,340 48,490 C78,615 50,720 10,800"
            fill="none"
            stroke="#EA580C"
            strokeWidth="12"
          />
        </svg>
      </aside>

      {/* Right Open Warm Cream Form Region */}
      <main className="relative flex min-h-screen flex-col justify-between lg:col-span-6 lg:min-h-0">
        {/* Desktop subtle return link */}
        <div className="hidden items-center justify-end px-10 pt-8 lg:flex">
          <Link
            href="/"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#DEC9B5] bg-white/80 px-4 text-xs font-semibold text-charcoal transition hover:border-saffron hover:text-saffron"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Home
          </Link>
        </div>

        {/* Mobile Centered Brand Lockup */}
        <div className="flex flex-col items-center px-5 pt-10 lg:hidden">
          <MfcWordmark tone="light" centered compact />
        </div>

        {/* Form Body */}
        <div className="mx-auto my-auto w-full max-w-[430px] px-5 py-8 sm:px-6 lg:py-4">
          <AuthTransitionContainer stepKey={viewState}>
            {viewState === "unverified" && unverifiedEmail ? (
              <div className="space-y-5">
                <div className="flex items-start gap-3.5 border-l-4 border-saffron pl-4">
                  <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-saffron/15 text-saffron">
                    <MailWarning className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-saffron">
                      Verification Required
                    </p>
                    <h1 className="mt-1 font-serif text-3xl font-bold leading-tight text-[#241309] outline-none">
                      Verify your email
                    </h1>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#574E45]">
                      {AUTH_MESSAGES.unverifiedEmail}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#F2D5B3] bg-[#FFF2E2] p-4">
                  <p className="text-xs font-semibold text-[#6E4C2D]">Account email</p>
                  <p className="mt-0.5 break-all text-sm font-bold text-[#241309]">
                    {unverifiedEmail}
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
              </div>
            ) : (
              <div className="space-y-5">
                <div>
                  <h1 className="font-serif text-[36px] font-bold leading-[1.08] tracking-tight text-[#241309] outline-none sm:text-[42px]">
                    Sign In
                  </h1>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#4E433A]">
                    Welcome back to MFC.
                    <span className="hidden sm:inline">
                      {" "}
                      Continue to order, reserve and enjoy.
                    </span>
                  </p>
                  <span
                    aria-hidden="true"
                    className="mt-3 block h-[3px] w-12 rounded-full bg-saffron lg:hidden"
                  />
                </div>

                {reason === "session-expired" && (
                  <AuthStatusMessage tone="warning">
                    {AUTH_MESSAGES.sessionExpired}
                  </AuthStatusMessage>
                )}

                {returnHint && (
                  <AuthStatusMessage tone="info">{returnHint}</AuthStatusMessage>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  <AuthTextField
                    id={emailId}
                    name="email"
                    label="Email address"
                    type="email"
                    autoComplete="email"
                    placeholder="Email address"
                    value={email}
                    required
                    leftIcon={<Mail className="h-[18px] w-[18px]" strokeWidth={1.8} />}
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
                    placeholder="Password"
                    describedBy={error ? errorId : undefined}
                    onChange={(val) => {
                      setPassword(val);
                      if (error) setError("");
                    }}
                  />

                  <div className="flex items-center justify-end">
                    <Link
                      href={buildAuthHref("/reset-password", safeNext)}
                      className="text-xs font-bold text-[#C2410C] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                    >
                      Forgot password?
                    </Link>
                  </div>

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
                    <span>Sign In to MFC</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </AuthButton>
                </form>

                {/* Horizontal "or" divider */}
                <div className="flex items-center gap-3 pt-1">
                  <span aria-hidden="true" className="h-px flex-1 bg-[#E5D6C6]" />
                  <span className="text-xs font-medium text-grey">or</span>
                  <span aria-hidden="true" className="h-px flex-1 bg-[#E5D6C6]" />
                </div>

                <p className="text-center text-sm text-[#2E2118]">
                  New to MFC?{" "}
                  <Link
                    href={buildAuthHref("/register", safeNext)}
                    className="font-bold text-[#C2410C] underline underline-offset-4 hover:text-saffron"
                  >
                    Create an account
                  </Link>
                </p>
              </div>
            )}
          </AuthTransitionContainer>
        </div>

        {/* Full uncropped sketch + mobile wave */}
        <div className="mt-auto">
          <BuildingSketch className="px-4 pb-1" opacityClass="opacity-50" />
          <OrangeBottomWave className="lg:hidden" />
        </div>
      </main>
    </div>
  );
}
