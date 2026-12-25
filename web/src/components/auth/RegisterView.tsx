"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock3,
  MailCheck,
  MailWarning,
  MapPin,
  RefreshCw,
  UtensilsCrossed,
} from "lucide-react";
import { useCustomerAuth } from "@/components/CustomerAuthContext";
import {
  AuthButton,
  AuthStatusMessage,
  AuthTextField,
  AuthTransitionContainer,
  MfcBrandMark,
  PasswordField,
  PasswordRequirements,
  evaluatePasswordRules,
  useCooldown,
} from "@/components/auth/primitives";
import { AUTH_MESSAGES, savePendingVerifyEmail } from "@/lib/authMessages";
import { getPublicApiBase } from "@/lib/env";
import { buildAuthHref, sanitizeNextPath } from "@/lib/safeRedirect";

const PERKS = [
  { Icon: UtensilsCrossed, text: "Faster checkout for delivery, pickup, and dine-in" },
  { Icon: Clock3, text: "Live order updates from our kitchen to you" },
  { Icon: MapPin, text: "Saved home & work addresses across both branches" },
] as const;

export function RegisterView({ nextPath = "" }: { nextPath?: string }) {
  const { register } = useCustomerAuth();
  const safeNext = sanitizeNextPath(nextPath);

  const nameId = useId();
  const emailId = useId();
  const passwordId = useId();
  const confirmId = useId();
  const reqsId = useId();
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const inFlightRef = useRef(false);
  const resendInFlightRef = useRef(false);
  const focusEmailRef = useRef(false);
  const cooldown = useCooldown(0);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [isDuplicate, setIsDuplicate] = useState(false);

  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);
  const [emailSent, setEmailSent] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendNotice, setResendNotice] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!registeredEmail && focusEmailRef.current) {
      focusEmailRef.current = false;
      emailInputRef.current?.focus();
    }
  }, [registeredEmail]);

  const nameError =
    touched.name && name.trim().length < 2
      ? "Please enter your full name (at least 2 characters)."
      : null;
  const emailError =
    touched.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      ? "Please enter a valid email address."
      : null;
  const passwordRules = evaluatePasswordRules(password);
  const passwordError =
    touched.password && !passwordRules.lengthOk ? AUTH_MESSAGES.passwordLength : null;
  const confirmError =
    touched.confirm && confirmPassword !== password
      ? AUTH_MESSAGES.passwordMismatch
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlightRef.current) return;
    setTouched({ name: true, email: true, password: true, confirm: true });
    setFormError("");
    setIsDuplicate(false);

    if (name.trim().length < 2) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return;
    if (!passwordRules.lengthOk) return;
    if (confirmPassword !== password) return;

    inFlightRef.current = true;
    setSubmitting(true);
    try {
      const clean = email.trim().toLowerCase();
      const res = await register(name.trim(), clean, password);
      if (!res.ok) {
        setIsDuplicate(res.status === 409);
        setFormError(res.error || "Unable to create your account right now.");
        return;
      }
      savePendingVerifyEmail(clean);
      setEmailSent(res.verificationEmailSent === true);
      setRegisteredEmail(clean);
      setPassword("");
      setConfirmPassword("");
      cooldown.start(res.verificationEmailSent === true ? 30 : 0);
    } catch {
      setFormError(AUTH_MESSAGES.networkFailure);
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!registeredEmail || resendInFlightRef.current || cooldown.isCoolingDown) return;
    resendInFlightRef.current = true;
    setResending(true);
    setResendNotice(null);
    try {
      const res = await fetch(`${getPublicApiBase()}/customer/auth/resend-verification`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: registeredEmail }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        emailSent?: boolean;
      };
      if (res.ok && data.emailSent !== false) {
        setEmailSent(true);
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

  const stepIndex = registeredEmail ? 1 : 0;

  return (
    <div
      data-auth-composition="register-two-band-studio"
      className="flex min-h-screen flex-col bg-[#FBF7F1]"
    >
      {/* Distinct Top Editorial Header Bar */}
      <header className="border-b border-[#EAE0D4] bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <MfcBrandMark tone="light" compact />

          {/* Desktop step tracker */}
          <nav aria-label="Registration steps" className="hidden md:block">
            <ol className="flex items-center gap-3 text-xs font-semibold">
              {["Account Details", "Verify Email", "Sign In"].map((label, idx) => {
                const done = idx < stepIndex;
                const current = idx === stepIndex;
                return (
                  <React.Fragment key={label}>
                    <li
                      aria-current={current ? "step" : undefined}
                      className={`flex items-center gap-2 ${
                        current ? "text-charcoal" : done ? "text-[#15803d]" : "text-grey"
                      }`}
                    >
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${
                          done
                            ? "bg-[#15803d] text-white"
                            : current
                              ? "bg-saffron text-white"
                              : "bg-[#EFE7DC] text-grey"
                        }`}
                      >
                        {done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : idx + 1}
                      </span>
                      <span>{label}</span>
                    </li>
                    {idx < 2 && <span aria-hidden="true" className="h-px w-8 bg-[#E4D9CB]" />}
                  </React.Fragment>
                );
              })}
            </ol>
          </nav>

          <Link
            href={buildAuthHref("/login", safeNext)}
            className="text-xs font-bold text-saffron hover:underline"
          >
            Sign in instead
          </Link>
        </div>
      </header>

      {/* Main Two-Column Asymmetric Magazine Canvas */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <AuthTransitionContainer
          stepKey={registeredEmail ? "pending" : "form"}
          className="w-full"
        >
          {registeredEmail ? (
            /* Dedicated Verification-Pending Handoff View */
            <div className="grid grid-cols-1 items-center gap-8 rounded-3xl border border-[#EAE0D4] bg-white p-6 shadow-[0_18px_48px_rgba(24,24,27,0.06)] sm:p-10 lg:grid-cols-12">
              <div className="lg:col-span-7 space-y-5">
                <span
                  className={`inline-flex h-14 w-14 items-center justify-center rounded-2xl ${
                    emailSent
                      ? "bg-[#EDF8F1] text-[#15803d]"
                      : "bg-[#FFF5E8] text-saffron"
                  }`}
                >
                  {emailSent ? (
                    <MailCheck className="h-7 w-7" aria-hidden="true" />
                  ) : (
                    <MailWarning className="h-7 w-7" aria-hidden="true" />
                  )}
                </span>

                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-saffron">
                    Step 2 of 3 · Verify Email
                  </p>
                  <h1 className="mt-2 font-serif text-3xl font-bold leading-tight text-charcoal outline-none sm:text-4xl">
                    {emailSent ? "Check your inbox" : "Almost there"}
                  </h1>
                  <p className="mt-2 text-sm leading-relaxed text-grey">
                    {emailSent
                      ? AUTH_MESSAGES.registrationSuccess
                      : AUTH_MESSAGES.registrationEmailNotSent}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#EAE0D4] bg-[#FBF7F1] p-4">
                  <p className="text-xs font-semibold text-grey">Destination email</p>
                  <p className="mt-0.5 break-all text-base font-bold text-charcoal">
                    {registeredEmail}
                  </p>
                </div>

                {resendNotice && (
                  <AuthStatusMessage tone={resendNotice.tone}>
                    {resendNotice.text}
                  </AuthStatusMessage>
                )}

                <div className="flex flex-col gap-3 sm:flex-row">
                  <AuthButton
                    onClick={() => void handleResend()}
                    loading={resending}
                    loadingLabel="Sending email…"
                    disabled={cooldown.isCoolingDown}
                    variant="outline"
                    className="sm:w-auto sm:flex-1"
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    {cooldown.isCoolingDown
                      ? `Resend in ${cooldown.remaining}s`
                      : "Resend verification email"}
                  </AuthButton>

                  <Link
                    href={buildAuthHref("/login", safeNext)}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-saffron px-6 text-sm font-bold text-white shadow-[0_6px_18px_rgba(234,88,12,0.22)] transition hover:bg-saffron-deep sm:flex-1"
                  >
                    Continue to Sign In
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    focusEmailRef.current = true;
                    setRegisteredEmail(null);
                    setResendNotice(null);
                    setFormError("");
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-grey transition hover:text-saffron"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Change email address
                </button>
              </div>

              <div className="lg:col-span-5">
                <div className="rounded-2xl bg-[#1F140E] p-6 text-white">
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#FDBA74]">
                    Quick Tips
                  </p>
                  <ul className="mt-4 space-y-3 text-sm leading-relaxed text-white/85">
                    <li className="flex items-start gap-2.5">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#F97316]" />
                      <span>Look for an email from Manikanta Food Court.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#F97316]" />
                      <span>Check spam or promotions if it hasn&apos;t arrived yet.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#F97316]" />
                      <span>Each link works once and expires for your safety.</span>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          ) : (
            /* Spacious Account-Creation Two-Column Grid */
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-12">
              <div className="lg:col-span-7">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-saffron">
                  Join Manikanta Food Court
                </p>
                <h1 className="mt-2 font-serif text-[32px] font-bold leading-[1.1] tracking-tight text-charcoal outline-none sm:text-[42px]">
                  Create your account
                </h1>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-grey">
                  A few quick details and you&apos;ll be ready to order favourites, follow deliveries live, and reserve tables anytime.
                </p>

                <form onSubmit={handleSubmit} className="mt-7 space-y-5" noValidate>
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                    <AuthTextField
                      id={nameId}
                      name="name"
                      label="Full Name"
                      autoComplete="name"
                      placeholder="Your full name"
                      value={name}
                      minLength={2}
                      maxLength={120}
                      error={nameError}
                      onChange={(val) => {
                        setName(val);
                        if (formError) setFormError("");
                      }}
                      onBlur={() => setTouched((t) => ({ ...t, name: true }))}
                    />

                    <AuthTextField
                      inputRef={emailInputRef}
                      id={emailId}
                      name="email"
                      label="Email Address"
                      type="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      value={email}
                      error={emailError}
                      onChange={(val) => {
                        setEmail(val);
                        if (formError) {
                          setFormError("");
                          setIsDuplicate(false);
                        }
                      }}
                      onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                    <PasswordField
                      id={passwordId}
                      name="password"
                      label="Password"
                      value={password}
                      autoComplete="new-password"
                      placeholder="Create a password"
                      error={passwordError}
                      describedBy={reqsId}
                      onChange={(val) => {
                        setPassword(val);
                        if (formError) setFormError("");
                      }}
                      onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                    />

                    <PasswordField
                      id={confirmId}
                      name="confirmPassword"
                      label="Confirm Password"
                      value={confirmPassword}
                      autoComplete="new-password"
                      placeholder="Re-enter password"
                      error={confirmError}
                      onChange={(val) => {
                        setConfirmPassword(val);
                        if (formError) setFormError("");
                      }}
                      onBlur={() => setTouched((t) => ({ ...t, confirm: true }))}
                    />
                  </div>

                  <div className="rounded-2xl border border-[#EAE0D4] bg-white p-4">
                    <p className="mb-2.5 text-xs font-bold text-charcoal">
                      Password requirements
                    </p>
                    <PasswordRequirements id={reqsId} password={password} variant="compact" />
                  </div>

                  {formError && (
                    <AuthStatusMessage tone="error">
                      <p>{formError}</p>
                      {isDuplicate && (
                        <div className="mt-2 flex flex-wrap gap-3 font-semibold">
                          <Link
                            href={buildAuthHref("/login", safeNext)}
                            className="underline hover:text-charcoal"
                          >
                            Go to Sign In
                          </Link>
                          <Link
                            href={buildAuthHref("/reset-password", safeNext)}
                            className="underline hover:text-charcoal"
                          >
                            Reset password
                          </Link>
                        </div>
                      )}
                    </AuthStatusMessage>
                  )}

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <AuthButton
                      type="submit"
                      loading={submitting}
                      loadingLabel="Creating account…"
                      className="sm:w-auto sm:min-w-[220px]"
                    >
                      <span>Create Account</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </AuthButton>
                    <p className="text-xs text-grey">
                      Already registered?{" "}
                      <Link
                        href={buildAuthHref("/login", safeNext)}
                        className="font-bold text-saffron hover:underline"
                      >
                        Sign in
                      </Link>
                    </p>
                  </div>
                </form>
              </div>

              {/* Right Warm Restaurant Photography Card */}
              <aside className="lg:col-span-5">
                <div className="overflow-hidden rounded-3xl border border-[#EAE0D4] bg-white shadow-[0_14px_38px_rgba(24,24,27,0.06)]">
                  <div className="relative aspect-[16/10] w-full lg:aspect-[4/3]">
                    <Image
                      src="/images/experience-dining.webp"
                      alt="Warm dining room at Manikanta Food Court"
                      fill
                      priority
                      sizes="(max-width: 1024px) 100vw, 420px"
                      className="object-cover"
                    />
                  </div>
                  <div className="p-5 sm:p-6">
                    <p className="font-serif text-xl font-bold text-charcoal">
                      Every meal, made easier
                    </p>
                    <ul className="mt-4 space-y-3">
                      {PERKS.map(({ Icon, text }) => (
                        <li key={text} className="flex items-center gap-3 text-xs font-medium text-[#4A433C]">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FFF1E4] text-saffron">
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <span>{text}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </aside>
            </div>
          )}
        </AuthTransitionContainer>
      </main>
    </div>
  );
}
