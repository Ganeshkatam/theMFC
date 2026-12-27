"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  ConciergeBell,
  Eye,
  EyeOff,
  Gift,
  Lock,
  Mail,
  MousePointerClick,
  Pencil,
  RefreshCw,
  User,
  UserPlus,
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
  AuthTransitionContainer,
  InlineFieldError,
  evaluatePasswordRules,
  useCooldown,
} from "@/components/auth/primitives";
import { useToast } from "@/components/feedback/ToastProvider";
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
  const termsId = useId();
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const inFlightRef = useRef(false);
  const resendInFlightRef = useRef(false);
  const focusEmailRef = useRef(false);
  const cooldown = useCooldown(0);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const toast = useToast();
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
  const termsError =
    touched.terms && !acceptedTerms
      ? "Please accept the Terms and Conditions and Privacy Policy to continue."
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlightRef.current) return;
    setTouched({ name: true, email: true, password: true, confirm: true, terms: true });
    setFormError("");
    setIsDuplicate(false);

    if (
      !nameValid ||
      !emailValid ||
      !passwordRules.lengthOk ||
      confirmPassword !== password ||
      !acceptedTerms
    ) {
      return;
    }

    inFlightRef.current = true;
    setSubmitting(true);
    try {
      const clean = email.trim().toLowerCase();
      const res = await register(name.trim(), clean, password, true);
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
      if (sent) {
        toast.success(AUTH_MESSAGES.verificationEmailSent);
      } else {
        toast.warning(AUTH_MESSAGES.verificationEmailFailed);
      }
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
        code?: string;
        alreadyVerified?: boolean;
        error?: string;
        emailSent?: boolean;
        message?: string;
      };
      if (res.ok && (data.alreadyVerified === true || data.code === "EMAIL_ALREADY_VERIFIED")) {
        toast.success(data.message || "Your email is already verified. You can sign in now.");
        setResendNotice({
          tone: "success",
          text: data.message || "Your email is already verified. You can sign in now.",
        });
        return;
      }
      if (res.ok && data.emailSent !== false) {
        setEmailSent(true);
        cooldown.start(30);
        setResendNotice({
          tone: "success",
          text: AUTH_MESSAGES.verificationEmailSent,
        });
        toast.success(AUTH_MESSAGES.verificationEmailSent);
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
    /* Post-registration Verification Pending handoff */
    return (
      <div
        data-auth-composition="register-two-band-studio"
        className="flex min-h-screen flex-col justify-between bg-[#FCF6EA] lg:h-dvh lg:overflow-hidden"
      >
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
              <div className="lg:col-span-5">
                <EnvelopeArtwork className="w-44 sm:w-56 lg:w-72" />
              </div>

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

                {resendNotice?.tone === "error" && (
                  <AuthStatusMessage tone="error">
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
          <BuildingSketch className="px-4 pb-1" opacityClass="opacity-90" />
          <OrangeBottomWave />
        </div>
      </div>
    );
  }

  return (
    <div
      data-auth-composition="register-two-band-studio"
      className="relative flex min-h-screen flex-col justify-between overflow-x-clip bg-[#FCF6EA]"
    >
      {/* User's Exact Warm Cream Desktop Background (leaves, MFC sketch, stone table & orange waves) */}
      <Image
        src="/images/auth/signup-desktop-bg.webp"
        alt=""
        fill
        priority
        sizes="(max-width: 1023px) 0vw, 100vw"
        aria-hidden="true"
        className="pointer-events-none hidden select-none object-cover object-bottom lg:block"
      />

      {/* Top Editorial Header */}
      <header className="relative z-10 mx-auto flex w-full max-w-[1280px] shrink-0 items-center justify-between px-5 pt-4 sm:px-8 sm:pt-4 lg:px-12 lg:pt-3.5">
        {/* Mobile/Tablet: Back arrow on left + centered MFC lockup */}
        <Link
          href={buildAuthHref("/login", safeNext)}
          aria-label="Back to Sign In"
          className="absolute left-4 top-4 flex h-10 w-10 items-center justify-center rounded-full text-[#241309] transition hover:bg-black/5 lg:hidden"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </Link>

        <div className="mx-auto lg:mx-0">
          <MfcWordmark tone="light" compact showSwoosh />
        </div>

        <div className="hidden items-center gap-3 lg:flex">
          <span className="text-[13px] font-medium text-[#3D2E25]">
            Already have an account?
          </span>
          <Link
            href={buildAuthHref("/login", safeNext)}
            className="inline-flex min-h-[36px] items-center rounded-full border border-[#B8885C] bg-white/90 px-5 text-[13px] font-bold text-[#C2410C] transition hover:bg-saffron hover:text-white"
          >
            Sign In
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto flex w-full max-w-[1280px] flex-1 items-center px-6 py-4 sm:px-8 lg:min-h-0 lg:px-12 lg:py-2">
        <AuthTransitionContainer stepKey="form" className="w-full">
          <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-8">
            {/* Desktop Left Column: Join the MFC Family + Perks + Full Uncropped Biryani */}
            <div className="hidden flex-col justify-between lg:col-span-6 lg:flex">
              <div>
                <div className="flex items-center gap-3">
                  <span aria-hidden="true" className="h-[2px] w-9 bg-saffron" />
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-saffron">
                    Create Your Account
                  </p>
                </div>

                <h2 className="mt-2 font-serif text-[38px] font-bold leading-[1.03] tracking-tight text-[#241309] xl:text-[48px]">
                  Join the
                  <span className="block">MFC Family</span>
                </h2>

                <p className="mt-2 max-w-md text-[13.5px] leading-relaxed text-[#3D2E25] xl:text-[14.5px]">
                  Create your account to order your favourite meals, make table reservations, track orders and unlock exclusive offers.
                </p>

                <ul className="mt-3 space-y-2 xl:mt-4 xl:space-y-2.5">
                  {PERKS.map(({ Icon, title, body }) => (
                    <li key={title} className="flex items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FCE5C8]/90 text-[#C2410C] xl:h-10 xl:w-10">
                        <Icon className="h-[17px] w-[17px]" strokeWidth={1.8} aria-hidden="true" />
                      </span>
                      <div>
                        <p className="text-[13.5px] font-bold text-[#241309]">{title}</p>
                        <p className="text-[11px] text-[#4E433A]">{body}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              {/* User's Exact Full Uncropped Copper Biryani Handi shifted gently left (inside viewport padding) */}
              <div className="mt-3 max-w-[290px] lg:-ml-4 xl:-ml-6 xl:mt-4 xl:max-w-[355px]">
                <Image
                  src="/images/auth/signup-biryani.webp"
                  alt="Hyderabadi chicken dum biryani in a copper handi with red onion rings, lemon, and fresh mint"
                  width={500}
                  height={333}
                  priority
                  sizes="(max-width: 1023px) 0vw, 355px"
                  className="h-auto max-h-[27dvh] w-full object-contain drop-shadow-[0_14px_24px_rgba(68,32,12,0.22)]"
                />
              </div>
            </div>

            {/* Right Elevated Form Card (Desktop) / Open Cream Column (Mobile & Tablet) */}
            <section className="mx-auto w-full max-w-[460px] lg:col-span-6 lg:max-w-[520px] lg:rounded-[26px] lg:border lg:border-[#EFE1D2] lg:bg-[#FFFCF8]/96 lg:px-7 lg:py-4 lg:shadow-[0_20px_54px_rgba(36,19,9,0.10)] xl:px-8 xl:py-6">
              <div className="flex items-center gap-3">
                <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,#F97316_0%,#C2410C_100%)] text-white shadow-xs lg:flex">
                  <UserPlus className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h1 className="font-serif text-[32px] font-bold leading-tight text-[#241309] outline-none sm:text-[36px] lg:text-[27px]">
                    <span className="lg:hidden">Create Account</span>
                    <span className="hidden lg:inline">Create Your MFC Account</span>
                  </h1>
                  <p className="mt-1 text-[14.5px] leading-snug text-[#4E433A] lg:mt-0.5 lg:text-xs lg:text-[#574E45]">
                    <span className="lg:hidden">
                      Join MFC to order, reserve a table and enjoy exclusive offers.
                    </span>
                    <span className="hidden lg:inline">It takes less than a minute</span>
                  </p>
                  <span
                    aria-hidden="true"
                    className="mt-2.5 block h-[3px] w-14 rounded-full bg-saffron lg:hidden"
                  />
                </div>
              </div>

              <form onSubmit={handleSubmit} className="mt-4 space-y-3" noValidate>
                {/* Full Name */}
                <div>
                  <label
                    htmlFor={nameId}
                    className="sr-only lg:not-sr-only lg:mb-1 lg:block lg:text-xs lg:font-bold lg:text-[#241309]"
                  >
                    Full Name <span className="hidden text-saffron lg:inline">*</span>
                  </label>
                  <div className="relative">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#2E2219]"
                    >
                      <User className="h-[18px] w-[18px]" strokeWidth={1.7} />
                    </span>
                    <input
                      id={nameId}
                      name="name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      autoComplete="name"
                      placeholder="Full name"
                      value={name}
                      aria-invalid={nameError ? true : undefined}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (formError) setFormError("");
                      }}
                      onBlur={() => setTouched((t) => ({ ...t, name: true }))}
                      className={`min-h-[44px] w-full rounded-[12px] border bg-[#FFFCF8] pl-11 pr-10 text-base sm:text-sm text-[#241309] outline-none transition placeholder:text-[#574E45] focus:bg-white focus:ring-2 ${
                        nameError
                          ? "border-[#dc2626] focus:border-[#dc2626] focus:ring-[#dc2626]/15"
                          : nameValid
                            ? "border-[#4D8B0E] focus:border-[#4D8B0E] focus:ring-[#4D8B0E]/15"
                            : "border-[#9C9288] focus:border-saffron focus:ring-saffron/15"
                      }`}
                    />
                    {nameValid && !nameError && (
                      <Check
                        aria-hidden="true"
                        className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4D8B0E]"
                        strokeWidth={2.6}
                      />
                    )}
                  </div>
                  <InlineFieldError id={`${nameId}-error`} message={nameError} />
                </div>

                {/* Email Address */}
                <div>
                  <label
                    htmlFor={emailId}
                    className="sr-only lg:not-sr-only lg:mb-1 lg:block lg:text-xs lg:font-bold lg:text-[#241309]"
                  >
                    Email Address <span className="hidden text-saffron lg:inline">*</span>
                  </label>
                  <div className="relative">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#2E2219]"
                    >
                      <Mail className="h-[18px] w-[18px]" strokeWidth={1.7} />
                    </span>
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
                      placeholder="Email address"
                      value={email}
                      aria-invalid={emailError ? true : undefined}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (formError) {
                          setFormError("");
                          setIsDuplicate(false);
                        }
                      }}
                      onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                      className={`min-h-[44px] w-full rounded-[12px] border bg-[#FFFCF8] pl-11 pr-10 text-base sm:text-sm text-[#241309] outline-none transition placeholder:text-[#574E45] focus:bg-white focus:ring-2 ${
                        emailError
                          ? "border-[#dc2626] focus:border-[#dc2626] focus:ring-[#dc2626]/15"
                          : emailValid
                            ? "border-[#4D8B0E] focus:border-[#4D8B0E] focus:ring-[#4D8B0E]/15"
                            : "border-[#9C9288] focus:border-saffron focus:ring-saffron/15"
                      }`}
                    />
                    {emailValid && !emailError && (
                      <Check
                        aria-hidden="true"
                        className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4D8B0E]"
                        strokeWidth={2.6}
                      />
                    )}
                  </div>
                  <InlineFieldError id={`${emailId}-error`} message={emailError} />
                </div>

                {/* Password */}
                <div>
                  <label
                    htmlFor={passwordId}
                    className="sr-only lg:not-sr-only lg:mb-1 lg:block lg:text-xs lg:font-bold lg:text-[#241309]"
                  >
                    Password <span className="hidden text-saffron lg:inline">*</span>
                  </label>
                  <div className="relative">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#2E2219]"
                    >
                      <Lock className="h-[18px] w-[18px]" strokeWidth={1.7} />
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
                      aria-describedby={passwordError ? `${passwordId}-error` : undefined}
                      aria-invalid={passwordError ? true : undefined}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (formError) setFormError("");
                      }}
                      onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                      className={`min-h-[44px] w-full rounded-[12px] border bg-[#FFFCF8] pl-11 pr-11 text-base sm:text-sm text-[#241309] outline-none transition placeholder:text-[#574E45] focus:bg-white focus:ring-2 ${
                        passwordError
                          ? "border-[#dc2626] focus:border-[#dc2626] focus:ring-[#dc2626]/15"
                          : "border-[#9C9288] focus:border-saffron focus:ring-saffron/15"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                      className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-[#2E2219] hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                    >
                      {showPassword ? (
                        <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
                      ) : (
                        <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <InlineFieldError id={`${passwordId}-error`} message={passwordError} />
                </div>

                {/* Confirm Password */}
                <div>
                  <label
                    htmlFor={confirmId}
                    className="sr-only lg:not-sr-only lg:mb-1 lg:block lg:text-xs lg:font-bold lg:text-[#241309]"
                  >
                    Confirm Password <span className="hidden text-saffron lg:inline">*</span>
                  </label>
                  <div className="relative">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#2E2219]"
                    >
                      <Lock className="h-[18px] w-[18px]" strokeWidth={1.7} />
                    </span>
                    <input
                      id={confirmId}
                      name="confirmPassword"
                      type={showConfirm ? "text" : "password"}
                      required
                      minLength={8}
                      maxLength={128}
                      autoComplete="new-password"
                      placeholder="Confirm password"
                      value={confirmPassword}
                      aria-invalid={confirmError ? true : undefined}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (formError) setFormError("");
                      }}
                      onBlur={() => setTouched((t) => ({ ...t, confirm: true }))}
                      className={`min-h-[44px] w-full rounded-[12px] border bg-[#FFFCF8] pl-11 pr-11 text-base sm:text-sm text-[#241309] outline-none transition placeholder:text-[#574E45] focus:bg-white focus:ring-2 ${
                        confirmError
                          ? "border-[#dc2626] focus:border-[#dc2626] focus:ring-[#dc2626]/15"
                          : "border-[#9C9288] focus:border-saffron focus:ring-saffron/15"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((v) => !v)}
                      aria-label={showConfirm ? "Hide password" : "Show password"}
                      aria-pressed={showConfirm}
                      className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-[#2E2219] hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                    >
                      {showConfirm ? (
                        <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
                      ) : (
                        <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <InlineFieldError id={`${confirmId}-error`} message={confirmError} />
                </div>

                {/* Policy Acceptance */}
                <div className="pt-0.5">
                  <label
                    htmlFor={termsId}
                    className="flex cursor-pointer items-start gap-2.5 text-[12px] leading-snug text-[#4E433A]"
                  >
                    <input
                      id={termsId}
                      type="checkbox"
                      checked={acceptedTerms}
                      aria-invalid={termsError ? true : undefined}
                      onChange={(e) => {
                        setAcceptedTerms(e.target.checked);
                        if (e.target.checked) setTouched((t) => ({ ...t, terms: false }));
                      }}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#9C9288] accent-[#EA580C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                    />
                    <span>
                      I agree to the{" "}
                      <Link
                        href="/terms-and-conditions"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-[#C2410C] underline-offset-2 hover:underline"
                      >
                        Terms and Conditions
                      </Link>{" "}
                      and{" "}
                      <Link
                        href="/privacy-policy"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-[#C2410C] underline-offset-2 hover:underline"
                      >
                        Privacy Policy
                      </Link>
                      .
                    </span>
                  </label>
                  <InlineFieldError id={`${termsId}-error`} message={termsError} />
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
                  className="min-h-[46px] text-[15px]"
                >
                  <span>Create Account</span>
                  <ArrowRight className="hidden h-4 w-4 lg:inline" aria-hidden="true" />
                </AuthButton>

                {/* Desktop "or" divider */}
                <div className="hidden items-center gap-3 pt-0.5 lg:flex">
                  <span aria-hidden="true" className="h-px flex-1 bg-[#E5D6C6]" />
                  <span className="text-xs font-medium text-[#574E45]">or</span>
                  <span aria-hidden="true" className="h-px flex-1 bg-[#E5D6C6]" />
                </div>

                <p className="pt-0.5 text-center text-[14px] text-[#241309]">
                  Already have an account?{" "}
                  <Link
                    href={buildAuthHref("/login", safeNext)}
                    className="font-bold text-[#C2410C] hover:underline"
                  >
                    Sign In
                  </Link>
                </p>
              </form>
            </section>
          </div>
        </AuthTransitionContainer>
      </main>

      {/* Mobile & Tablet Orange Bottom Wave (Desktop uses signup-desktop-bg.webp wave!) */}
      <OrangeBottomWave className="lg:hidden" />
    </div>
  );
}
