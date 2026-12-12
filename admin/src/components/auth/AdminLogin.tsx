"use client";

import React, { useState } from "react";
import { AlertCircle, Eye, EyeOff, Loader2, Lock, Mail, User } from "lucide-react";
import { AdminAuthLayout } from "./AdminAuthLayout";

interface AdminLoginProps {
  needsSetup: boolean;
  setupName: string;
  onSetupNameChange: (val: string) => void;
  email: string;
  onEmailChange: (val: string) => void;
  password: string;
  onPasswordChange: (val: string) => void;
  rememberMe: boolean;
  onRememberMeChange: (val: boolean) => void;
  authError: string;
  sessionNotice?: string;
  submitting: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

export function AdminLogin({
  needsSetup,
  setupName,
  onSetupNameChange,
  email,
  onEmailChange,
  password,
  onPasswordChange,
  rememberMe,
  onRememberMeChange,
  authError,
  sessionNotice,
  submitting,
  onSubmit,
}: AdminLoginProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [inputsUnlocked, setInputsUnlocked] = useState(false);

  return (
    <AdminAuthLayout>
      <form
        onSubmit={onSubmit}
        autoComplete="off"
        noValidate={false}
        className="w-full rounded-[28px] border border-[#E7E1DE]/80 bg-white p-7 shadow-[0_18px_50px_rgba(36,21,20,0.06)] sm:p-11"
      >
        <div className="text-center">
          <h2 className="text-[30px] font-bold leading-tight tracking-tight text-[#241514] sm:text-[38px]">
            {needsSetup ? "Initial Owner Setup" : "Sign In to Admin"}
          </h2>
          <p className="mt-2.5 text-base text-[#666064] sm:text-[19px]">
            {needsSetup
              ? "Create the primary MFC business owner account"
              : "Access your MFC admin dashboard"}
          </p>
        </div>

        <div className="mt-9 space-y-4">
          {sessionNotice && !authError && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-[14px] border border-[#F4DEC0] bg-[#FDF3E7] px-3.5 py-2.5 text-xs font-medium text-[#B36A16]"
            >
              {sessionNotice}
            </div>
          )}

          {needsSetup && (
            <div>
              <label htmlFor="mfc-setup-name" className="sr-only">
                Full Name
              </label>
              <div className="flex h-[58px] items-center rounded-[14px] border border-[#E7E1DE] bg-white px-4 transition hover:border-[#cfc6c1] focus-within:border-[#851D35] focus-within:ring-2 focus-within:ring-[#851D35]/15 sm:h-[64px]">
                <User className="mr-3 h-5 w-5 shrink-0 text-[#666064]" aria-hidden="true" />
                <input
                  id="mfc-setup-name"
                  type="text"
                  autoComplete="name"
                  required
                  minLength={2}
                  value={setupName}
                  onChange={(e) => onSetupNameChange(e.target.value)}
                  placeholder="Full Name"
                  disabled={submitting}
                  className="w-full bg-transparent text-base text-[#241514] placeholder:text-[#666064]/80 focus:outline-none disabled:opacity-60"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="mfc-auth-email" className="sr-only">
              Email or Username
            </label>
            <div
              className={`flex h-[58px] items-center rounded-[14px] border bg-white px-4 transition sm:h-[64px] ${
                authError
                  ? "border-[#B42332]"
                  : "border-[#E7E1DE] hover:border-[#cfc6c1] focus-within:border-[#851D35]"
              } focus-within:ring-2 focus-within:ring-[#851D35]/15`}
            >
              <Mail className="mr-3 h-5 w-5 shrink-0 text-[#666064]" aria-hidden="true" />
              <input
                id="mfc-auth-email"
                name="mfc_admin_identifier"
                type="email"
                autoComplete="off"
                readOnly={!inputsUnlocked}
                onFocus={() => setInputsUnlocked(true)}
                onPointerDown={() => setInputsUnlocked(true)}
                required
                value={email}
                onChange={(e) => onEmailChange(e.target.value)}
                placeholder="Email or Username"
                disabled={submitting}
                aria-invalid={Boolean(authError)}
                aria-describedby={authError ? "mfc-auth-error" : undefined}
                className="w-full bg-transparent text-base text-[#241514] placeholder:text-[#666064]/80 focus:outline-none disabled:opacity-60"
              />
            </div>
          </div>

          <div>
            <label htmlFor="mfc-auth-password" className="sr-only">
              Password
            </label>
            <div
              className={`flex h-[58px] items-center rounded-[14px] border bg-white px-4 transition sm:h-[64px] ${
                authError
                  ? "border-[#B42332]"
                  : "border-[#E7E1DE] hover:border-[#cfc6c1] focus-within:border-[#851D35]"
              } focus-within:ring-2 focus-within:ring-[#851D35]/15`}
            >
              <Lock className="mr-3 h-5 w-5 shrink-0 text-[#666064]" aria-hidden="true" />
              <input
                id="mfc-auth-password"
                name="mfc_admin_secret"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                readOnly={!inputsUnlocked}
                onFocus={() => setInputsUnlocked(true)}
                onPointerDown={() => setInputsUnlocked(true)}
                required
                minLength={8}
                value={password}
                onChange={(e) => onPasswordChange(e.target.value)}
                placeholder="Password"
                disabled={submitting}
                aria-invalid={Boolean(authError)}
                aria-describedby={authError ? "mfc-auth-error" : undefined}
                className="w-full bg-transparent text-base text-[#241514] placeholder:text-[#666064]/80 focus:outline-none disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                className="ml-2 rounded-lg p-1.5 text-[#666064] transition hover:bg-[#F4F0EF] hover:text-[#241514] focus-visible:outline-2 focus-visible:outline-[#851D35]"
              >
                {showPassword ? (
                  <EyeOff className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Eye className="h-5 w-5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {!needsSetup && (
            <div className="flex items-center justify-between">
              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium text-[#241514]">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => onRememberMeChange(e.target.checked)}
                  disabled={submitting}
                  className="h-4 w-4 rounded border-[#E7E1DE] accent-[#851D35]"
                />
                Remember me
              </label>
            </div>
          )}

          {authError && (
            <div
              id="mfc-auth-error"
              role="alert"
              aria-live="assertive"
              className="flex items-start gap-2 rounded-[14px] border border-[#F3C8CD] bg-[#FCECED] px-3.5 py-2.5 text-xs font-medium text-[#B42332]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{authError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 flex h-[56px] w-full items-center justify-center gap-2 rounded-full bg-[#851D35] px-6 text-base font-semibold text-white transition hover:bg-[#70162B] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#851D35] disabled:cursor-not-allowed disabled:opacity-70 sm:h-[58px]"
          >
            {submitting ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                <span>{needsSetup ? "Creating account…" : "Signing in…"}</span>
              </>
            ) : (
              <span>{needsSetup ? "Create Owner Account" : "Sign In"}</span>
            )}
          </button>
        </div>

        <p className="mt-6 text-center text-[15px] text-[#666064] sm:text-[17px]">
          Need access? Contact the owner.
        </p>
      </form>
    </AdminAuthLayout>
  );
}
