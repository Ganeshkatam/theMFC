"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { Info, X } from "lucide-react";

export interface DeliveryFeeInfoPopoverProps {
  mode?: "delivery" | "pickup";
  branchName?: string | null;
  distanceKm?: number | null;
  deliveryRadiusKm?: number | null;
  codAvailable?: boolean | null;
  codReason?: string | null;
}

export function DeliveryFeeInfoPopover({
  mode = "delivery",
  branchName,
  distanceKm,
  deliveryRadiusKm,
  codAvailable,
  codReason,
}: DeliveryFeeInfoPopoverProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const hasDistance = typeof distanceKm === "number" && Number.isFinite(distanceKm);
  const hasRadius = typeof deliveryRadiusKm === "number" && Number.isFinite(deliveryRadiusKm) && deliveryRadiusKm > 0;

  return (
    <span ref={wrapRef} className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={mode === "pickup" ? "Pickup fee details" : "Delivery fee details"}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[#9C8B7E] transition hover:bg-[#FFF0E0] hover:text-[#C2410C] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-saffron"
      >
        <Info className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label={mode === "pickup" ? "Pickup fee details" : "Delivery fee details"}
          className="absolute bottom-full left-0 z-40 mb-2 w-64 rounded-2xl border border-[#EEDEC9] bg-white p-3.5 text-left text-xs text-[#241309] shadow-[0_12px_30px_rgba(36,19,9,0.16)] sm:left-1/2 sm:-translate-x-1/2"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="font-bold text-[#241309]">
              {mode === "pickup" ? "Pickup Details" : "Delivery Fee Breakdown"}
            </p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close fee details"
              className="rounded-full p-0.5 text-[#7A685E] hover:bg-[#FFF2E4] hover:text-[#241309]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {mode === "pickup" ? (
            <div className="mt-2 space-y-1.5 text-[11.5px] text-[#574940]">
              <div className="flex justify-between gap-2">
                <span>Pickup fee</span>
                <span className="font-bold text-[#15803D]">Free</span>
              </div>
              {branchName && (
                <div className="flex justify-between gap-2">
                  <span>Branch</span>
                  <span className="text-right font-semibold text-[#241309]">{branchName}</span>
                </div>
              )}
              <p className="border-t border-[#F2E7DC] pt-1.5 leading-relaxed text-[#6E5C50]">
                Collect your order directly from the branch counter with zero extra fee.
              </p>
            </div>
          ) : (
            <div className="mt-2 space-y-1.5 text-[11.5px] text-[#574940]">
              <div className="flex justify-between gap-2">
                <span>Delivery fee</span>
                <span className="font-bold text-[#15803D]">₹0 (Free)</span>
              </div>
              {branchName && (
                <div className="flex justify-between gap-2">
                  <span>Branch</span>
                  <span className="text-right font-semibold text-[#241309]">{branchName}</span>
                </div>
              )}
              {hasDistance && (
                <div className="flex justify-between gap-2">
                  <span>Distance</span>
                  <span className="font-semibold tabular-nums text-[#241309]">
                    {distanceKm.toFixed(1)} km
                  </span>
                </div>
              )}
              {hasRadius && (
                <div className="flex justify-between gap-2">
                  <span>Delivery zone</span>
                  <span className="font-semibold tabular-nums text-[#241309]">
                    Up to {deliveryRadiusKm} km
                  </span>
                </div>
              )}
              {typeof codAvailable === "boolean" && (
                <div className="flex justify-between gap-2">
                  <span>Cash on Delivery</span>
                  <span
                    className={`text-right font-semibold ${
                      codAvailable ? "text-[#15803D]" : "text-[#991B1B]"
                    }`}
                  >
                    {codAvailable ? "Available" : "Unavailable"}
                  </span>
                </div>
              )}
              {codAvailable === false && codReason && (
                <p className="text-[11px] font-medium text-[#991B1B]">{codReason}</p>
              )}
              <p className="border-t border-[#F2E7DC] pt-1.5 leading-relaxed text-[#6E5C50]">
                MFC does not add a separate delivery fee. Branch eligibility is verified using your delivery address.
              </p>
            </div>
          )}
        </div>
      )}
    </span>
  );
}
