"use client";

import React from "react";
import { CheckCircle2, Mail, Pencil, Phone, ShieldAlert } from "lucide-react";
import type { CustomerProfile } from "@/components/CustomerAuthContext";
import { getAccountInitials } from "@/lib/accountCore";
import { formatIndianPhoneDisplay } from "./types";

interface ProfileSummaryCardProps {
  customer: CustomerProfile;
  onEdit: () => void;
  disabled?: boolean;
}

export function ProfileSummaryCard({
  customer,
  onEdit,
  disabled = false,
}: ProfileSummaryCardProps) {
  const initials = getAccountInitials(customer.name);
  const phoneDisplay = formatIndianPhoneDisplay(customer.phone);

  return (
    <section
      aria-label="Profile summary"
      className="relative overflow-hidden rounded-[22px] border border-[#EEDEC9] bg-[#FFFCF8] p-4 shadow-[0_6px_22px_rgba(36,19,9,0.05)] sm:p-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-4 sm:gap-5">
          {/* Initials avatar only — no fake camera upload until backend avatar storage exists */}
          <span
            aria-hidden="true"
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-[#F3D2B3] bg-[#FBE5CF] font-serif text-xl font-bold tracking-wide text-[#5C250B] sm:h-20 sm:w-20 sm:text-2xl"
          >
            {initials}
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate font-serif text-xl font-bold text-[#241309] sm:text-2xl">
                {customer.name}
              </h2>
              {customer.emailVerified ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF0E0] px-2.5 py-0.5 text-[11px] font-bold text-[#C2410C]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#EA580C]" aria-hidden="true" />
                  Verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF4E5] px-2.5 py-0.5 text-[11px] font-bold text-[#9A3412]">
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  Email Unverified
                </span>
              )}
            </div>

            <div className="mt-1.5 flex flex-col gap-1 text-[13px] text-[#4E433A] sm:text-sm">
              <p className="flex min-w-0 items-center gap-2">
                <Mail className="h-4 w-4 shrink-0 text-[#B46430]" aria-hidden="true" />
                <span className="truncate">{customer.email}</span>
              </p>
              <p className="flex min-w-0 items-center gap-2">
                <Phone className="h-4 w-4 shrink-0 text-[#B46430]" aria-hidden="true" />
                {phoneDisplay ? (
                  <span className="truncate tabular-nums">{phoneDisplay}</span>
                ) : (
                  <span className="text-[#7A6B5F]">Mobile number not added</span>
                )}
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={disabled}
          onClick={onEdit}
          className="inline-flex min-h-[42px] w-full shrink-0 items-center justify-center gap-2 rounded-full border border-[#D98249] bg-white px-5 text-sm font-bold text-[#C2410C] transition hover:bg-[#FFF5EC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron disabled:cursor-not-allowed disabled:opacity-55 sm:w-auto"
        >
          <Pencil className="h-4 w-4" aria-hidden="true" />
          Edit Profile
        </button>
      </div>
    </section>
  );
}
