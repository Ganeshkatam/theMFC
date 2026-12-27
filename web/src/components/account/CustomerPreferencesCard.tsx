"use client";

import React, { useState } from "react";
import { AlertCircle, SlidersHorizontal, Store } from "lucide-react";
import { CustomDropdown } from "@/components/ui/CustomDropdown";
import {
  PARTICIPATING_BRANCH_OPTIONS,
  type CustomerPreferences,
  type ParticipatingBranchId,
  type PreferredFulfillment,
} from "./types";

interface CustomerPreferencesCardProps {
  preferences: CustomerPreferences;
  onUpdate: (
    patch: Partial<Pick<CustomerPreferences, "preferredFulfillment" | "preferredBranchId">>
  ) => Promise<{ ok: boolean; error?: string }>;
  disabled?: boolean;
}

const FULFILLMENT_OPTIONS: {
  value: PreferredFulfillment;
  label: string;
  description: string;
}[] = [
  { value: "delivery", label: "Delivery", description: "Delivered from your nearby branch" },
  { value: "pickup", label: "Pickup", description: "Collect directly from the counter" },
  { value: "dine_in", label: "Dine-in", description: "Order for restaurant table dining" },
];

export function CustomerPreferencesCard({
  preferences,
  onUpdate,
  disabled = false,
}: CustomerPreferencesCardProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleChange = async (
    patch: Partial<Pick<CustomerPreferences, "preferredFulfillment" | "preferredBranchId">>
  ) => {
    setError("");
    setBusy(true);
    try {
      const res = await onUpdate(patch);
      if (!res.ok) {
        setError(res.error || "Could not update preferences.");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-labelledby="customer-prefs-heading"
      className="rounded-[22px] border border-[#EEDEC9] bg-[#FFFCF8] p-5 shadow-[0_4px_18px_rgba(36,19,9,0.04)] sm:p-6"
    >
      <div className="flex items-center gap-2.5 border-b border-[#EFE1D2] pb-3.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FDF2E7] text-[#C2410C]">
          <SlidersHorizontal className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
        </span>
        <div>
          <h2
            id="customer-prefs-heading"
            className="font-serif text-xl font-bold text-[#241309]"
          >
            Ordering Preferences
          </h2>
          <p className="text-xs text-[#574E45]">
            Saved to your account for faster ordering.
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-4">
        <div>
          <label
            htmlFor="pref-fulfillment"
            className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#4E433A]"
          >
            Preferred Ordering Mode
          </label>
          <CustomDropdown
            id="pref-fulfillment"
            ariaLabel="Preferred ordering mode"
            disabled={disabled || busy}
            value={preferences.preferredFulfillment}
            onChange={(val) =>
              void handleChange({ preferredFulfillment: val as PreferredFulfillment })
            }
            options={FULFILLMENT_OPTIONS}
            buttonClassName="min-h-[46px] border-[#DECBB8]"
          />
        </div>

        <div>
          <label
            htmlFor="pref-branch"
            className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#4E433A]"
          >
            Preferred MFC Branch
          </label>
          <CustomDropdown
            id="pref-branch"
            ariaLabel="Preferred MFC branch"
            disabled={disabled || busy}
            leadingIcon={<Store className="h-4 w-4" aria-hidden="true" />}
            value={preferences.preferredBranchId || ""}
            onChange={(val) =>
              void handleChange({
                preferredBranchId: val ? (val as ParticipatingBranchId) : null,
              })
            }
            options={PARTICIPATING_BRANCH_OPTIONS}
            buttonClassName="min-h-[46px] border-[#DECBB8]"
          />
          <p className="mt-1.5 text-[11px] text-[#6B5B4E]">
            Participating branches: Thagarapuvalasa and Sangivalasa.
          </p>
        </div>

        {error && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-[#F3C8CD] bg-[#FCECED] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </p>
        )}
      </div>
    </section>
  );
}
