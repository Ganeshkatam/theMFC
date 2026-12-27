"use client";

import React from "react";
import {
  Calendar,
  CheckCircle2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  User,
  Users,
} from "lucide-react";
import type { CustomerProfile } from "@/components/CustomerAuthContext";
import {
  GENDER_LABELS,
  formatDobDisplay,
  formatIndianPhoneDisplay,
} from "./types";

interface PersonalInformationCardProps {
  customer: CustomerProfile;
  onEdit: () => void;
  onResendVerification: () => void;
  resendBusy: boolean;
  resendError: string;
  disabled?: boolean;
}

export function PersonalInformationCard({
  customer,
  onEdit,
  onResendVerification,
  resendBusy,
  resendError,
  disabled = false,
}: PersonalInformationCardProps) {
  const phoneDisplay = formatIndianPhoneDisplay(customer.phone);
  const dobDisplay = formatDobDisplay(customer.dateOfBirth);
  const genderDisplay = customer.gender ? GENDER_LABELS[customer.gender] : "";

  return (
    <section
      aria-labelledby="personal-info-heading"
      className="rounded-[22px] border border-[#EEDEC9] bg-[#FFFCF8] p-5 shadow-[0_4px_18px_rgba(36,19,9,0.04)] sm:p-6"
    >
      <div className="flex items-center justify-between gap-3 border-b border-[#EFE1D2] pb-3.5">
        <h2
          id="personal-info-heading"
          className="font-serif text-xl font-bold text-[#241309] sm:text-[22px]"
        >
          Personal Information
        </h2>
        <button
          type="button"
          disabled={disabled}
          onClick={onEdit}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 text-xs font-bold text-[#C2410C] transition hover:bg-[#FFF0E0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron disabled:opacity-50"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          Edit
        </button>
      </div>

      <dl className="divide-y divide-[#F2E5D6]">
        {/* Full Name */}
        <div className="flex items-center gap-3.5 py-3.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDF2E7] text-[#B46430]">
            <User className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <dt className="text-[11.5px] font-medium text-[#6B5B4E]">Full Name</dt>
            <dd className="mt-0.5 truncate text-sm font-semibold text-[#241309]">
              {customer.name}
            </dd>
          </div>
        </div>

        {/* Email Address */}
        <div className="flex flex-wrap items-center gap-3.5 py-3.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDF2E7] text-[#B46430]">
            <Mail className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <dt className="text-[11.5px] font-medium text-[#6B5B4E]">Email Address</dt>
            <dd className="mt-0.5 truncate text-sm font-semibold text-[#241309]">
              {customer.email}
            </dd>
          </div>
          <div className="shrink-0">
            {customer.emailVerified ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#E7F5EC] px-2.5 py-1 text-[11px] font-bold text-[#166534]">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                Verified
              </span>
            ) : (
              <div className="flex flex-col items-end gap-1">
                <span className="rounded-full bg-[#FFF4E5] px-2.5 py-1 text-[11px] font-bold text-[#9A3412]">
                  Unverified
                </span>
                <button
                  type="button"
                  disabled={resendBusy}
                  onClick={onResendVerification}
                  className="text-[11px] font-bold text-[#C2410C] hover:underline disabled:opacity-60"
                >
                  {resendBusy ? "Sending…" : "Resend link"}
                </button>
              </div>
            )}
          </div>
          {resendError && (
            <p role="alert" className="w-full pl-[50px] text-xs font-medium text-[#991B1B]">
              {resendError}
            </p>
          )}
        </div>

        {/* Mobile Number */}
        <div className="flex flex-wrap items-center gap-3.5 py-3.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDF2E7] text-[#B46430]">
            <Phone className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <dt className="text-[11.5px] font-medium text-[#6B5B4E]">Mobile Number</dt>
            <dd className="mt-0.5 truncate text-sm font-semibold tabular-nums text-[#241309]">
              {phoneDisplay || (
                <span className="font-normal text-[#87776A]">Not added yet</span>
              )}
            </dd>
          </div>
          {phoneDisplay && (
            <span
              className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                customer.phoneVerified
                  ? "bg-[#E7F5EC] text-[#166534]"
                  : "bg-[#F4ECE3] text-[#6B5B4E]"
              }`}
            >
              {customer.phoneVerified ? "Verified" : "Unverified"}
            </span>
          )}
        </div>

        {/* Date of Birth */}
        <div className="flex items-center gap-3.5 py-3.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDF2E7] text-[#B46430]">
            <Calendar className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <dt className="text-[11.5px] font-medium text-[#6B5B4E]">Date of Birth</dt>
            <dd className="mt-0.5 truncate text-sm font-semibold text-[#241309]">
              {dobDisplay || (
                <span className="font-normal text-[#87776A]">Optional — not added</span>
              )}
            </dd>
          </div>
        </div>

        {/* Gender */}
        <div className="flex items-center gap-3.5 py-3.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDF2E7] text-[#B46430]">
            <Users className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <dt className="text-[11.5px] font-medium text-[#6B5B4E]">Gender</dt>
            <dd className="mt-0.5 truncate text-sm font-semibold text-[#241309]">
              {genderDisplay || (
                <span className="font-normal text-[#87776A]">Optional — not specified</span>
              )}
            </dd>
          </div>
        </div>

        {/* City */}
        <div className="flex items-center gap-3.5 pt-3.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDF2E7] text-[#B46430]">
            <MapPin className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <dt className="text-[11.5px] font-medium text-[#6B5B4E]">City</dt>
            <dd className="mt-0.5 truncate text-sm font-semibold text-[#241309]">
              {customer.city || (
                <span className="font-normal text-[#87776A]">Optional — not added</span>
              )}
            </dd>
          </div>
        </div>
      </dl>

      <p className="mt-4 rounded-xl bg-[#FAF2E7] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-[#6B5B4E]">
        Email verification reflects your account sign-in status. Mobile number OTP verification is not available yet, so phone numbers remain marked Unverified.
      </p>
    </section>
  );
}
