"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowLeft,
  Calendar,
  Check,
  ConciergeBell,
  Gift,
  Mail,
  Pencil,
  RefreshCw,
  ShieldCheck,
  User,
  UserPlus,
  ArrowRight,
  MousePointerClick,
} from "lucide-react";
import { useCustomerAuth } from "@/components/CustomerAuthContext";
import {
  BuildingSketch,
  EnvelopeArtwork,
  MfcWordmark,
  OrangeBottomWave,
} from "@/components/auth/AuthArtwork";
import {
  AuthButton,
  AuthStatusMessage,
  AuthTextField,
  AuthTransitionContainer,
  PasswordField,
  evaluatePasswordRules,
  useCooldown,
} from "@/components/auth/primitives";
import { AUTH_MESSAGES, savePendingVerifyEmail } from "@/lib/authMessages";
import { getPublicApiBase } from "@/lib/env";
import { buildAuthHref, sanitizeNextPath } from "@/lib/safeRedirect";

const PERKS = [
  {
    Icon: ConciergeBell,
    title: "Order Online",
    body: "Delivery, Pickup or Dine-In",
  },
  {
    Icon: Calendar,
    title: "Reserve a Table",
    body: "Plan your visit with ease",
  },
  {
    Icon: Gift,
    title: "Exclusive Offers",
    body: "Member-only deals and combos",
  },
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

  const nameValid = name.trim().length >= 2;
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const passwordRules = evaluatePasswordRules(password);
  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasDigit = /\d/.test(password);

  const nameError =
    touched.name && !nameValid
      ? "Please enter your full name (at least 2 characters)."
      : null;
  const emailError =
    touched.email && !emailValid ? "Please enter a valid email address." : null;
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

    if (!nameValid || !emailValid || !passwordRules.lengthOk || confirmPassword !== password) {
      return;
    }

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
      const sent = res.verificationEmailSent === true;
      setEmailSent(sent);
      setRegisteredEmail(clean);
      setPassword("");
      setConfirmPassword("");
      cooldown.start(sent ? 30 : 0);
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

  if (registeredEmail) {
    /* Post-registration Verification Pending handoff matching Mockup #3 (Desktop) & #9 (Mobile) */
    return (
      <div
        data-auth-composition="register-two-band-studio"
        className="flex min-h-screen flex-col justify-between bg-[#FFF8F0]"
      >
        {/* Top bar */}
        <header className="relative flex items-center justify-center px-5 pt-7 sm:pt-9">
          <button
            type="button"
            onClick={() => {
              focusEmailRef.current = true;
              setRegisteredEmail(null);
              setResendNotice(null);
              setFormError("");
            }}
            aria-label="Back to Create Account"
            className="absolute left-4 top-7 flex h-10 w-10 items-center justify-center rounded-full text-charcoal transition hover:bg-black/5 lg:hidden"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <MfcWordmark tone="light" centered compact />
        </header>

        <main className="mx-auto flex w-full max-w-5xl flex-1 items-center px-5 py-6 sm:px-8">
          <AuthTransitionContainer stepKey="pending" className="w-full">
            <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-10">
              {/* Envelope Artwork */}
              <div className="lg:col-span-5">
                <EnvelopeArtwork className="w-44 sm:w-56 lg:w-72" />
              </div>

              {/* Right Verification Details */}
              <div className="space-y-5 text-center lg:col-span-7 lg:text-left">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F1D5B8] bg-[#FFF1E1] px-3.5 py-1 text-xs font-semibold text-[#C2410C]">
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  Email Verification
                </span>

                <div>
                  <h1 className="font-serif text-[34px] font-bold leading-[1.08] tracking-tight text-[#241309] outline-none sm:text-[44px]">
                    Verify Your
                    <span className="block text-saffron">Email Address</span>
                  </h1>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#4E433A]">
                    {emailSent
                      ? AUTH_MESSAGES.registrationSuccess
                      : AUTH_MESSAGES.registrationEmailNotSent}
                  </p>
                </div>

                {/* Destination Email Box */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EFE0D0] bg-white px-4 py-3.5 text-left shadow-xs">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF2E4] text-saffron">
                      <Mail className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-grey">
                        Verification link sent to
                      </p>
                      <p className="break-all text-sm font-bold text-[#241309]">
                        {registeredEmail}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF0D9] px-3 py-1 text-[11px] font-bold text-[#B45309]">
                    <span className="h-1.5 w-1.5 rounded-full bg-saffron" aria-hidden="true" />
                    {emailSent ? "Pending Verification" : "Needs Resend"}
                  </span>
                </div>

                {/* 3-Step Visual Progress */}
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

                {resendNotice && (
                  <AuthStatusMessage tone={resendNotice.tone}>
                    {resendNotice.text}
                  </AuthStatusMessage>
                )}

                <div className="flex flex-col gap-3 sm:flex-row">
                  <AuthButton
                    onClick={() => void handleResend()}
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

                  <AuthButton
                    variant="outline"
                    onClick={() => {
                      focusEmailRef.current = true;
                      setRegisteredEmail(null);
                      setResendNotice(null);
                      setFormError("");
                    }}
                    className="sm:w-auto"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                    Change email address
                  </AuthButton>
                </div>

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
          </AuthTransitionContainer>
        </main>

        <div>
          <BuildingSketch className="px-4 pb-1" opacityClass="opacity-45" />
          <OrangeBottomWave />
        </div>
      </div>
    );
  }

  const checklist = [
    { met: passwordRules.lengthOk, label: "At least 8 characters" },
    { met: hasLower, label: "One lowercase letter (a–z)" },
    { met: hasUpper, label: "One uppercase letter (A–Z)" },
    { met: hasDigit, label: "One number (0–9)" },
  ];

  return (
    <div
      data-auth-composition="register-two-band-studio"
      className="flex min-h-screen flex-col justify-between bg-[#FFF8F0]"
    >
      {/* Top Editorial Header */}
      <header className="relative mx-auto flex w-full max-w-6xl items-center justify-between px-5 pt-6 sm:px-8 sm:pt-8">
        <div className="flex items-center gap-3">
          <Link
            href={buildAuthHref("/login", safeNext)}
            aria-label="Back to Sign In"
            className="flex h-9 w-9 items-center justify-center rounded-full text-charcoal transition hover:bg-black/5 lg:hidden"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </Link>
          <MfcWordmark tone="light" compact />
        </div>

        <div className="hidden items-center gap-3 sm:flex">
          <span className="text-xs font-medium text-[#4E433A]">
            Already have an account?
          </span>
          <Link
            href={buildAuthHref("/login", safeNext)}
            className="inline-flex min-h-[38px] items-center rounded-full border border-[#D49F75] bg-white px-5 text-xs font-bold text-[#C2410C] transition hover:bg-saffron hover:text-white"
          >
            Sign In
          </Link>
        </div>
      </header>

      {/* Main Two-Column Asymmetric Layout */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-6 sm:px-8 lg:py-8">
        <AuthTransitionContainer stepKey="form">
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-12">
            {/* Left Welcome & Perks + Full Uncropped Biryani */}
            <div className="hidden flex-col justify-between lg:col-span-5 lg:flex">
              <div>
                <div className="flex items-center gap-3">
                  <span aria-hidden="true" className="h-[2px] w-7 bg-saffron" />
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-saffron">
                    Create Your Account
                  </p>
                </div>

                <h2 className="mt-4 font-serif text-[46px] font-bold leading-[1.05] tracking-tight text-[#241309] xl:text-[52px]">
                  Join the
                  <span className="block">MFC Family</span>
                </h2>

                <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-[#4A3E35]">
                  Create your account to order your favourite meals, make table reservations, track orders and unlock exclusive offers.
                </p>

                <ul className="mt-7 space-y-4">
                  {PERKS.map(({ Icon, title, body }) => (
                    <li key={title} className="flex items-center gap-3.5">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FCE6CE] text-[#C2410C]">
                        <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                      </span>
                      <div>
                        <p className="text-sm font-bold text-[#241309]">{title}</p>
                        <p className="text-xs text-[#5C4E43]">{body}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Full uncropped Biryani handi (NOT cut off!) */}
              <div className="mt-8 flex items-end justify-start gap-4">
                <Image
                  src="/images/biryani.webp"
                  alt="Manikanta Food Court signature biryani handi"
                  width={230}
                  height={230}
                  priority
                  className="h-auto w-48 object-contain mix-blend-multiply drop-shadow-[0_14px_24px_rgba(68,32,12,0.14)] xl:w-56"
                />
              </div>
            </div>

            {/* Right Elevated Form Card (Open on mobile) */}
            <section className="lg:col-span-7 lg:rounded-[28px] lg:border lg:border-[#EFE1D2] lg:bg-[#FFFCF8] lg:p-9 lg:shadow-[0_18px_48px_rgba(36,19,9,0.08)]">
              <div className="flex items-center gap-3.5">
                <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,#F97316_0%,#C2410C_100%)] text-white shadow-xs lg:flex">
                  <UserPlus className="h-6 w-6" aria-hidden="true" />
                </span>
                <div>
                  <h1 className="font-serif text-[32px] font-bold leading-tight text-[#241309] outline-none sm:text-[34px] lg:text-[30px]">
                    <span className="lg:hidden">Create Account</span>
                    <span className="hidden lg:inline">Create Your MFC Account</span>
                  </h1>
                  <p className="mt-0.5 text-sm text-[#574E45]">
                    <span className="lg:hidden">
                      Join MFC to order, reserve a table and enjoy exclusive offers.
                    </span>
                    <span className="hidden lg:inline">It takes less than a minute</span>
                  </p>
                  <span
                    aria-hidden="true"
                    className="mt-3 block h-[3px] w-12 rounded-full bg-saffron lg:hidden"
                  />
                </div>
              </div>

              <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
                <AuthTextField
                  id={nameId}
                  name="name"
                  label="Full Name"
                  autoComplete="name"
                  placeholder="Full name"
                  value={name}
                  minLength={2}
                  maxLength={120}
                  valid={nameValid}
                  leftIcon={<User className="h-[18px] w-[18px]" strokeWidth={1.8} />}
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
                  placeholder="Email address"
                  value={email}
                  valid={emailValid}
                  leftIcon={<Mail className="h-[18px] w-[18px]" strokeWidth={1.8} />}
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

                <PasswordField
                  id={passwordId}
                  name="password"
                  label="Password"
                  value={password}
                  autoComplete="new-password"
                  placeholder="Password"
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
                  placeholder="Confirm password"
                  error={confirmError}
                  onChange={(val) => {
                    setConfirmPassword(val);
                    if (formError) setFormError("");
                  }}
                  onBlur={() => setTouched((t) => ({ ...t, confirm: true }))}
                />

                {/* Warm Peach Password Requirements Box */}
                <div
                  id={reqsId}
                  className="rounded-2xl border border-[#F3DFCA] bg-[#FFF0DF] p-4"
                >
                  <div className="mb-2.5 flex items-center gap-2 text-xs font-bold text-[#241309]">
                    <ShieldCheck className="h-4 w-4 text-saffron" aria-hidden="true" />
                    <span>Password must have:</span>
                  </div>
                  <ul className="grid grid-cols-1 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-2">
                    {checklist.map((item) => (
                      <li
                        key={item.label}
                        className={`flex items-center gap-2 ${
                          item.met ? "font-semibold text-[#3C700A]" : "text-[#574E45]"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                            item.met
                              ? "bg-[#4D8B0E]/15 text-[#4D8B0E]"
                              : "border border-[#C9B7A5]"
                          }`}
                        >
                          {item.met && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                        </span>
                        <span>{item.label}</span>
                      </li>
                    ))}
                  </ul>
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

                <AuthButton
                  type="submit"
                  loading={submitting}
                  loadingLabel="Creating account…"
                >
                  <span>Create Account</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </AuthButton>

                <p className="pt-1 text-center text-sm text-[#3D2E25]">
                  Already have an account?{" "}
                  <Link
                    href={buildAuthHref("/login", safeNext)}
                    className="font-bold text-[#C2410C] hover:underline"
                  >
                    Sign In
                  </Link>
                </p>

                {/* Desktop Next Step Note */}
                <div className="hidden items-start gap-3 rounded-2xl border border-[#F2DFCA] bg-[#FFF4E8] p-3.5 lg:flex">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-saffron shadow-xs">
                    <Mail className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-[#241309]">
                      Next Step: Verify Your Email
                    </p>
                    <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#5C4E43]">
                      After creating your account, we&apos;ll send a verification link to your email address. Please verify it to start ordering from MFC.
                    </p>
                  </div>
                </div>
              </form>
            </section>
          </div>
        </AuthTransitionContainer>
      </main>

      <OrangeBottomWave />
    </div>
  );
}
