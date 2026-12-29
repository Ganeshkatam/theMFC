"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, TicketPercent } from "lucide-react";
import { getPublicApiBase } from "@/lib/env";
import { useCustomerAuth } from "@/components/CustomerAuthContext";
import {
  formatOfferDiscountBadge,
  resolveOfferConditions,
  type OfferLike,
} from "@/lib/offersShowcaseCore";

export interface EligibleOfferItem extends OfferLike {
  discountAmountInr?: number;
  payableTotalInr?: number;
}

export interface AvailableCouponsPickerProps {
  items: { productId: string; quantity: number; packMultiplier?: number }[];
  branchId?: string | null;
  location?: {
    pin?: string;
    lat?: number;
    lng?: number;
    source?: string;
  } | null;
  customerPhone?: string | null;
  appliedCode?: string | null;
  busy?: boolean;
  onApply: (code: string) => void;
  onRemove?: () => void;
  onAppliedInvalidated?: (code: string) => void;
  onAppliedUpdated?: (offer: EligibleOfferItem) => void;
}

export function AvailableCouponsPicker({
  items,
  branchId,
  location,
  customerPhone,
  appliedCode,
  busy = false,
  onApply,
  onRemove,
  onAppliedInvalidated,
  onAppliedUpdated,
}: AvailableCouponsPickerProps) {
  const { customer } = useCustomerAuth();
  const [offers, setOffers] = useState<EligibleOfferItem[]>([]);
  const [open, setOpen] = useState(false);

  const normalizedApplied = (appliedCode || "").trim().toUpperCase();
  const cleanPhone = (customerPhone || "").replace(/\D+/g, "");
  const phoneForCheck = cleanPhone.length >= 10 ? cleanPhone : "";

  const requestSignature = useMemo(() => {
    const lineKey = items
      .map((i) => `${i.productId}:${i.quantity}:${i.packMultiplier ?? 1}`)
      .sort()
      .join(",");
    return [
      lineKey,
      branchId || "",
      location?.pin || "",
      location?.lat ?? "",
      location?.lng ?? "",
      customer?.id || "",
      phoneForCheck,
    ].join("|");
  }, [items, branchId, location?.pin, location?.lat, location?.lng, customer?.id, phoneForCheck]);

  const appliedRef = useRef(normalizedApplied);
  const invalidatedCbRef = useRef(onAppliedInvalidated);
  const updatedCbRef = useRef(onAppliedUpdated);
  useEffect(() => {
    appliedRef.current = normalizedApplied;
  }, [normalizedApplied]);
  useEffect(() => {
    invalidatedCbRef.current = onAppliedInvalidated;
  }, [onAppliedInvalidated]);
  useEffect(() => {
    updatedCbRef.current = onAppliedUpdated;
  }, [onAppliedUpdated]);

  useEffect(() => {
    if (items.length === 0) return;

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(`${getPublicApiBase()}/offers/eligible`, {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          items,
          ...(branchId ? { branchId } : {}),
          ...(location ? { location } : {}),
          ...(phoneForCheck ? { customerPhone: phoneForCheck } : {}),
        }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { offers?: EligibleOfferItem[] } | null) => {
          if (controller.signal.aborted || !data || !Array.isArray(data.offers)) return;
          const next = data.offers.filter((o) => Boolean(o.couponCode && o.couponCode.trim()));
          setOffers(next);

          const currentApplied = appliedRef.current;
          if (currentApplied) {
            const matched = next.find(
              (o) => String(o.couponCode || "").trim().toUpperCase() === currentApplied
            );
            if (!matched) {
              invalidatedCbRef.current?.(currentApplied);
            } else {
              updatedCbRef.current?.(matched);
            }
          }
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          // Fail closed: do not show unverified offers when eligibility check fails
          setOffers([]);
        });
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestSignature]);

  const visibleOffers = items.length === 0 ? [] : offers;
  if (visibleOffers.length === 0) return null;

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
          Eligible offers for your cart ({visibleOffers.length})
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <ul className="mt-2 space-y-2">
          {visibleOffers.map((offer) => {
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
                    {typeof offer.discountAmountInr === "number" && offer.discountAmountInr > 0 && (
                      <p className="mt-0.5 text-[11px] font-semibold text-[#14663b] tabular-nums">
                        Saves ₹{offer.discountAmountInr} on this order
                      </p>
                    )}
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
