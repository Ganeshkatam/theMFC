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

  return (
    <AdminAuthLayout>
      <form
        onSubmit={onSubmit}
        autoComplete="off"
        noValidate={false}
        className="w-full rounded-[28px] border border-[#EBE4DF] bg-white p-7 shadow-[0_24px_60px_-15px_rgba(36,21,20,0.08),0_2px_8px_rgba(36,21,20,0.03)] sm:p-10"
      >
        <div className="text-center">
          <span className="inline-block rounded-full bg-[#F5E9EC] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#851D35]">
            {needsSetup ? "First-Time Setup" : "Staff Access"}
          </span>
          <h2 className="mt-3 text-[28px] font-bold leading-tight tracking-tight text-[#241514] sm:text-[34px]">
            {needsSetup ? "Initial Owner Setup" : "Sign In to Admin"}
          </h2>
          <p className="mt-2 text-sm text-[#666064] sm:text-base">
            {needsSetup
              ? "Create the primary MFC business owner account"
              : "Access your MFC admin dashboard"}
          </p>
        </div>

        <div className="mt-8 space-y-4">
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
              <label htmlFor="mfc-setup-name" className="mb-1.5 block text-xs font-semibold text-[#241514]">
                Full Name
              </label>
              <div className="flex h-[54px] items-center rounded-[14px] border border-[#E7E1DE] bg-[#FBF9F7] px-4 transition hover:border-[#cfc6c1] focus-within:border-[#851D35] focus-within:bg-white focus-within:ring-4 focus-within:ring-[#851D35]/10">
                <User className="mr-3 h-[18px] w-[18px] shrink-0 text-[#666064]" aria-hidden="true" />
                <input
                  id="mfc-setup-name"
                  type="text"
                  autoComplete="off"
                  required
                  minLength={2}
                  value={setupName}
                  onChange={(e) => onSetupNameChange(e.target.value)}
                  placeholder="Enter owner name"
                  disabled={submitting}
                  className="w-full bg-transparent text-sm text-[#241514] placeholder:text-[#666064]/75 focus:outline-none disabled:opacity-60 sm:text-[15px]"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="mfc-auth-email" className="mb-1.5 block text-xs font-semibold text-[#241514]">
              Email Address
            </label>
            <div
              className={`flex h-[54px] items-center rounded-[14px] border bg-[#FBF9F7] px-4 transition focus-within:bg-white focus-within:ring-4 focus-within:ring-[#851D35]/10 ${
                authError
                  ? "border-[#B42332]"
                  : "border-[#E7E1DE] hover:border-[#cfc6c1] focus-within:border-[#851D35]"
              }`}
            >
              <Mail className="mr-3 h-[18px] w-[18px] shrink-0 text-[#666064]" aria-hidden="true" />
              <input
                id="mfc-auth-email"
                type="email"
                autoComplete="off"
                required
                value={email}
                onChange={(e) => onEmailChange(e.target.value)}
                placeholder="name@mfc.in"
                disabled={submitting}
                aria-invalid={Boolean(authError)}
                aria-describedby={authError ? "mfc-auth-error" : undefined}
                className="w-full bg-transparent text-sm text-[#241514] placeholder:text-[#666064]/75 focus:outline-none disabled:opacity-60 sm:text-[15px]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="mfc-auth-password" className="mb-1.5 block text-xs font-semibold text-[#241514]">
              Password
            </label>
            <div
              className={`flex h-[54px] items-center rounded-[14px] border bg-[#FBF9F7] px-4 transition focus-within:bg-white focus-within:ring-4 focus-within:ring-[#851D35]/10 ${
                authError
                  ? "border-[#B42332]"
                  : "border-[#E7E1DE] hover:border-[#cfc6c1] focus-within:border-[#851D35]"
              }`}
            >
              <Lock className="mr-3 h-[18px] w-[18px] shrink-0 text-[#666064]" aria-hidden="true" />
              <input
                id="mfc-auth-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={(e) => onPasswordChange(e.target.value)}
                placeholder="Enter your password"
                disabled={submitting}
                aria-invalid={Boolean(authError)}
                aria-describedby={authError ? "mfc-auth-error" : undefined}
                className="w-full bg-transparent text-sm text-[#241514] placeholder:text-[#666064]/75 focus:outline-none disabled:opacity-60 sm:text-[15px]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                className="ml-2 rounded-lg p-1.5 text-[#666064] transition hover:bg-[#F4F0EF] hover:text-[#241514] focus-visible:outline-2 focus-visible:outline-[#851D35]"
              >
                {showPassword ? (
                  <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
                ) : (
                  <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {!needsSetup && (
            <div className="flex items-center justify-between">
              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-xs font-medium text-[#666064] hover:text-[#241514] sm:text-sm">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => onRememberMeChange(e.target.checked)}
                  disabled={submitting}
                  className="h-4 w-4 rounded border-[#E7E1DE] accent-[#851D35]"
                />
                Remember this device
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
            className="mt-2 flex h-[54px] w-full items-center justify-center gap-2 rounded-full bg-[#851D35] px-6 text-[15px] font-semibold text-white shadow-[0_6px_18px_-4px_rgba(133,29,53,0.4)] transition hover:bg-[#70162B] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#851D35] disabled:cursor-not-allowed disabled:opacity-70"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>{needsSetup ? "Creating account…" : "Signing in…"}</span>
              </>
            ) : (
              <span>{needsSetup ? "Create Owner Account" : "Sign In"}</span>
            )}
          </button>
        </div>

        <p className="mt-7 border-t border-[#F2ECE9] pt-5 text-center text-xs text-[#666064] sm:text-sm">
          Need access? Contact the MFC business owner.
        </p>
      </form>
    </AdminAuthLayout>
  );
}
