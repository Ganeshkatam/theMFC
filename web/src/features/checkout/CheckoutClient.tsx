"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MapPin } from "lucide-react";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { useCart } from "@/components/CartContext";
import { useCustomerAuth } from "@/components/CustomerAuthContext";
import { useLocation } from "@/components/LocationContext";
import { AvailableCouponsPicker } from "@/components/offers/AvailableCouponsPicker";
import { EmptyState } from "@/components/feedback/EmptyState";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/TextInput";
import { AddressMapPicker } from "./AddressMapPicker";
import { getPublicApiBase } from "@/lib/env";
import { canPlaceDineInOrder, type DineInTableResolution } from "@/lib/dineIn";
import { getCartLineKey } from "@/lib/cartLineCore";
import { buildAuthHref, buildQrCheckoutHref } from "@/lib/safeRedirect";
import {
  BEFORE_UPDATE_EVENT,
  CHECKOUT_DRAFT_KEY,
  parseCheckoutDraft,
  serializeCheckoutDraft,
} from "@/lib/deploymentUpdateCore";
import type { OrderQuote } from "@/lib/api/schemas";
import type { Branch } from "@/lib/types";

interface SavedCustomerAddress {
  id: string;
  tag: string;
  doorNo: string;
  street: string;
  locality?: string;
  pin: string;
  latitude?: number;
  longitude?: number;
  isDefault: boolean;
}

export function CheckoutClient({
  branches,
  initialBranchId = "",
  initialTable = "",
}: {
  branches: Branch[];
  initialBranchId?: string;
  initialTable?: string;
}) {
  const router = useRouter();
  const { customer, loading: authLoading, authedFetch } = useCustomerAuth();
  const {
    entries,
    selectedBranchId,
    fulfillmentMode: cartFulfillment,
    setFulfillmentMode: setCartFulfillment,
    refreshCart,
    flushPendingSync,
    buildWhatsAppUrl,
  } = useCart();
  const { activeLocation, openPicker } = useLocation();

  const hasQrTable = Boolean(initialTable && initialBranchId);
  const [dineInActive, setDineInActive] = useState(hasQrTable);
  const [tableLookupLoading, setTableLookupLoading] = useState(hasQrTable);
  const [resolvedTable, setResolvedTable] = useState<DineInTableResolution | null>(null);
  const [tableLookupError, setTableLookupError] = useState("");
  const dineInEligibility = canPlaceDineInOrder(resolvedTable);
  const dineInOk = dineInEligibility.ok;
  const dineInBranchId = dineInEligibility.ok ? dineInEligibility.branchId : "";
  const dineInTableId = dineInEligibility.ok ? dineInEligibility.tableId : "";
  const dineInSessionId = dineInEligibility.ok ? dineInEligibility.sessionId : "";
  const fulfillment: "pickup" | "delivery" | "dine_in" = dineInActive
    ? "dine_in"
    : cartFulfillment;
  const paymentMethod: "cod" | "pay_at_counter" =
    fulfillment === "delivery" ? "cod" : "pay_at_counter";
  const setFulfillment = (mode: "pickup" | "delivery" | "dine_in") => {
    if (mode === "dine_in") {
      setDineInActive(true);
    } else {
      setDineInActive(false);
      setCartFulfillment(mode);
    }
  };

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [savedAddresses, setSavedAddresses] = useState<SavedCustomerAddress[]>([]);
  const [deliveryAddress, setDeliveryAddress] = useState(
    activeLocation?.address || ""
  );
  const [deliveryCoords, setDeliveryCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(
    activeLocation?.lat != null && activeLocation?.lng != null
      ? { lat: activeLocation.lat, lng: activeLocation.lng }
      : null
  );
  const [showMapOverride, setShowMapOverride] = useState(false);
  const [addressConfirmed, setAddressConfirmed] = useState(false);
  const [instructions, setInstructions] = useState("");
  const [couponInput, setCouponInput] = useState("");
  const [appliedCouponCode, setAppliedCouponCode] = useState("");
  const [quote, setQuote] = useState<OrderQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const deliveryCodDisabled =
    fulfillment === "delivery" && quote?.cod?.available === false;
  const quoteUnavailableItems = quote?.unavailableItems ?? [];
  const hasUnavailableItems = quoteUnavailableItems.length > 0;
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const idempotencyRef = useRef<{ signature: string; key: string } | null>(null);
  const draftHydratedRef = useRef(false);

  // Restore non-sensitive checkout form draft across smooth updates/reloads
  useEffect(() => {
    if (draftHydratedRef.current) return;
    draftHydratedRef.current = true;
    try {
      const draft = parseCheckoutDraft(window.sessionStorage.getItem(CHECKOUT_DRAFT_KEY));
      if (!draft) return;
      if (draft.customerName) setCustomerName((prev) => prev || draft.customerName);
      if (draft.customerPhone) setCustomerPhone((prev) => prev || draft.customerPhone);
      if (draft.deliveryAddress) setDeliveryAddress((prev) => prev || draft.deliveryAddress);
      if (draft.instructions) setInstructions((prev) => prev || draft.instructions);
      if (draft.couponInput) setCouponInput((prev) => prev || draft.couponInput);
      if (draft.appliedCouponCode) {
        setAppliedCouponCode((prev) => prev || draft.appliedCouponCode);
      }
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  // Persist non-sensitive draft changes & flush synchronously right before an update reload
  useEffect(() => {
    const flushDraft = () => {
      if (!draftHydratedRef.current) return;
      const hasAnyValue = Boolean(
        customerName ||
          customerPhone ||
          deliveryAddress ||
          instructions ||
          couponInput ||
          appliedCouponCode
      );
      if (!hasAnyValue) return;
      try {
        window.sessionStorage.setItem(
          CHECKOUT_DRAFT_KEY,
          serializeCheckoutDraft({
            customerName,
            customerPhone,
            deliveryAddress,
            instructions,
            couponInput,
            appliedCouponCode,
          })
        );
      } catch {
        // Ignore storage restrictions
      }
    };
    flushDraft();
    window.addEventListener(BEFORE_UPDATE_EVENT, flushDraft);
    return () => {
      window.removeEventListener(BEFORE_UPDATE_EVENT, flushDraft);
    };
  }, [
    customerName,
    customerPhone,
    deliveryAddress,
    instructions,
    couponInput,
    appliedCouponCode,
  ]);

  const hasSavedDeliveryAddress = Boolean(
    activeLocation?.verified &&
      activeLocation.address &&
      activeLocation.address.trim().length >= 6
  );

  // Sync saved location into checkout fields whenever LocationProvider hydrates or updates
  useEffect(() => {
    if (!activeLocation) return;
    if (activeLocation.address && activeLocation.address.trim().length >= 6) {
      setDeliveryAddress(activeLocation.address.trim());
    }
    if (activeLocation.lat != null && activeLocation.lng != null) {
      setDeliveryCoords({ lat: activeLocation.lat, lng: activeLocation.lng });
    }
    setShowMapOverride(false);
    setAddressConfirmed(false);
  }, [activeLocation]);

  // Prefill customer name and fetch saved account addresses when signed in
  useEffect(() => {
    if (!customer) {
      setSavedAddresses([]);
      return;
    }
    setCustomerName((prev) => prev || customer.name || "");
    let cancelled = false;
    void authedFetch("/customer/addresses")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { addresses?: SavedCustomerAddress[] } | null) => {
        if (!cancelled && data?.addresses) setSavedAddresses(data.addresses);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [customer, authedFetch]);

  const apiBase = getPublicApiBase();

  // Pre-fill coupon code when redirected from /cart?coupon=CODE
  useEffect(() => {
    try {
      const code = new URLSearchParams(window.location.search).get("coupon");
      if (code && code.trim()) {
        const clean = code.trim().toUpperCase();
        setCouponInput(clean);
        setAppliedCouponCode(clean);
      }
    } catch {
      // Ignore URL parsing errors
    }
  }, []);

  // Resolve real table & active dine-in session when customer arrives via table QR code
  useEffect(() => {
    if (!initialTable) {
      setResolvedTable(null);
      setTableLookupError("");
      setTableLookupLoading(false);
      return;
    }
    if (!initialBranchId) {
      setResolvedTable(null);
      setDineInActive(true);
      setTableLookupLoading(false);
      setTableLookupError(
        "Branch reference is missing from this table QR link. Please re-scan the QR code at your table."
      );
      return;
    }

    let cancelled = false;
    setTableLookupLoading(true);
    setTableLookupError("");
    fetch(
      `${apiBase}/branches/${encodeURIComponent(initialBranchId)}/tables/${encodeURIComponent(initialTable)}/session`,
      { cache: "no-store" }
    )
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as
          | DineInTableResolution
          | { error?: string };
        if (cancelled) return;
        if (!res.ok) {
          setResolvedTable(null);
          setTableLookupError(
            ("error" in data && data.error) ||
              "This dining table could not be verified. Please ask staff for assistance."
          );
          return;
        }
        const tableData = data as DineInTableResolution;
        setResolvedTable(tableData);
        const eligibility = canPlaceDineInOrder(tableData);
        setTableLookupError(eligibility.ok ? "" : eligibility.error);
      })
      .catch(() => {
        if (!cancelled) {
          setResolvedTable(null);
          setTableLookupError("Unable to verify your table right now. Please retry.");
        }
      })
      .finally(() => {
        if (!cancelled) setTableLookupLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [apiBase, initialBranchId, initialTable]);

  useEffect(() => {
    if (entries.length === 0) {
      setQuote(null);
      return;
    }
    if (fulfillment === "dine_in" && (tableLookupLoading || !dineInEligibility.ok)) {
      setQuote(null);
      return;
    }

    let cancelled = false;

    const loadQuote = async () => {
      setQuoteLoading(true);
      try {
        const res = await fetch(`${apiBase}/orders/quote`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fulfillment,
            ...(appliedCouponCode ? { couponCode: appliedCouponCode } : {}),
            ...(fulfillment === "dine_in" && dineInEligibility.ok
              ? {
                  branchId: dineInEligibility.branchId,
                  tableId: dineInEligibility.tableId,
                  dineInSessionId: dineInEligibility.sessionId,
                }
              : {
                  location: {
                    pin: activeLocation?.pin || undefined,
                    lat: deliveryCoords?.lat ?? activeLocation?.lat ?? undefined,
                    lng: deliveryCoords?.lng ?? activeLocation?.lng ?? undefined,
                    source:
                      activeLocation?.source ||
                      (deliveryCoords ? "geolocation" : "user-address"),
                  },
                }),
            items: entries.map((e) => ({
              productId: e.item.id,
              quantity: e.quantity,
              ...(e.packMultiplier !== undefined
                ? { packMultiplier: e.packMultiplier }
                : {}),
            })),
          }),
        });
        if (!res.ok) {
          if (!cancelled) setQuote(null);
          return;
        }
        const data = (await res.json()) as OrderQuote;
        if (!cancelled) setQuote(data);
      } catch {
        if (!cancelled) setQuote(null);
      } finally {
        if (!cancelled) setQuoteLoading(false);
      }
    };

    void loadQuote();

    return () => {
      cancelled = true;
    };
  }, [
    apiBase,
    entries,
    fulfillment,
    activeLocation,
    deliveryCoords,
    tableLookupLoading,
    dineInOk,
    dineInBranchId,
    dineInTableId,
    dineInSessionId,
    appliedCouponCode,
  ]);

  useEffect(() => {
    if (!authLoading && !customer) {
      const returnHref =
        dineInActive && initialBranchId && initialTable
          ? buildQrCheckoutHref(initialBranchId, initialTable)
          : "/checkout";
      router.replace(buildAuthHref("/login", returnHref));
    }
  }, [authLoading, customer, dineInActive, initialBranchId, initialTable, router]);

  if (authLoading || !customer) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-14 text-sm text-grey">
        {authLoading ? "Preparing checkout…" : "Redirecting to sign in…"}
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <EmptyState
        title="Your cart is empty"
        description="Explore our menu and find something you love."
        actionLabel="Explore Menu"
        actionHref="/menu"
      />
    );
  }

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!customer) {
      const returnHref =
        dineInActive && initialBranchId && initialTable
          ? buildQrCheckoutHref(initialBranchId, initialTable)
          : "/checkout";
      router.replace(buildAuthHref("/login", returnHref, { reason: "session-expired" }));
      return;
    }
    if (fulfillment === "dine_in") {
      if (tableLookupLoading) {
        setErrorMsg("Still checking your table. Please wait a moment.");
        return;
      }
      if (!dineInEligibility.ok) {
        setErrorMsg(tableLookupError || dineInEligibility.error);
        return;
      }
    }
    if (
      fulfillment === "delivery" &&
      hasSavedDeliveryAddress &&
      !showMapOverride &&
      !addressConfirmed
    ) {
      setErrorMsg("Please confirm your delivery address before placing the order.");
      return;
    }
    setErrorMsg("");
    setSubmitting(true);

    // Ensure any debounced cart edits are persisted before server-cart checkout
    await flushPendingSync();

    const resolvedAddress =
      deliveryCoords && fulfillment === "delivery"
        ? `${deliveryAddress} (Pin: ${deliveryCoords.lat.toFixed(5)}, ${deliveryCoords.lng.toFixed(5)})`
        : deliveryAddress;

    const requestBody = {
      fulfillment,
      paymentMethod,
      ...(appliedCouponCode ? { couponCode: appliedCouponCode } : {}),
      ...(fulfillment === "dine_in" && dineInEligibility.ok
        ? {
            branchId: dineInEligibility.branchId,
            tableId: dineInEligibility.tableId,
            dineInSessionId: dineInEligibility.sessionId,
          }
        : {
            location: {
              pin: activeLocation?.pin || undefined,
              lat: deliveryCoords?.lat ?? activeLocation?.lat ?? undefined,
              lng: deliveryCoords?.lng ?? activeLocation?.lng ?? undefined,
              source:
                activeLocation?.source ||
                (deliveryCoords ? "geolocation" : "user-address"),
            },
          }),
      customerName,
      customerPhone,
      deliveryAddress: fulfillment === "delivery" ? resolvedAddress : "",
      instructions,
      useServerCart: true,
      items: entries.map((entry) => ({
        productId: entry.item.id,
        quantity: entry.quantity,
        ...(entry.variantId !== undefined && entry.variantId !== null
          ? { variantId: entry.variantId }
          : {}),
        ...(entry.packMultiplier !== undefined
          ? { packMultiplier: entry.packMultiplier }
          : {}),
      })),
    };

    const signature = JSON.stringify(requestBody);
    if (!idempotencyRef.current || idempotencyRef.current.signature !== signature) {
      const key =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `mfc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      idempotencyRef.current = { signature, key };
    }

    try {
      const res = await fetch(`${apiBase}/orders`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyRef.current.key,
        },
        body: JSON.stringify(requestBody),
      });

      const payload = (await res.json()) as {
        order?: { id: string };
        accessToken?: string;
        error?: string;
      };

      if (!res.ok || !payload.order) {
        setErrorMsg(payload.error || "Something went wrong. Please try again.");
        setSubmitting(false);
        return;
      }

      if (payload.accessToken) {
        try {
          window.sessionStorage.setItem(
            `mfc_order_token_${payload.order.id}`,
            payload.accessToken
          );
        } catch {
          // Ignore storage restrictions
        }
      }

      idempotencyRef.current = null;
      try {
        window.sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);
      } catch {
        // Ignore storage restrictions
      }
      await refreshCart();
      router.push(`/orders/${payload.order.id}`);
    } catch {
      setErrorMsg("We couldn't reach MFC right now. Please check your internet and try again.");
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handlePlaceOrder} className="grid gap-8 lg:grid-cols-12">
      <div className="mfc-card-shadow space-y-6 rounded-[16px] border border-border-warm bg-surface p-6 sm:p-8 lg:col-span-7">
        {/* Fulfillment */}
        {initialTable && (
          <div
            className={`rounded-[12px] border px-4 py-2.5 text-xs font-semibold ${
              tableLookupLoading
                ? "border-border-warm bg-parchment text-charcoal"
                : dineInEligibility.ok
                  ? "border-[#C9E7D4] bg-[#EAF6EE] text-[#14663b]"
                  : "border-[#F3C8CD] bg-[#FCECED] text-[#991B1B]"
            }`}
          >
            {tableLookupLoading
              ? `Verifying Table ${initialTable} session…`
              : dineInEligibility.ok && resolvedTable
                ? `Dine-in verified: ${resolvedTable.branchName} · Table ${resolvedTable.tableCode} (${resolvedTable.label}) — Active session linked`
                : tableLookupError || (!dineInEligibility.ok ? dineInEligibility.error : "")}
          </div>
        )}
        <div>
          <span className="block font-sans text-sm font-medium text-charcoal">
            Order Type
          </span>
          <div
            className={`mt-2 grid gap-3 ${initialTable ? "grid-cols-3" : "grid-cols-2"}`}
          >
            {(initialTable
              ? (["dine_in", "pickup", "delivery"] as const)
              : (["pickup", "delivery"] as const)
            ).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setFulfillment(type)}
                className={`min-h-[44px] rounded-[10px] border px-4 py-2.5 text-sm font-semibold capitalize transition-colors ${
                  fulfillment === type
                    ? "border-saffron bg-saffron text-cream"
                    : "border-border-warm bg-cream text-charcoal hover:border-saffron"
                }`}
              >
                {type === "dine_in"
                  ? `Dine-In (${initialTable})`
                  : type === "pickup"
                    ? "Store Pickup"
                    : "Local Delivery"}
              </button>
            ))}
          </div>
        </div>

        {/* Customer Location (Server Routes Branch Internally for Pickup/Delivery) */}
        {fulfillment !== "dine_in" && (
        <div className="space-y-3 rounded-[12px] border border-border-warm bg-parchment/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <span className="block font-sans text-xs font-semibold uppercase tracking-wider text-grey">
                {fulfillment === "delivery" ? "Delivery Location" : "Order Location"}
              </span>
              <p className="mt-0.5 truncate text-sm font-bold text-charcoal">
                {activeLocation
                  ? `${activeLocation.label}${activeLocation.pin ? ` · ${activeLocation.pin}` : ""}`
                  : "Not set — we'll match the best available kitchen"}
              </p>
              {fulfillment === "delivery" &&
                hasSavedDeliveryAddress &&
                !showMapOverride && (
                  <p className="mt-0.5 text-xs text-grey">{deliveryAddress}</p>
                )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {fulfillment === "delivery" &&
                hasSavedDeliveryAddress &&
                !showMapOverride && (
                  <button
                    type="button"
                    onClick={() => setShowMapOverride(true)}
                    className="rounded-[8px] px-2.5 py-1.5 text-xs font-semibold text-grey hover:text-saffron"
                  >
                    Adjust pin
                  </button>
                )}
              <button
                type="button"
                onClick={openPicker}
                className="rounded-[8px] border border-border-warm bg-white px-3 py-1.5 text-xs font-bold text-saffron hover:border-saffron"
              >
                {activeLocation ? "Change" : "Set Location"}
              </button>
            </div>
          </div>

          {fulfillment === "delivery" &&
            hasSavedDeliveryAddress &&
            !showMapOverride && (
              <label className="flex cursor-pointer items-center gap-2.5 border-t border-border-warm/80 pt-3 text-xs font-semibold text-charcoal">
                <input
                  type="checkbox"
                  checked={addressConfirmed}
                  onChange={(e) => {
                    setAddressConfirmed(e.target.checked);
                    if (e.target.checked) setErrorMsg("");
                  }}
                  className="h-4 w-4 rounded accent-saffron"
                />
                <span>Yes, deliver to this saved address</span>
              </label>
            )}
        </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput
            label="Full Name"
            required
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Enter your full name"
          />
          <TextInput
            label="Mobile Number"
            type="tel"
            required
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
            placeholder="Enter your 10-digit mobile number"
          />
        </div>

        {fulfillment === "delivery" && savedAddresses.length > 0 && (
          <div className="space-y-2 rounded-[12px] border border-border-warm bg-white p-4">
            <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-grey">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              Saved Account Addresses
            </span>
            <div className="flex flex-wrap gap-2">
              {savedAddresses.map((addr) => {
                const formatted = [addr.doorNo, addr.street, addr.locality, addr.pin]
                  .filter(Boolean)
                  .join(", ");
                return (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => {
                      setDeliveryAddress(formatted);
                      if (addr.latitude != null && addr.longitude != null) {
                        setDeliveryCoords({ lat: addr.latitude, lng: addr.longitude });
                      }
                      setShowMapOverride(true);
                      setAddressConfirmed(true);
                      setErrorMsg("");
                    }}
                    className="rounded-full border border-border-warm bg-parchment/60 px-3 py-1.5 text-xs font-semibold text-charcoal transition hover:border-saffron hover:text-saffron"
                  >
                    {addr.tag} · {addr.pin}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {fulfillment === "delivery" &&
          (!hasSavedDeliveryAddress || showMapOverride) && (
            <div className="space-y-4">
              <AddressMapPicker
                branchId={selectedBranchId}
                branches={branches}
                onSelectAddress={(addr, lat, lng) => {
                  setDeliveryAddress(addr);
                  setDeliveryCoords({ lat, lng });
                }}
              />
              <TextInput
                label="Delivery Address"
                required
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="Enter your address or select a location"
              />
            </div>
          )}

        <TextInput
          label="Order Instructions"
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          placeholder="Add any special instructions"
        />

        {/* Canonical Payment Method (Server sets initial paymentStatus = 'unpaid') */}
        <div className="space-y-2 rounded-[12px] border border-border-warm bg-parchment/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-sans text-xs font-semibold uppercase tracking-wider text-grey">
              Payment Method
            </span>
            <span className="rounded-full border border-border-warm bg-white px-2.5 py-0.5 text-[11px] font-semibold text-charcoal">
              Status: Unpaid (set by server)
            </span>
          </div>
          <div className="rounded-[10px] border border-saffron bg-white px-4 py-3 text-sm font-semibold text-charcoal">
            {paymentMethod === "cod" ? "Cash on Delivery (COD)" : "Pay at Counter"}
            <p className="mt-0.5 text-xs font-normal text-grey">
              {paymentMethod === "cod"
                ? "Pay when your order arrives. Exact delivery location is verified for COD availability."
                : fulfillment === "dine_in"
                  ? "Pay at the counter after your meal."
                  : "Pay at the counter when picking up your order."}
            </p>
          </div>
          {deliveryCodDisabled && (
            <p
              role="alert"
              className="rounded-[10px] border border-error/30 bg-error/10 px-3 py-2 text-xs font-medium text-error"
            >
              {quote?.cod?.reason ||
                "Cash on Delivery is currently unavailable for this location. Please switch to Pickup."}
            </p>
          )}
          {hasUnavailableItems && (
            <div
              role="alert"
              className="rounded-[10px] border border-error/30 bg-error/10 px-3 py-2 text-xs font-medium text-error"
            >
              {quote?.unavailableReasons && quote.unavailableReasons.length > 0 ? (
                <ul className="space-y-1">
                  {quote.unavailableReasons.map((r) => (
                    <li key={r.productId}>{r.message}</li>
                  ))}
                  <li className="pt-0.5 text-[11px] opacity-85">
                    Please update quantities or remove these items to place your order.
                  </li>
                </ul>
              ) : (
                <p>
                  Currently unavailable: {quoteUnavailableItems.join(", ")}. Please remove these items to place your order.
                </p>
              )}
            </div>
          )}
        </div>

        {errorMsg && (
          <p
            role="alert"
            className="rounded-[10px] border border-error/30 bg-error/10 px-4 py-3 text-sm font-medium text-error"
          >
            {errorMsg}
          </p>
        )}
      </div>

      {/* Server-Calculated Order Summary */}
      <aside className="mfc-card-shadow h-fit space-y-5 rounded-[16px] border border-border-warm bg-surface p-6 sm:p-8 lg:col-span-5">
        <h2 className="font-serif text-2xl font-semibold text-charcoal">
          Order Summary
        </h2>

        {quoteLoading ? (
          <p className="text-sm text-grey">Checking availability…</p>
        ) : quote ? (
          <>
            <ul className="divide-y divide-border-warm text-sm">
              {quote.lines.map((line) => (
                <li
                  key={getCartLineKey(line.productId, line.packMultiplier)}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <span className="text-charcoal">
                    {line.quantity} × {line.name}
                  </span>
                  <span className="font-semibold text-charcoal tabular-nums">
                    {line.lineSubtotal !== null
                      ? `₹${line.lineSubtotal}`
                      : line.rateLabel}
                  </span>
                </li>
              ))}
            </ul>

            {/* Coupon Code Input (Authoritatively validated by MFC API) */}
            <div className="space-y-2 border-t border-border-warm pt-4">
              <label
                htmlFor="checkout-coupon"
                className="block text-xs font-semibold uppercase tracking-wider text-grey"
              >
                Coupon Code
              </label>
              <div className="flex gap-2">
                <input
                  id="checkout-coupon"
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Enter coupon code"
                  className="min-w-0 flex-1 rounded-[10px] border border-border-warm bg-white px-3 py-2 font-mono text-sm uppercase text-charcoal outline-none focus:border-saffron"
                />
                {appliedCouponCode ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedCouponCode("");
                      setCouponInput("");
                    }}
                    className="shrink-0 rounded-[10px] border border-border-warm bg-white px-3.5 py-2 text-xs font-bold text-charcoal hover:border-error hover:text-error"
                  >
                    Remove
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setAppliedCouponCode(couponInput.trim().toUpperCase())}
                    disabled={!couponInput.trim()}
                    className="shrink-0 rounded-[10px] bg-saffron px-4 py-2 text-xs font-bold text-white hover:bg-saffron-deep disabled:opacity-50"
                  >
                    Apply
                  </button>
                )}
              </div>
              {quote.offerError && (
                <p role="alert" className="text-xs font-medium text-error">
                  {quote.offerError.error}
                </p>
              )}
              {quote.appliedOffer && (
                <p className="text-xs font-semibold text-[#14663b]">
                  Applied: {quote.appliedOffer.title} ({quote.appliedOffer.badgeLabel})
                </p>
              )}

              <AvailableCouponsPicker
                items={entries.map((e) => ({
                  productId: e.item.id,
                  quantity: e.quantity,
                  ...(e.packMultiplier !== undefined ? { packMultiplier: e.packMultiplier } : {}),
                }))}
                branchId={fulfillment === "dine_in" && dineInEligibility.ok ? dineInEligibility.branchId : null}
                location={
                  fulfillment !== "dine_in"
                    ? {
                        pin: activeLocation?.pin || undefined,
                        lat: deliveryCoords?.lat ?? activeLocation?.lat ?? undefined,
                        lng: deliveryCoords?.lng ?? activeLocation?.lng ?? undefined,
                        source:
                          activeLocation?.source ||
                          (deliveryCoords ? "geolocation" : "user-address"),
                      }
                    : null
                }
                customerPhone={customerPhone}
                appliedCode={quote.appliedOffer ? appliedCouponCode : null}
                busy={quoteLoading}
                onApply={(code) => {
                  setCouponInput(code);
                  setAppliedCouponCode(code);
                }}
                onRemove={() => {
                  setAppliedCouponCode("");
                  setCouponInput("");
                }}
                onAppliedInvalidated={() => {
                  setAppliedCouponCode("");
                }}
              />
            </div>

            <div className="space-y-1.5 border-t border-border-warm pt-4">
              <div className="flex items-baseline justify-between text-sm text-grey">
                <span>Subtotal</span>
                <span className="tabular-nums">
                  {quote.knownSubtotal > 0
                    ? `₹${quote.originalSubtotalInr ?? quote.knownSubtotal}${quote.hasUnlistedRates ? " + in-store items" : ""}`
                    : "In-store rates"}
                </span>
              </div>
              {(quote.discountAmountInr ?? 0) > 0 && (
                <div className="flex items-baseline justify-between text-sm font-semibold text-[#14663b]">
                  <span>Discount</span>
                  <span className="tabular-nums">−₹{quote.discountAmountInr}</span>
                </div>
              )}
              <div className="flex items-baseline justify-between pt-1 text-base font-bold text-charcoal">
                <span>Payable Total</span>
                <span className="tabular-nums">
                  {quote.knownSubtotal > 0
                    ? `₹${quote.payableTotalInr ?? quote.knownSubtotal}${quote.hasUnlistedRates ? " + in-store items" : ""}`
                    : "In-store rates"}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-grey">
                Discounts, totals, and availability are verified atomically by the MFC API before order confirmation.
              </p>
            </div>
          </>
        ) : (
          <p className="text-sm text-grey">
            Server quote unavailable right now. You can still send your order via WhatsApp below.
          </p>
        )}

        <p className="text-center text-[11.5px] leading-relaxed text-grey">
          By placing this order, you agree to our{" "}
          <Link
            href="/terms-and-conditions"
            className="font-semibold text-saffron underline-offset-2 hover:underline"
          >
            Terms &amp; Conditions
          </Link>
          ,{" "}
          <Link
            href="/refund-and-cancellation-policy"
            className="font-semibold text-saffron underline-offset-2 hover:underline"
          >
            Refund &amp; Cancellation Policy
          </Link>
          {fulfillment === "delivery" && (
            <>
              , and{" "}
              <Link
                href="/delivery-policy"
                className="font-semibold text-saffron underline-offset-2 hover:underline"
              >
                Delivery Policy
              </Link>
            </>
          )}
          .
        </p>

        <Button
          type="submit"
          variant="Primary"
          size="Medium"
          disabled={
            submitting ||
            authLoading ||
            !customer ||
            deliveryCodDisabled ||
            hasUnavailableItems ||
            (fulfillment === "dine_in" &&
              (tableLookupLoading || !dineInEligibility.ok))
          }
          className="w-full"
        >
          {submitting
            ? "Preparing your order…"
            : !authLoading && !customer
              ? "Sign In Required to Order"
              : "Place Order"}
        </Button>

        <a
          href={buildWhatsAppUrl(branches, instructions)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[12px] border border-border-warm bg-cream px-4 py-2.5 text-sm font-semibold text-saffron hover:border-saffron"
        >
          <WhatsAppIcon className="h-4 w-4" />
          Order via WhatsApp Instead
        </a>
      </aside>
    </form>
  );
}
