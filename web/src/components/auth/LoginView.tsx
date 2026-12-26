"use client";

import React, { useId, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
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
  AuthTransitionContainer,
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
  const [showPassword, setShowPassword] = useState(false);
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
      className="relative flex min-h-screen w-full overflow-x-clip bg-[#FCF6EA]"
    >
      {/* Desktop Left Dark Background Panel with User's Exact Curved Orange S-Wave */}
      <div className="relative hidden shrink-0 lg:flex lg:w-[50%] xl:w-[49%]">
        <Image
          src="/images/auth/signin-left-panel.webp"
          alt=""
          fill
          priority
          sizes="(max-width: 1023px) 0vw, 52vw"
          aria-hidden="true"
          className="pointer-events-none select-none object-fill"
        />

        <div className="relative z-10 flex min-h-screen w-full flex-col justify-between px-10 pb-6 pt-9 pr-20 xl:px-14 xl:pb-8 xl:pt-11 xl:pr-28">
          {/* Brand Lockup */}
          <div>
            <MfcWordmark tone="dark" showSwoosh={false} />
          </div>

          {/* Headline + Copy */}
          <div className="my-auto pt-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.26em] text-[#F4E7D7]/90">
              Welcome Back
            </p>
            <h2 className="mt-3 font-serif text-[42px] font-bold leading-[1.08] tracking-tight text-white xl:text-[50px]">
              Sign In to Your
              <span className="block text-[#F97316]">MFC Account</span>
            </h2>
            <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-[#EFE3D4]/88">
              Order your favourite dishes, track orders, manage reservations and enjoy exclusive offers.
            </p>

            {/* User's Exact Full Uncropped Copper Biryani Handi resting on the dark surface */}
            <div className="mt-6 max-w-[460px] xl:mt-8 xl:max-w-[500px]">
              <Image
                src="/images/auth/signin-biryani.webp"
                alt="Hyderabadi chicken dum biryani in a copper handi on a burgundy napkin with raita and curry"
                width={600}
                height={338}
                priority
                sizes="(max-width: 1023px) 0vw, 500px"
                className="h-auto w-full object-contain drop-shadow-[0_18px_28px_rgba(0,0,0,0.58)]"
              />
            </div>
          </div>

          <p className="text-xs text-white/50">
            Thagarapuvalasa &amp; Sangivalasa
          </p>
        </div>
      </div>

      {/* Right Warm Cream Sign In Form Region (Full width on Mobile) */}
      <main className="relative flex min-h-screen flex-1 flex-col justify-between bg-[#FCF6EA]">
        {/* Desktop subtle return link */}
        <div className="hidden items-center justify-end px-8 pt-7 lg:flex xl:px-12">
          <Link
            href="/"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#DEC9B5] bg-white/85 px-4 text-xs font-semibold text-[#241309] transition hover:border-saffron hover:text-saffron"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Home
          </Link>
        </div>

        {/* Mobile Centered Brand Lockup with Signature Swoosh */}
        <div className="flex flex-col items-center px-5 pt-10 lg:hidden">
          <MfcWordmark tone="light" centered compact showSwoosh />
        </div>

        {/* Form Body */}
        <div className="mx-auto my-auto w-full max-w-[440px] px-6 py-7 sm:px-8 lg:py-4">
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
                  <h1 className="font-serif text-[38px] font-bold leading-[1.06] tracking-tight text-[#241309] outline-none sm:text-[44px]">
                    Sign In
                  </h1>
                  <p className="mt-2 text-[15px] leading-snug text-[#3D2E25]">
                    Welcome back to MFC.
                    <span className="hidden lg:block">
                      Continue to order, reserve and enjoy.
                    </span>
                  </p>
                  <span
                    aria-hidden="true"
                    className="mt-3 block h-[3px] w-14 rounded-full bg-saffron lg:hidden"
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

                <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
                  {/* Email Input (clean reference styling + accessible sr-only label) */}
                  <div>
                    <label htmlFor={emailId} className="sr-only">
                      Email address
                    </label>
                    <div className="relative">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#2E2219]"
                      >
                        <Mail className="h-[19px] w-[19px]" strokeWidth={1.7} />
                      </span>
                      <input
                        id={emailId}
                        name="email"
                        type="email"
                        required
                        autoComplete="off"
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        placeholder="Email address"
                        value={email}
                        aria-invalid={error ? true : undefined}
                        aria-describedby={error ? errorId : undefined}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (error) setError("");
                        }}
                        className={`min-h-[50px] w-full rounded-[12px] border bg-[#FFFCF8] pl-12 pr-4 text-base sm:text-[15px] text-[#241309] outline-none transition placeholder:text-[#574E45] focus:bg-white focus:ring-2 ${
                          error
                            ? "border-[#dc2626] focus:border-[#dc2626] focus:ring-[#dc2626]/15"
                            : "border-[#9C9288] focus:border-saffron focus:ring-saffron/15"
                        }`}
                      />
                    </div>
                  </div>

                  {/* Password Input (clean reference styling + eye toggle) */}
                  <div>
                    <label htmlFor={passwordId} className="sr-only">
                      Password
                    </label>
                    <div className="relative">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#2E2219]"
                      >
                        <Lock className="h-[19px] w-[19px]" strokeWidth={1.7} />
                      </span>
                      <input
                        id={passwordId}
                        name="password"
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={8}
                        maxLength={128}
                        autoComplete="new-password"
                        placeholder="Password"
                        value={password}
                        aria-invalid={error ? true : undefined}
                        aria-describedby={error ? errorId : undefined}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (error) setError("");
                        }}
                        className={`min-h-[50px] w-full rounded-[12px] border bg-[#FFFCF8] pl-12 pr-12 text-base sm:text-[15px] text-[#241309] outline-none transition placeholder:text-[#574E45] focus:bg-white focus:ring-2 ${
                          error
                            ? "border-[#dc2626] focus:border-[#dc2626] focus:ring-[#dc2626]/15"
                            : "border-[#9C9288] focus:border-saffron focus:ring-saffron/15"
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        aria-pressed={showPassword}
                        className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-[#2E2219] transition hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                      >
                        {showPassword ? (
                          <EyeOff className="h-[19px] w-[19px]" aria-hidden="true" />
                        ) : (
                          <Eye className="h-[19px] w-[19px]" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-end pt-0.5">
                    <Link
                      href={buildAuthHref("/reset-password", safeNext)}
                      className="text-[13.5px] font-semibold text-[#C2410C] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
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
                    className="min-h-[52px] text-[15px]"
                  >
                    <span className="lg:hidden">Sign In</span>
                    <span className="hidden lg:inline">Sign In to MFC</span>
                    <ArrowRight className="hidden h-4 w-4 lg:inline" aria-hidden="true" />
                  </AuthButton>
                </form>

                {/* Horizontal "or" divider */}
                <div className="flex items-center gap-3 pt-1">
                  <span aria-hidden="true" className="h-px flex-1 bg-[#E5D6C6]" />
                  <span className="text-xs font-medium text-[#574E45]">or</span>
                  <span aria-hidden="true" className="h-px flex-1 bg-[#E5D6C6]" />
                </div>

                <p className="text-center text-[14.5px] text-[#241309]">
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

        {/* User's Exact Full Uncropped MFC Building Sketch + Mobile/Tablet Orange Wave */}
        <div className="mt-auto">
          <BuildingSketch
            className="px-4 -mb-1 pb-0 lg:mb-0 lg:pb-2"
            opacityClass="opacity-95 lg:max-w-[540px]"
          />
          <OrangeBottomWave className="lg:hidden" />
        </div>
      </main>
    </div>
  );
}
