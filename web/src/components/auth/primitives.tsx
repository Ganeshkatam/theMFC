"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  Loader2,
  Lock,
} from "lucide-react";

/**
 * Reusable functional authentication primitives.
 * They intentionally impose NO shared page layout or card structure so each
 * route owns its own visual composition.
 */

export function MfcBrandMark({
  tone = "dark",
  compact = false,
}: {
  tone?: "dark" | "light";
  compact?: boolean;
}) {
  const accent = tone === "dark" ? "text-[#F97316]" : "text-saffron";
  const primary = tone === "dark" ? "text-white" : "text-charcoal";
  const divider = tone === "dark" ? "bg-white/25" : "bg-[#E6D5C5]";

  return (
    <Link
      href="/"
      className="inline-flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-saffron"
    >
      <div className="flex flex-col items-center leading-none">
        <svg
          viewBox="0 0 64 22"
          fill="none"
          aria-hidden="true"
          className={`mb-0.5 ${compact ? "h-3.5 w-8" : "h-4 w-10"} ${accent}`}
        >
          <path
            d="M21 18.5C16.8 18.5 13.5 15.6 13.5 12C13.5 9 15.7 6.6 18.6 6.2C20.1 3.1 23.1 1.2 26.6 1.2C28.8 1.2 30.8 2 32 3.3C33.2 2 35.2 1.2 37.4 1.2C40.9 1.2 43.9 3.1 45.4 6.2C48.3 6.6 50.5 9 50.5 12C50.5 15.6 47.2 18.5 43 18.5H21Z"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinejoin="round"
          />
        </svg>
        <span
          className={`font-serif font-bold leading-none ${
            compact ? "text-xl" : "text-2xl"
          } ${accent}`}
        >
          MFC
        </span>
      </div>
      <span aria-hidden="true" className={`w-px ${compact ? "h-7" : "h-9"} ${divider}`} />
      <div className="flex flex-col leading-tight">
        <span className={`font-bold ${compact ? "text-xs" : "text-sm"} ${primary}`}>
          Manikanta Food Court
        </span>
        <span className={`text-[10px] font-bold uppercase tracking-[0.2em] ${accent}`}>
          Restaurant
        </span>
      </div>
    </Link>
  );
}

export function InlineFieldError({
  id,
  message,
}: {
  id: string;
  message?: string | null;
}) {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-[#b81429]"
    >
      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

export function AuthTextField({
  id,
  name,
  label,
  type = "text",
  value,
  onChange,
  onBlur,
  autoComplete,
  placeholder,
  required = true,
  minLength,
  maxLength,
  error,
  errorId,
  describedBy,
  hint,
  hintId,
  inputRef,
  tone = "warm",
  disabled = false,
  labelRight,
  leftIcon,
  valid = false,
}: {
  id: string;
  name: string;
  label: string;
  type?: "text" | "email";
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  autoComplete?: string;
  placeholder?: string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  error?: string | null;
  errorId?: string;
  describedBy?: string;
  hint?: string;
  hintId?: string;
  inputRef?: React.Ref<HTMLInputElement>;
  tone?: "warm" | "clean";
  disabled?: boolean;
  labelRight?: React.ReactNode;
  leftIcon?: React.ReactNode;
  valid?: boolean;
}) {
  const isEmail = type === "email";
  const resolvedErrorId = errorId || `${id}-error`;
  const resolvedHintId = hintId || `${id}-hint`;
  const ariaDescribedBy =
    [describedBy, hint ? resolvedHintId : undefined, error ? resolvedErrorId : undefined]
      .filter(Boolean)
      .join(" ") || undefined;

  const surfaceClass = valid
    ? "bg-white border-[#4D8B0E] focus:border-[#4D8B0E] focus:ring-[#4D8B0E]/15"
    : tone === "clean"
      ? "bg-white border-[#D9D5CE] focus:border-charcoal focus:ring-charcoal/10"
      : "bg-[#FFFDF9] border-[#B8AEA4] focus:border-saffron focus:bg-white focus:ring-saffron/15";

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-bold text-charcoal">
          {label}
          {required && <span className="ml-0.5 text-saffron">*</span>}
        </label>
        {labelRight}
      </div>
      <div className="relative">
        {leftIcon && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#4A433C]"
          >
            {leftIcon}
          </span>
        )}
        <input
          ref={inputRef}
          id={id}
          name={name}
          type={type}
          required={required}
          minLength={minLength}
          maxLength={maxLength}
          disabled={disabled}
          autoComplete={autoComplete}
          autoCorrect={isEmail ? "off" : undefined}
          autoCapitalize={isEmail ? "none" : undefined}
          spellCheck={isEmail ? false : undefined}
          placeholder={placeholder}
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={ariaDescribedBy}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          className={`min-h-[48px] w-full rounded-xl border text-base sm:text-sm text-charcoal outline-none transition placeholder:text-[#7A7067] focus:ring-2 disabled:opacity-60 ${
            leftIcon ? "pl-11" : "pl-3.5"
          } ${valid ? "pr-10" : "pr-3.5"} ${
            error
              ? "border-[#dc2626] bg-[#FFFBFB] focus:border-[#dc2626] focus:ring-[#dc2626]/15"
              : surfaceClass
          }`}
        />
        {valid && !error && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[#4D8B0E]"
          >
            <Check className="h-4 w-4" strokeWidth={2.5} />
          </span>
        )}
      </div>
      {hint && !error && (
        <p id={resolvedHintId} className="mt-1.5 text-xs text-grey">
          {hint}
        </p>
      )}
      <InlineFieldError id={resolvedErrorId} message={error} />
    </div>
  );
}

export function PasswordField({
  id,
  name = "password",
  label,
  value,
  onChange,
  onBlur,
  autoComplete,
  placeholder,
  required = true,
  minLength = 8,
  maxLength = 128,
  error,
  errorId,
  describedBy,
  labelRight,
  tone = "warm",
  disabled = false,
  showLockIcon = true,
}: {
  id: string;
  name?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  autoComplete: "current-password" | "new-password";
  placeholder?: string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  error?: string | null;
  errorId?: string;
  describedBy?: string;
  labelRight?: React.ReactNode;
  tone?: "warm" | "clean";
  disabled?: boolean;
  showLockIcon?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const resolvedErrorId = errorId || `${id}-error`;
  const ariaDescribedBy =
    [describedBy, error ? resolvedErrorId : undefined].filter(Boolean).join(" ") ||
    undefined;

  const surfaceClass =
    tone === "clean"
      ? "bg-white border-[#D9D5CE] focus:border-charcoal focus:ring-charcoal/10"
      : "bg-[#FFFDF9] border-[#B8AEA4] focus:border-saffron focus:bg-white focus:ring-saffron/15";

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-bold text-charcoal">
          {label}
          {required && <span className="ml-0.5 text-saffron">*</span>}
        </label>
        {labelRight}
      </div>

      <div className="relative">
        {showLockIcon && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#4A433C]"
          >
            <Lock className="h-[18px] w-[18px]" strokeWidth={1.8} />
          </span>
        )}
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          required={required}
          minLength={minLength}
          maxLength={maxLength}
          disabled={disabled}
          autoComplete={autoComplete}
          placeholder={placeholder}
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={ariaDescribedBy}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          className={`min-h-[48px] w-full rounded-xl border pr-12 text-base sm:text-sm text-charcoal outline-none transition placeholder:text-[#7A7067] focus:ring-2 disabled:opacity-60 ${
            showLockIcon ? "pl-11" : "pl-3.5"
          } ${
            error
              ? "border-[#dc2626] bg-[#FFFBFB] focus:border-[#dc2626] focus:ring-[#dc2626]/15"
              : surfaceClass
          }`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-grey transition hover:bg-black/5 hover:text-charcoal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
        >
          {visible ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>
      <InlineFieldError id={resolvedErrorId} message={error} />
    </div>
  );
}

export function evaluatePasswordRules(password: string) {
  return {
    lengthOk: password.length >= 8 && password.length <= 128,
    hasLetter: /[A-Za-z]/.test(password),
    hasMixedCase: /[a-z]/.test(password) && /[A-Z]/.test(password),
    hasNumberOrSymbol: /\d/.test(password) || /[^A-Za-z0-9]/.test(password),
    strongLength: password.length >= 12,
  };
}

export function evaluatePasswordStrength(password: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  barClass: string;
} {
  if (!password) {
    return { score: 0, label: "", barClass: "bg-[#E6D5C5]" };
  }
  const r = evaluatePasswordRules(password);
  let score = 0;
  if (r.lengthOk) score += 1;
  if (r.strongLength) score += 1;
  if (r.hasMixedCase) score += 1;
  if (r.hasNumberOrSymbol) score += 1;
  const clamped = Math.min(4, Math.max(1, score)) as 1 | 2 | 3 | 4;
  if (clamped === 1) return { score: 1, label: "Easy to guess", barClass: "bg-[#dc2626]" };
  if (clamped === 2) return { score: 2, label: "Fair", barClass: "bg-[#d97706]" };
  if (clamped === 3) return { score: 3, label: "Good", barClass: "bg-[#ea580c]" };
  return { score: 4, label: "Strong", barClass: "bg-[#15803d]" };
}

export function PasswordRequirements({
  id,
  password,
  variant = "compact",
}: {
  id?: string;
  password: string;
  variant?: "compact" | "detailed";
}) {
  const r = evaluatePasswordRules(password);
  const strength = evaluatePasswordStrength(password);
  const rules = [
    { met: r.lengthOk, label: "8 to 128 characters", required: true },
    { met: r.hasMixedCase, label: "Uppercase and lowercase letters", required: false },
    { met: r.hasNumberOrSymbol, label: "At least one number or symbol", required: false },
  ];

  return (
    <div id={id} className={variant === "detailed" ? "space-y-3" : "space-y-2"}>
      {password.length > 0 && (
        <div className="flex items-center gap-2">
          <div className="grid flex-1 grid-cols-4 gap-1" aria-hidden="true">
            {[1, 2, 3, 4].map((step) => (
              <span
                key={step}
                className={`h-1.5 rounded-full transition-colors ${
                  step <= strength.score ? strength.barClass : "bg-[#E6DFD5]"
                }`}
              />
            ))}
          </div>
          <span className="text-[11px] font-semibold text-charcoal">
            {strength.label}
          </span>
        </div>
      )}

      <ul
        className={
          variant === "detailed"
            ? "space-y-2 text-xs"
            : "flex flex-wrap gap-x-4 gap-y-1.5 text-[11px]"
        }
      >
        {rules.map((rule) => (
          <li
            key={rule.label}
            className={`flex items-center gap-1.5 ${
              rule.met ? "font-semibold text-[#15803d]" : "text-grey"
            }`}
          >
            <span
              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                rule.met ? "bg-[#15803d]/15 text-[#15803d]" : "bg-[#EAE5DC] text-grey"
              }`}
              aria-hidden="true"
            >
              <Check className="h-2.5 w-2.5" />
            </span>
            <span>
              {rule.label}
              {!rule.required && variant === "detailed" ? " (recommended)" : ""}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AuthButton({
  type = "button",
  variant = "primary",
  loading = false,
  loadingLabel,
  disabled = false,
  onClick,
  className = "",
  children,
}: {
  type?: "button" | "submit";
  variant?: "primary" | "dark" | "outline" | "ghost";
  loading?: boolean;
  loadingLabel?: string;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  const styles =
    variant === "primary"
      ? "bg-[linear-gradient(90deg,#D95E18_0%,#B83B0B_100%)] text-white shadow-[0_8px_22px_rgba(184,59,11,0.28)] hover:brightness-105"
      : variant === "dark"
        ? "bg-[#18181b] text-white shadow-xs hover:bg-[#2a2a30]"
        : variant === "outline"
          ? "border border-[#D5C3B1] bg-white text-charcoal hover:border-saffron hover:text-saffron"
          : "bg-transparent text-grey hover:bg-black/5 hover:text-charcoal";

  return (
    <button
      type={type}
      disabled={disabled || loading}
      onClick={onClick}
      className={`inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full px-6 text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron disabled:cursor-not-allowed disabled:opacity-60 ${styles} ${className}`}
    >
      {loading && <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />}
      <span className="inline-flex items-center justify-center gap-2">
        {loading && loadingLabel ? loadingLabel : children}
      </span>
    </button>
  );
}

export function AuthStatusMessage({
  id,
  tone,
  title,
  children,
  className = "",
}: {
  id?: string;
  tone: "error" | "success" | "info" | "warning";
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const styles =
    tone === "error"
      ? "border-[#F3C8CD] bg-[#FCECED] text-[#8E1B28]"
      : tone === "success"
        ? "border-[#C4E4CE] bg-[#EDF8F1] text-[#14532D]"
        : tone === "warning"
          ? "border-[#F3D7B3] bg-[#FFF5E8] text-[#8A4606]"
          : "border-[#E6D5C5] bg-[#FFF8F1] text-[#5C4940]";

  const Icon =
    tone === "error" ? AlertCircle : tone === "success" ? CheckCircle2 : Info;

  return (
    <div
      id={id}
      role={tone === "error" ? "alert" : "status"}
      aria-live={tone === "error" ? "assertive" : "polite"}
      className={`mfc-auth-alert flex items-start gap-2.5 rounded-xl border p-3.5 text-xs leading-relaxed ${styles} ${className}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-bold">{title}</p>}
        <div className={title ? "mt-0.5" : ""}>{children}</div>
      </div>
    </div>
  );
}

export function AuthLoadingIndicator({
  title,
  subtitle,
  showProgressBar = true,
}: {
  title: string;
  subtitle?: string;
  showProgressBar?: boolean;
}) {
  const prefersReduced = useReducedMotion();
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center py-6 text-center"
    >
      <div className="relative flex h-14 w-14 items-center justify-center rounded-full bg-[#FFF0E0]">
        <Loader2 className="h-8 w-8 animate-spin text-saffron motion-reduce:animate-none" aria-hidden="true" />
      </div>
      <p className="mt-4 text-base font-bold text-charcoal">{title}</p>
      {subtitle && <p className="mt-1 text-sm text-grey">{subtitle}</p>}
      {showProgressBar && (
        <div className="mt-5 h-1.5 w-full max-w-[240px] overflow-hidden rounded-full bg-[#EAE3DA]">
          <motion.div
            initial={prefersReduced ? { x: "0%" } : { x: "-100%" }}
            animate={prefersReduced ? { x: "0%" } : { x: "180%" }}
            transition={
              prefersReduced
                ? { duration: 0 }
                : { duration: 1.25, repeat: Infinity, ease: "easeInOut" }
            }
            className="h-full w-1/2 rounded-full bg-[linear-gradient(90deg,#F97316_0%,#C2410C_100%)]"
          />
        </div>
      )}
    </div>
  );
}

export function AuthTransitionContainer({
  stepKey,
  focusHeadingOnChange = true,
  className = "",
  children,
}: {
  stepKey: string;
  focusHeadingOnChange?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const initialKeyRef = useRef(stepKey);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!focusHeadingOnChange) return;
    if (initialKeyRef.current === stepKey) return;
    initialKeyRef.current = stepKey;
    const heading =
      containerRef.current?.querySelector<HTMLElement>("h1") ||
      containerRef.current?.querySelector<HTMLElement>("h2");
    if (heading) {
      if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
      heading.classList.add("outline-none");
      heading.focus({ preventScroll: false });
    }
  }, [stepKey, focusHeadingOnChange]);

  return (
    <motion.div
      ref={containerRef}
      key={stepKey}
      initial={prefersReduced ? false : { opacity: 0, y: 12, scale: 0.992 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={
        prefersReduced
          ? { duration: 0 }
          : { duration: 0.28, ease: [0.22, 1, 0.36, 1] }
      }
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function useCooldown(initialSeconds = 0) {
  const [remaining, setRemaining] = useState(initialSeconds);

  useEffect(() => {
    if (remaining <= 0) return;
    const timer = window.setInterval(() => {
      setRemaining((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [remaining]);

  return {
    remaining,
    isCoolingDown: remaining > 0,
    start: (seconds = 30) => setRemaining(seconds),
  };
}
