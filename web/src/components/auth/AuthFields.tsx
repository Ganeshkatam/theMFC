"use client";

import React, { useState } from "react";
import { AlertCircle, CheckCircle2, Eye, EyeOff, Info } from "lucide-react";

export function evaluatePasswordStrength(password: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  barClass: string;
} {
  if (!password) {
    return { score: 0, label: "", barClass: "bg-[#E6D5C5]" };
  }
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;

  const clamped = Math.min(4, Math.max(1, score)) as 1 | 2 | 3 | 4;
  if (clamped === 1) return { score: 1, label: "Easy to guess", barClass: "bg-[#dc2626]" };
  if (clamped === 2) return { score: 2, label: "Fair", barClass: "bg-[#d97706]" };
  if (clamped === 3) return { score: 3, label: "Good", barClass: "bg-[#ea580c]" };
  return { score: 4, label: "Strong", barClass: "bg-[#15803d]" };
}

interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  placeholder?: string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  invalid?: boolean;
  describedBy?: string;
  showStrength?: boolean;
  labelRight?: React.ReactNode;
}

export function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  placeholder,
  required = true,
  minLength = 8,
  maxLength = 128,
  invalid = false,
  describedBy,
  showStrength = false,
  labelRight,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const strength = showStrength ? evaluatePasswordStrength(value) : null;
  const hintId = showStrength ? `${id}-strength` : undefined;
  const ariaDescribedBy = [describedBy, hintId].filter(Boolean).join(" ") || undefined;

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-bold text-charcoal">
          {label}
        </label>
        {labelRight}
      </div>

      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          required={required}
          minLength={minLength}
          maxLength={maxLength}
          autoComplete={autoComplete}
          placeholder={placeholder}
          value={value}
          aria-invalid={invalid || undefined}
          aria-describedby={ariaDescribedBy}
          onChange={(e) => onChange(e.target.value)}
          className={`min-h-[46px] w-full rounded-xl border bg-[#FFFDF9] px-3.5 pr-11 text-sm text-charcoal outline-none transition placeholder:text-grey/70 focus:bg-white ${
            invalid
              ? "border-[#dc2626] focus:border-[#dc2626] focus:ring-2 focus:ring-[#dc2626]/15"
              : "border-[#E6D5C5] focus:border-saffron focus:ring-2 focus:ring-saffron/15"
          }`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-grey transition hover:bg-[#FAF1E6] hover:text-charcoal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
        >
          {visible ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {showStrength && strength && (
        <div id={hintId} className="mt-2 space-y-1.5">
          {value.length > 0 && (
            <div className="flex items-center gap-2">
              <div className="grid flex-1 grid-cols-4 gap-1" aria-hidden="true">
                {[1, 2, 3, 4].map((step) => (
                  <span
                    key={step}
                    className={`h-1.5 rounded-full transition-colors ${
                      step <= strength.score ? strength.barClass : "bg-[#EFE3D7]"
                    }`}
                  />
                ))}
              </div>
              <span className="text-[11px] font-semibold text-[#5C4940]">
                {strength.label}
              </span>
            </div>
          )}
          <p className="text-[11px] text-grey">
            Use at least 8 characters. A mix of letters and numbers works best.
          </p>
        </div>
      )}
    </div>
  );
}

export function AuthAlert({
  id,
  tone,
  title,
  children,
}: {
  id?: string;
  tone: "error" | "success" | "info" | "warning";
  title?: string;
  children: React.ReactNode;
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
    tone === "error"
      ? AlertCircle
      : tone === "success"
        ? CheckCircle2
        : Info;

  return (
    <div
      id={id}
      role={tone === "error" ? "alert" : "status"}
      aria-live={tone === "error" ? "assertive" : "polite"}
      className={`mfc-auth-alert flex items-start gap-2.5 rounded-xl border p-3.5 text-xs leading-relaxed ${styles}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-bold">{title}</p>}
        <div className={title ? "mt-0.5" : ""}>{children}</div>
      </div>
    </div>
  );
}
