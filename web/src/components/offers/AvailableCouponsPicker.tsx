"use client";

import React, { useEffect, useState } from "react";
import { Check, ChevronDown, TicketPercent } from "lucide-react";
import { getPublicApiBase } from "@/lib/env";
import {
  filterActiveEligibleOffers,
  formatOfferDiscountBadge,
  resolveOfferConditions,
  type OfferLike,
} from "@/lib/offersShowcaseCore";

export interface AvailableCouponsPickerProps {
  appliedCode?: string | null;
  busy?: boolean;
  onApply: (code: string) => void;
  onRemove?: () => void;
}

export function AvailableCouponsPicker({
  appliedCode,
  busy = false,
  onApply,
  onRemove,
}: AvailableCouponsPickerProps) {
  const [offers, setOffers] = useState<OfferLike[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`${getPublicApiBase()}/offers`, {
      cache: "no-store",
      signal: AbortSignal.timeout(6_000),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { offers?: OfferLike[] } | null) => {
        if (!active || !data || !Array.isArray(data.offers)) return;
        const eligible = filterActiveEligibleOffers(data.offers, {
          bannerOnly: false,
        }).filter((o) => Boolean(o.couponCode && o.couponCode.trim()));
        setOffers(eligible);
      })
      .catch(() => {
        // Non-blocking: manual coupon entry still works if /offers fetch fails
      });
    return () => {
      active = false;
    };
  }, []);

  if (offers.length === 0) return null;

  const normalizedApplied = (appliedCode || "").trim().toUpperCase();

  return (
    <div className="pt-1">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#F0DCC9] bg-[#FFF5EC] px-3 py-2 text-left text-xs font-semibold text-[#7A2A0A] transition hover:border-saffron/60"
      >
        <span className="inline-flex items-center gap-1.5">
          <TicketPercent className="h-3.5 w-3.5 text-saffron" aria-hidden="true" />
          View available offers ({offers.length})
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <ul className="mt-2 space-y-2">
          {offers.map((offer) => {
            const code = String(offer.couponCode || "").trim().toUpperCase();
            const isApplied = normalizedApplied !== "" && normalizedApplied === code;
            const conditions = resolveOfferConditions(offer);
            return (
              <li
                key={offer.id}
                className={`rounded-xl border p-2.5 text-xs transition ${
                  isApplied
                    ? "border-[#B6DFC1] bg-[#EEF8F0]"
                    : "border-[#EFE3D7] bg-white"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded border border-dashed border-saffron/60 bg-[#FFF5EC] px-1.5 py-0.5 font-mono text-[11px] font-bold text-saffron-deep">
                        {code}
                      </span>
                      <span className="rounded-full bg-[#FDE8CC] px-2 py-0.5 text-[10px] font-bold text-[#7A2A0A]">
                        {formatOfferDiscountBadge(offer)}
                      </span>
                    </div>
                    <p className="mt-1 font-semibold text-[#2A1810]">
                      {offer.title}
                    </p>
                    {conditions.length > 0 && (
                      <p className="mt-0.5 text-[11px] text-[#6B5A50]">
                        {conditions.join(" · ")}
                      </p>
                    )}
                  </div>

                  {isApplied ? (
                    <button
                      type="button"
                      onClick={() => onRemove?.()}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#B6DFC1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#14663b] hover:border-error hover:text-error"
                    >
                      <Check className="h-3 w-3" aria-hidden="true" />
                      Applied
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onApply(code)}
                      className="shrink-0 rounded-lg bg-[#2A1810] px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-[#C84E10] disabled:opacity-50"
                    >
                      Apply
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
