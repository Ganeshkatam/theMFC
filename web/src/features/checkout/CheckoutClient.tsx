"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bike,
  Check,
  ChevronDown,
  FileText,
  Home,
  Info,
  Loader2,
  MapPin,
  Minus,
  Pencil,
  Plus,
  ShoppingBag,
  ShoppingCart,
  Store,
  Tag,
  User,
  Wallet,
} from "lucide-react";
import { useCart } from "@/components/CartContext";
import { useCustomerAuth } from "@/components/CustomerAuthContext";
import { DeliveryFeeInfoPopover } from "@/components/DeliveryFeeInfoPopover";
import { useLocation } from "@/components/LocationContext";
import { AvailableCouponsPicker } from "@/components/offers/AvailableCouponsPicker";
import { EmptyState } from "@/components/feedback/EmptyState";
import { getMenuItemImage } from "@/lib/images";
import { formatCleanAddress } from "@/lib/location";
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
import {
  classifyOrderSubmitOutcome,
  clearStoredCheckoutIdempotency,
  readStoredCheckoutIdempotency,
  resolveCheckoutIdempotencyKey,
} from "@/lib/checkoutIdempotency";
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

type CheckoutStep = 1 | 2;

function extractPinFromAddress(address: string, fallback = ""): string {
  if (fallback && /^\d{6}$/.test(fallback.trim())) return fallback.trim();
  const match = address.match(/\b(\d{6})\b/);
  return match ? match[1] : "";
}

function CheckoutStepper({ step }: { step: CheckoutStep }) {
  const steps = [
    { num: 1, label: "Details" },
    { num: 2, label: "Review & Pay" },
    { num: 3, label: "Confirmation" },
  ] as const;

  return (
    <nav aria-label="Checkout progress" className="w-full max-w-[440px]">
      <ol className="flex items-start">
        {steps.map((s, idx) => {
          const isCompleted = s.num < step;
          const isActive = s.num === step;
          return (
            <React.Fragment key={s.num}>
              <li className="flex shrink-0 flex-col items-center gap-1.5">
                <span
                  aria-current={isActive ? "step" : undefined}
                  className={`flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-bold transition-colors ${
                    isCompleted
                      ? "border-[#16A34A] bg-[#16A34A] text-white"
                      : isActive
                        ? "border-[#E0530D] bg-[#E0530D] text-white shadow-[0_4px_12px_rgba(224,83,13,0.28)]"
                        : "border-[#D8CEC4] bg-white text-[#7A6B60]"
                  }`}
                >
                  {isCompleted ? (
                    <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
                  ) : (
                    s.num
                  )}
                </span>
                <span
                  className={`whitespace-nowrap text-[11px] font-bold sm:text-xs ${
                    isActive
                      ? "text-[#C84E10]"
                      : isCompleted
                        ? "text-[#14532D]"
                        : "text-[#6E5C50]"
                  }`}
                >
                  {s.label}
                </span>
              </li>
              {idx < steps.length - 1 && (
                <li
                  aria-hidden="true"
                  className={`mx-2 mt-4 h-[2px] flex-1 rounded-full transition-colors ${
                    s.num < step ? "bg-[#16A34A]" : "bg-[#E4D8CC]"
                  }`}
                />
              )}
            </React.Fragment>
          );
        })}
      </ol>
    </nav>
  );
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
  const { customer, loading: authLoading, authedFetch, clearLocalSession } = useCustomerAuth();
  const {
    entries,
    totalQuantity,
    selectedBranchId,
    fulfillmentMode: cartFulfillment,
    setFulfillmentMode: setCartFulfillment,
    updateQty,
    refreshCart,
    flushPendingSync,
  } = useCart();
  const { activeLocation, openPicker, saveAddress } = useLocation();

  const hasQrTable = Boolean(initialTable && initialBranchId);
  const [step, setStep] = useState<CheckoutStep>(1);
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
  const [deliveryPin, setDeliveryPin] = useState(activeLocation?.pin || "");
  const [deliveryCoords, setDeliveryCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(
    activeLocation?.lat != null && activeLocation?.lng != null
      ? { lat: activeLocation.lat, lng: activeLocation.lng }
      : null
  );
  const [showMapOverride, setShowMapOverride] = useState(false);
  const [saveAddressForFuture, setSaveAddressForFuture] = useState(true);
  const [addressEdited, setAddressEdited] = useState(false);
  const [instructions, setInstructions] = useState("");
  const [couponOpen, setCouponOpen] = useState(false);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCouponCode, setAppliedCouponCode] = useState("");
  const [policyAccepted, setPolicyAccepted] = useState(false);
  const [quote, setQuote] = useState<OrderQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const deliveryCodDisabled =
    fulfillment === "delivery" && quote?.cod?.available === false;
  const quoteUnavailableItems = quote?.unavailableItems ?? [];
  const hasUnavailableItems = quoteUnavailableItems.length > 0;
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const submittingRef = useRef(false);
  const draftHydratedRef = useRef(false);

  // Drop any stale checkout idempotency key belonging to a different customer
  useEffect(() => {
    try {
      const existing = readStoredCheckoutIdempotency(window.sessionStorage);
      if (existing && (!customer?.id || existing.customerId !== customer.id)) {
        clearStoredCheckoutIdempotency(window.sessionStorage);
      }
    } catch {
      // Ignore storage restrictions
    }
  }, [customer?.id]);

  // Restore non-sensitive checkout form draft across smooth updates/reloads
  useEffect(() => {
    if (draftHydratedRef.current) return;
    draftHydratedRef.current = true;
    try {
      const draft = parseCheckoutDraft(window.sessionStorage.getItem(CHECKOUT_DRAFT_KEY));
      if (!draft) return;
      queueMicrotask(() => {
        if (draft.customerName) setCustomerName((prev) => prev || draft.customerName);
        if (draft.customerPhone) setCustomerPhone((prev) => prev || draft.customerPhone);
        if (draft.deliveryAddress) setDeliveryAddress((prev) => prev || draft.deliveryAddress);
        if (draft.instructions) setInstructions((prev) => prev || draft.instructions);
        if (draft.couponInput) {
          setCouponInput((prev) => prev || draft.couponInput);
          setCouponOpen(true);
        }
        if (draft.appliedCouponCode) {
          setAppliedCouponCode((prev) => prev || draft.appliedCouponCode);
          setCouponOpen(true);
        }
      });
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
    queueMicrotask(() => {
      if (activeLocation.address && activeLocation.address.trim().length >= 6) {
        setDeliveryAddress(activeLocation.address.trim());
      }
      if (activeLocation.pin) {
        setDeliveryPin(activeLocation.pin);
      }
      if (activeLocation.lat != null && activeLocation.lng != null) {
        setDeliveryCoords({ lat: activeLocation.lat, lng: activeLocation.lng });
      }
      setShowMapOverride(false);
      setAddressEdited(false);
    });
  }, [activeLocation]);

  // Prefill customer name/phone and fetch saved account addresses when signed in
  useEffect(() => {
    let cancelled = false;
    if (!customer) {
      queueMicrotask(() => {
        if (!cancelled) setSavedAddresses([]);
      });
      return () => {
        cancelled = true;
      };
    }
    queueMicrotask(() => {
      if (cancelled) return;
      setCustomerName((prev) => prev || customer.name || "");
      if (customer.phone) {
        setCustomerPhone((prev) => prev || customer.phone || "");
      }
    });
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
        queueMicrotask(() => {
          setCouponInput(clean);
          setAppliedCouponCode(clean);
          setCouponOpen(true);
        });
      }
    } catch {
      // Ignore URL parsing errors
    }
  }, []);

  // Resolve real table & active dine-in session when customer arrives via table QR code
  useEffect(() => {
    if (!initialTable) {
      queueMicrotask(() => {
        setResolvedTable(null);
        setTableLookupError("");
        setTableLookupLoading(false);
      });
      return;
    }
    if (!initialBranchId) {
      queueMicrotask(() => {
        setResolvedTable(null);
        setDineInActive(true);
        setTableLookupLoading(false);
        setTableLookupError(
          "Branch reference is missing from this table QR link. Please re-scan the QR code at your table."
        );
      });
      return;
    }

    let cancelled = false;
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

  // Refresh authoritative quote whenever items, fulfillment, location, or coupon change
  useEffect(() => {
    if (entries.length === 0) {
      queueMicrotask(() => setQuote(null));
      return;
    }
    if (fulfillment === "dine_in" && (tableLookupLoading || !dineInOk)) {
      queueMicrotask(() => setQuote(null));
      return;
    }

    let cancelled = false;

    const loadQuote = async () => {
      setQuoteLoading(true);
      try {
        const effectivePin = extractPinFromAddress(
          deliveryAddress,
          deliveryPin || activeLocation?.pin || ""
        );
        const res = await fetch(`${apiBase}/orders/quote`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fulfillment,
            ...(appliedCouponCode ? { couponCode: appliedCouponCode } : {}),
            ...(fulfillment === "dine_in" && dineInOk
              ? {
                  branchId: dineInBranchId,
                  tableId: dineInTableId,
                  dineInSessionId: dineInSessionId,
                }
              : {
                  location: {
                    pin: effectivePin || undefined,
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
    deliveryAddress,
    deliveryPin,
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
      <div className="mx-auto flex max-w-4xl items-center gap-2 px-4 py-14 text-sm text-[#6E5C50]">
        <Loader2 className="h-4 w-4 animate-spin text-[#E0530D]" aria-hidden="true" />
        <span>{authLoading ? "Preparing checkout…" : "Redirecting to sign in…"}</span>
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

  const formattedDeliveryAddress = formatCleanAddress(
    [deliveryAddress],
    deliveryPin || activeLocation?.pin
  );
  const locationLabel = activeLocation?.label || "Delivery Address";
  const locationPin = extractPinFromAddress(
    formattedDeliveryAddress,
    deliveryPin || activeLocation?.pin || ""
  );
  const cleanPhoneDigits = customerPhone.replace(/\D/g, "");

  const validateDetailsStep = (): boolean => {
    if (fulfillment === "dine_in") {
      if (tableLookupLoading) {
        setErrorMsg("Still checking your table. Please wait a moment.");
        return false;
      }
      if (!dineInEligibility.ok) {
        setErrorMsg(tableLookupError || dineInEligibility.error);
        return false;
      }
    }
    if (fulfillment === "delivery" && formattedDeliveryAddress.trim().length < 6) {
      setErrorMsg("Please select or enter your delivery address.");
      return false;
    }
    if (customerName.trim().length < 2) {
      setErrorMsg("Please enter your full name.");
      return false;
    }
    if (cleanPhoneDigits.length < 10) {
      setErrorMsg("Please enter a valid 10-digit mobile number.");
      return false;
    }
    if (!policyAccepted) {
      setErrorMsg("Please agree to the Terms & Conditions and policies to continue.");
      return false;
    }
    if (hasUnavailableItems) {
      setErrorMsg("Please remove or adjust unavailable items before continuing.");
      return false;
    }
    setErrorMsg("");
    return true;
  };

  const handleContinueToReview = () => {
    if (!validateDetailsStep()) return;
    setStep(2);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 1) {
      handleContinueToReview();
      return;
    }
    if (submittingRef.current || submitting) return;
    if (!validateDetailsStep()) return;
    if (deliveryCodDisabled) {
      setErrorMsg(
        quote?.cod?.reason ||
          "Cash on Delivery is currently unavailable for this location. Please switch to Pickup."
      );
      return;
    }

    setErrorMsg("");
    submittingRef.current = true;
    setSubmitting(true);

    // Ensure any debounced cart edits are persisted before server-cart checkout
    await flushPendingSync();

    // Persist new/edited address to the customer's account if opted in
    if (
      fulfillment === "delivery" &&
      saveAddressForFuture &&
      (addressEdited || !hasSavedDeliveryAddress) &&
      locationPin.length === 6
    ) {
      const parts = formattedDeliveryAddress
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean);
      const doorNo = parts[0] || formattedDeliveryAddress.slice(0, 40);
      const street = parts.slice(1).join(", ") || formattedDeliveryAddress;
      void saveAddress({
        tag: "Home",
        doorNo,
        street,
        pin: locationPin,
        lat: deliveryCoords?.lat ?? null,
        lng: deliveryCoords?.lng ?? null,
        isDefault: savedAddresses.length === 0,
      }).catch(() => {});
    }

    const resolvedAddress =
      deliveryCoords && fulfillment === "delivery"
        ? `${formattedDeliveryAddress} (Pin: ${deliveryCoords.lat.toFixed(5)}, ${deliveryCoords.lng.toFixed(5)})`
        : formattedDeliveryAddress;

    const requestBody = {
      fulfillment,
      paymentMethod,
      policyAccepted: true,
      ...(appliedCouponCode ? { couponCode: appliedCouponCode } : {}),
      ...(fulfillment === "dine_in" && dineInEligibility.ok
        ? {
            branchId: dineInEligibility.branchId,
            tableId: dineInEligibility.tableId,
            dineInSessionId: dineInEligibility.sessionId,
          }
        : {
            location: {
              pin: locationPin || undefined,
              lat: deliveryCoords?.lat ?? activeLocation?.lat ?? undefined,
              lng: deliveryCoords?.lng ?? activeLocation?.lng ?? undefined,
              source:
                activeLocation?.source ||
                (deliveryCoords ? "geolocation" : "user-address"),
            },
          }),
      customerName: customerName.trim(),
      customerPhone: customerPhone.replace(/\s+/g, ""),
      deliveryAddress: fulfillment === "delivery" ? resolvedAddress : "",
      instructions: instructions.trim(),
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

    const storage = typeof window !== "undefined" ? window.sessionStorage : null;
    const { record: idempotencyRecord } = resolveCheckoutIdempotencyKey({
      storage,
      input: {
        customerId: customer?.id || "",
        branchId:
          quote?.branchId ||
          (dineInEligibility.ok ? dineInEligibility.branchId : null) ||
          selectedBranchId ||
          null,
        fulfillment,
        paymentMethod,
        dineInSessionId: dineInEligibility.ok ? dineInEligibility.sessionId : null,
        dineInTableId: dineInEligibility.ok ? dineInEligibility.tableId : null,
        couponCode: appliedCouponCode || null,
        customerName: requestBody.customerName,
        customerPhone: requestBody.customerPhone,
        deliveryAddress: requestBody.deliveryAddress,
        instructions: requestBody.instructions,
        items: requestBody.items,
      },
    });

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 25_000);

    try {
      const res = await fetch(`${apiBase}/orders`, {
        method: "POST",
        credentials: "include",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyRecord.key,
        },
        body: JSON.stringify(requestBody),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        order?: { id: string };
        accessToken?: string;
        code?: string;
        error?: string;
        idempotentReplay?: boolean;
      };

      const outcome = classifyOrderSubmitOutcome({
        status: res.status,
        payload,
      });

      if (outcome.clearKey) {
        clearStoredCheckoutIdempotency(storage);
      }
      if (outcome.clearSession) {
        clearLocalSession();
      }

      if (outcome.action !== "clear_and_navigate" || !payload.order?.id) {
        setErrorMsg(outcome.message || "Something went wrong. Please try again.");
        submittingRef.current = false;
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

      if (outcome.clearDraft) {
        try {
          window.sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);
        } catch {
          // Ignore storage restrictions
        }
      }
      await refreshCart();
      router.push(`/orders/${payload.order.id}`);
    } catch (err) {
      const timedOut =
        err instanceof Error && err.name === "AbortError";
      const outcome = classifyOrderSubmitOutcome({
        networkError: !timedOut,
        timedOut,
      });
      setErrorMsg(
        outcome.message ||
          "We couldn't reach MFC right now. Please check your internet and try again."
      );
      submittingRef.current = false;
      setSubmitting(false);
    } finally {
      window.clearTimeout(timeoutId);
    }
  };

  const orderSummaryCount = totalQuantity > 0 ? totalQuantity : entries.reduce((s, e) => s + e.quantity, 0);

  return (
    <form onSubmit={handlePlaceOrder} noValidate className="space-y-6">
      {/* Clean Header + 3-Step Stepper */}
      <header className="flex flex-col gap-5 pb-1 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3.5">
          <span
            aria-hidden="true"
            className="mt-1 h-12 w-1.5 shrink-0 rounded-full bg-[#E0530D]"
          />
          <div>
            <h1 className="font-serif text-[28px] font-bold leading-tight text-[#241309] sm:text-[34px]">
              Checkout
            </h1>
            <p className="mt-1 text-sm text-[#6E5C50]">
              {step === 1
                ? "Review your order, set delivery details and place your order."
                : "Confirm your payment method and place your order."}
            </p>
          </div>
        </div>

        <div className="md:min-w-[360px]">
          <CheckoutStepper step={step} />
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left Column: Step 1 (Details) or Step 2 (Review & Pay) */}
        <div className="space-y-4 lg:col-span-7">
          {step === 1 ? (
            <>
              {initialTable && (
                <div
                  className={`rounded-2xl border px-4 py-3 text-xs font-semibold ${
                    tableLookupLoading
                      ? "border-[#E9DBCC] bg-white text-[#241309]"
                      : dineInEligibility.ok
                        ? "border-[#C9E7D4] bg-[#EAF6EE] text-[#14663B]"
                        : "border-[#F3C8CD] bg-[#FCECED] text-[#991B1B]"
                  }`}
                >
                  {tableLookupLoading
                    ? `Checking Table ${initialTable}…`
                    : dineInEligibility.ok && resolvedTable
                      ? `Dine-in table linked: ${resolvedTable.branchName} · Table ${resolvedTable.tableCode} (${resolvedTable.label})`
                      : tableLookupError || (!dineInEligibility.ok ? dineInEligibility.error : "")}
                </div>
              )}

              {/* Order Type Card */}
              <section className="rounded-3xl border border-[#EFE3D7] bg-white p-5 shadow-[0_8px_28px_rgba(36,19,9,0.05)] sm:p-6">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF1E6] text-[#E0530D]">
                    <ShoppingBag className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="text-[17px] font-bold text-[#241309]">
                      Order Type
                    </h2>
                    <p className="mt-0.5 text-xs text-[#6E5C50]">
                      How would you like to get your order?
                    </p>
                  </div>
                </div>

                <div
                  role="radiogroup"
                  aria-label="Order Type"
                  className={`mt-4 grid gap-3 ${initialTable ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}
                >
                  {(initialTable
                    ? ([
                        {
                          value: "delivery" as const,
                          title: "Delivery",
                          subtitle: "Get it delivered to your location",
                          Icon: Bike,
                        },
                        {
                          value: "pickup" as const,
                          title: "Pickup",
                          subtitle: "Collect from a branch",
                          Icon: Store,
                        },
                        {
                          value: "dine_in" as const,
                          title: `Dine-In (${initialTable})`,
                          subtitle: "Served at your table",
                          Icon: ShoppingBag,
                        },
                      ] as const)
                    : ([
                        {
                          value: "delivery" as const,
                          title: "Delivery",
                          subtitle: "Get it delivered to your location",
                          Icon: Bike,
                        },
                        {
                          value: "pickup" as const,
                          title: "Pickup",
                          subtitle: "Collect from a branch",
                          Icon: Store,
                        },
                      ] as const)
                  ).map(({ value, title, subtitle, Icon }) => {
                    const selected = fulfillment === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setFulfillment(value)}
                        className={`flex min-h-[72px] items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3.5 text-left transition ${
                          selected
                            ? "border-[#E0530D] bg-[#FFF8F2] shadow-[0_4px_14px_rgba(224,83,13,0.1)]"
                            : "border-[#E9DFD4] bg-white hover:border-[#D9A788]"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <Icon
                            className={`h-6 w-6 shrink-0 ${
                              selected ? "text-[#E0530D]" : "text-[#574940]"
                            }`}
                            strokeWidth={1.8}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="text-[15px] font-bold text-[#241309]">
                              {title}
                            </p>
                            <p className="text-xs text-[#6E5C50]">{subtitle}</p>
                          </div>
                        </div>
                        <span
                          aria-hidden="true"
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                            selected ? "border-[#E0530D]" : "border-[#C9BEB3]"
                          }`}
                        >
                          {selected && (
                            <span className="h-2.5 w-2.5 rounded-full bg-[#E0530D]" />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Delivery / Order Location Card */}
              {fulfillment !== "dine_in" && (
                <section className="rounded-3xl border border-[#EFE3D7] bg-white p-5 shadow-[0_8px_28px_rgba(36,19,9,0.05)] sm:p-6">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF1E6] text-[#E0530D]">
                      <MapPin className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h2 className="text-[17px] font-bold text-[#241309]">
                      {fulfillment === "delivery" ? "Delivery Location" : "Pickup Area"}
                    </h2>
                  </div>

                  {!showMapOverride && hasSavedDeliveryAddress ? (
                    <div className="mt-4 flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[#ECE2D8] bg-[#FCF9F6] p-4">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <Home
                          className="mt-0.5 h-5 w-5 shrink-0 text-[#C84E10]"
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-[#241309]">
                            {locationLabel}
                            {locationPin ? ` – ${locationPin}` : ""}
                          </p>
                          <p className="mt-0.5 text-xs leading-relaxed text-[#574940]">
                            {formattedDeliveryAddress}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          fulfillment === "delivery"
                            ? setShowMapOverride(true)
                            : openPicker()
                        }
                        className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border border-[#E5D3C2] bg-white px-3.5 text-xs font-bold text-[#C84E10] transition hover:border-[#E0530D] hover:bg-[#FFF8F2]"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                    </div>
                  ) : fulfillment === "pickup" ? (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#ECE2D8] bg-[#FCF9F6] p-4">
                      <p className="text-xs text-[#574940]">
                        {activeLocation
                          ? `${activeLocation.label}${activeLocation.pin ? ` – ${activeLocation.pin}` : ""}`
                          : "Choose your location so we can match the nearest branch."}
                      </p>
                      <button
                        type="button"
                        onClick={openPicker}
                        className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border border-[#E5D3C2] bg-white px-3.5 text-xs font-bold text-[#C84E10] hover:border-[#E0530D]"
                      >
                        {activeLocation ? "Change" : "Set Location"}
                      </button>
                    </div>
                  ) : null}

                  {fulfillment === "delivery" && (!hasSavedDeliveryAddress || showMapOverride) && (
                    <div className="mt-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#574940]">
                          Pin your exact drop-off spot on the map
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={openPicker}
                            className="text-xs font-bold text-[#C84E10] hover:underline"
                          >
                            Saved addresses
                          </button>
                          {hasSavedDeliveryAddress && (
                            <button
                              type="button"
                              onClick={() => setShowMapOverride(false)}
                              className="text-xs font-semibold text-[#6E5C50] hover:text-[#241309]"
                            >
                              Done
                            </button>
                          )}
                        </div>
                      </div>

                      <AddressMapPicker
                        branchId={selectedBranchId}
                        branches={branches}
                        initialCoords={
                          deliveryCoords ? [deliveryCoords.lat, deliveryCoords.lng] : null
                        }
                        onSelectAddress={(addr, lat, lng) => {
                          setDeliveryAddress(addr);
                          setDeliveryPin(extractPinFromAddress(addr));
                          setDeliveryCoords({ lat, lng });
                          setAddressEdited(true);
                          setErrorMsg("");
                        }}
                      />

                      <div>
                        <label
                          htmlFor="checkout-address"
                          className="mb-1.5 block text-xs font-bold text-[#241309]"
                        >
                          Full Delivery Address <span className="text-[#C82333]">*</span>
                        </label>
                        <input
                          id="checkout-address"
                          type="text"
                          required
                          value={deliveryAddress}
                          onChange={(e) => {
                            setDeliveryAddress(e.target.value);
                            setDeliveryPin(extractPinFromAddress(e.target.value, deliveryPin));
                            setAddressEdited(true);
                            setErrorMsg("");
                          }}
                          placeholder="House no., street, landmark, PIN code"
                          className="h-11 w-full rounded-xl border border-[#DFD2C5] bg-white px-3.5 text-sm text-[#241309] outline-none transition focus:border-[#E0530D] focus-visible:ring-2 focus-visible:ring-[#E0530D]/20"
                        />
                      </div>
                    </div>
                  )}

                  {fulfillment === "delivery" && savedAddresses.length > 0 && showMapOverride && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {savedAddresses.map((addr) => {
                        const formatted = formatCleanAddress(
                          [addr.doorNo, addr.street, addr.locality],
                          addr.pin
                        );
                        return (
                          <button
                            key={addr.id}
                            type="button"
                            onClick={() => {
                              setDeliveryAddress(formatted);
                              setDeliveryPin(addr.pin || "");
                              if (addr.latitude != null && addr.longitude != null) {
                                setDeliveryCoords({ lat: addr.latitude, lng: addr.longitude });
                              }
                              setAddressEdited(false);
                              setShowMapOverride(false);
                              setErrorMsg("");
                            }}
                            className="rounded-full border border-[#E6D7C8] bg-[#FCF9F6] px-3 py-1.5 text-xs font-semibold text-[#241309] transition hover:border-[#E0530D] hover:text-[#C84E10]"
                          >
                            {addr.tag} · {addr.pin}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {fulfillment === "delivery" && (
                    <label className="mt-3.5 flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-[#241309]">
                      <input
                        type="checkbox"
                        checked={saveAddressForFuture}
                        onChange={(e) => setSaveAddressForFuture(e.target.checked)}
                        className="h-4 w-4 rounded accent-[#E0530D]"
                      />
                      <span>Save this address for future orders</span>
                    </label>
                  )}
                </section>
              )}

              {/* Contact Details Card */}
              <section className="rounded-3xl border border-[#EFE3D7] bg-white p-5 shadow-[0_8px_28px_rgba(36,19,9,0.05)] sm:p-6">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF1E6] text-[#E0530D]">
                    <User className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h2 className="text-[17px] font-bold text-[#241309]">
                    Contact Details
                  </h2>
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="checkout-name"
                      className="mb-1.5 block text-xs font-bold text-[#241309]"
                    >
                      Full Name <span className="text-[#C82333]">*</span>
                    </label>
                    <input
                      id="checkout-name"
                      type="text"
                      required
                      autoComplete="name"
                      value={customerName}
                      onChange={(e) => {
                        setCustomerName(e.target.value);
                        setErrorMsg("");
                      }}
                      placeholder="Enter your full name"
                      className="h-11 w-full rounded-xl border border-[#DFD2C5] bg-white px-3.5 text-sm font-medium text-[#241309] outline-none transition focus:border-[#E0530D] focus-visible:ring-2 focus-visible:ring-[#E0530D]/20"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="checkout-phone"
                      className="mb-1.5 block text-xs font-bold text-[#241309]"
                    >
                      Mobile Number <span className="text-[#C82333]">*</span>
                    </label>
                    <input
                      id="checkout-phone"
                      type="tel"
                      required
                      autoComplete="tel"
                      value={customerPhone}
                      onChange={(e) => {
                        setCustomerPhone(e.target.value);
                        setErrorMsg("");
                      }}
                      placeholder="Enter 10-digit mobile number"
                      className="h-11 w-full rounded-xl border border-[#DFD2C5] bg-white px-3.5 text-sm font-medium text-[#241309] tabular-nums outline-none transition focus:border-[#E0530D] focus-visible:ring-2 focus-visible:ring-[#E0530D]/20"
                    />
                  </div>
                </div>
              </section>

              {/* Instructions Card */}
              <section className="rounded-3xl border border-[#EFE3D7] bg-white p-5 shadow-[0_8px_28px_rgba(36,19,9,0.05)] sm:p-6">
                <label
                  htmlFor="checkout-instructions"
                  className="flex items-center gap-3 text-[17px] font-bold text-[#241309]"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF1E6] text-[#E0530D]">
                    <FileText className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span>
                    {fulfillment === "delivery"
                      ? "Delivery Instructions"
                      : "Order Instructions"}{" "}
                    <span className="text-xs font-normal text-[#7A685B]">(Optional)</span>
                  </span>
                </label>
                <textarea
                  id="checkout-instructions"
                  rows={2}
                  maxLength={300}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder={
                    fulfillment === "delivery"
                      ? "Add any special instructions (e.g., doorstep delivery, call on arrival, etc.)"
                      : "Add spice preference, cutlery request, or pickup notes"
                  }
                  className="mt-3.5 w-full resize-none rounded-xl border border-[#DFD2C5] bg-[#FCF9F6] px-3.5 py-3 text-sm text-[#241309] placeholder:text-[#8E7B6D] outline-none transition focus:border-[#E0530D] focus:bg-white focus-visible:ring-2 focus-visible:ring-[#E0530D]/20"
                />
              </section>
            </>
          ) : (
            /* Step 2: Review & Pay */
            <>
              <section className="rounded-3xl border border-[#EFE3D7] bg-white p-5 shadow-[0_8px_28px_rgba(36,19,9,0.05)] sm:p-6">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-[17px] font-bold text-[#241309]">
                    Order Details
                  </h2>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[#E5D3C2] bg-white px-3 text-xs font-bold text-[#C84E10] hover:border-[#E0530D]"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                </div>

                <dl className="mt-4 divide-y divide-[#F1E6DB] text-xs">
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="font-semibold text-[#6E5C50]">Order Type</dt>
                    <dd className="font-bold text-[#241309]">
                      {fulfillment === "delivery"
                        ? "Delivery"
                        : fulfillment === "dine_in"
                          ? `Dine-In (${initialTable})`
                          : "Pickup"}
                    </dd>
                  </div>
                  {fulfillment === "delivery" && (
                    <div className="flex justify-between gap-4 py-2.5">
                      <dt className="shrink-0 font-semibold text-[#6E5C50]">
                        Delivery Address
                      </dt>
                      <dd className="max-w-[70%] text-right font-medium text-[#241309]">
                        {formattedDeliveryAddress}
                      </dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="font-semibold text-[#6E5C50]">Contact</dt>
                    <dd className="font-medium text-[#241309] tabular-nums">
                      {customerName} · {customerPhone}
                    </dd>
                  </div>
                  {instructions.trim() && (
                    <div className="flex justify-between gap-4 py-2.5">
                      <dt className="shrink-0 font-semibold text-[#6E5C50]">
                        Instructions
                      </dt>
                      <dd className="max-w-[70%] text-right font-medium text-[#241309]">
                        {instructions.trim()}
                      </dd>
                    </div>
                  )}
                </dl>
              </section>

              <section className="rounded-3xl border border-[#EFE3D7] bg-white p-5 shadow-[0_8px_28px_rgba(36,19,9,0.05)] sm:p-6">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF1E6] text-[#E0530D]">
                    <Wallet className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="text-[17px] font-bold text-[#241309]">
                      Payment Method
                    </h2>
                    <p className="mt-0.5 text-xs text-[#6E5C50]">
                      Simple offline payment when you receive your order.
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border-2 border-[#E0530D] bg-[#FFF8F2] p-4">
                  <div>
                    <p className="text-[15px] font-bold text-[#241309]">
                      {paymentMethod === "cod" ? "Cash on Delivery (COD)" : "Pay at Counter"}
                    </p>
                    <p className="mt-0.5 text-xs text-[#6E5C50]">
                      {paymentMethod === "cod"
                        ? "Pay with cash when your order arrives."
                        : fulfillment === "dine_in"
                          ? "Pay at the counter after your meal."
                          : "Pay at the counter when picking up your order."}
                    </p>
                  </div>
                  <span
                    aria-hidden="true"
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-[#E0530D]"
                  >
                    <span className="h-2.5 w-2.5 rounded-full bg-[#E0530D]" />
                  </span>
                </div>

                {deliveryCodDisabled && (
                  <p
                    role="alert"
                    className="mt-3 flex items-start gap-2 rounded-xl border border-[#F3C8CD] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-semibold text-[#991B1B]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {quote?.cod?.reason ||
                        "Cash on Delivery is currently unavailable for this location. Please switch to Pickup."}
                    </span>
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="mt-4 inline-flex min-h-[38px] items-center gap-1.5 text-xs font-bold text-[#6E5C50] transition hover:text-[#241309]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Back to Details</span>
                </button>
              </section>
            </>
          )}

          {hasUnavailableItems && (
            <div
              role="alert"
              className="rounded-2xl border border-[#F3C8CD] bg-[#FEF2F2] px-4 py-3 text-xs font-semibold text-[#991B1B]"
            >
              {quote?.unavailableReasons && quote.unavailableReasons.length > 0 ? (
                <ul className="space-y-1">
                  {quote.unavailableReasons.map((r) => (
                    <li key={r.productId}>{r.message}</li>
                  ))}
                  <li className="pt-0.5 text-[11px] font-normal">
                    Please update quantities or remove these items to place your order.
                  </li>
                </ul>
              ) : (
                <p>
                  Currently unavailable: {quoteUnavailableItems.join(", ")}. Please remove these items to continue.
                </p>
              )}
            </div>
          )}

          {errorMsg && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-2xl border border-[#F3C8CD] bg-[#FEF2F2] px-4 py-3 text-xs font-semibold text-[#991B1B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </p>
          )}
        </div>

        {/* Right Column: Sticky Order Summary Card */}
        <aside className="h-fit space-y-4 rounded-3xl border border-[#EFE3D7] bg-white p-5 shadow-[0_12px_32px_rgba(36,19,9,0.06)] sm:p-6 lg:sticky lg:top-24 lg:col-span-5">
          <div className="flex items-center gap-2.5">
            <ShoppingCart className="h-5 w-5 text-[#E0530D]" aria-hidden="true" />
            <h2 className="font-serif text-[22px] font-bold text-[#241309]">
              Order Summary
            </h2>
            <span className="text-xs font-semibold text-[#6E5C50] tabular-nums">
              ({orderSummaryCount} {orderSummaryCount === 1 ? "item" : "items"})
            </span>
          </div>

          {/* Line items with thumbnail + live qty stepper */}
          <ul className="divide-y divide-[#F2E7DC]">
            {entries.map((entry) => {
              const key = getCartLineKey(entry.item.id, entry.packMultiplier);
              const unitRate = entry.item.rate;
              const lineTotal = unitRate !== null ? unitRate * entry.quantity : null;
              return (
                <li
                  key={key}
                  className="flex items-center gap-3 py-3 first:pt-1"
                >
                  <img
                    src={getMenuItemImage(entry.item)}
                    alt={entry.item.name}
                    width={56}
                    height={56}
                    className="h-14 w-14 shrink-0 rounded-xl border border-[#EFE3D7] bg-[#FDF7F0] object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-[#241309]">
                      {entry.item.name}
                    </p>
                    <p className="text-xs capitalize text-[#7A685B]">
                      {entry.item.category.replace(/-/g, " ")} • {entry.item.unit}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5">
                    <div
                      role="group"
                      aria-label={`Quantity for ${entry.item.name}`}
                      className="inline-flex h-8 items-center gap-1 rounded-full border border-[#E5D7C8] bg-white px-1 text-xs font-bold text-[#241309]"
                    >
                      <button
                        type="button"
                        aria-label={`Decrease quantity of ${entry.item.name}`}
                        onClick={() =>
                          updateQty(entry.item.id, entry.quantity - 1, entry.packMultiplier)
                        }
                        className="flex h-6 w-6 items-center justify-center rounded-full text-[#6E5C50] transition hover:bg-[#FFF1E6] hover:text-[#E0530D]"
                      >
                        <Minus className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <span className="min-w-[16px] text-center tabular-nums">
                        {entry.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={entry.quantity >= 50}
                        aria-label={`Increase quantity of ${entry.item.name}`}
                        onClick={() =>
                          updateQty(entry.item.id, entry.quantity + 1, entry.packMultiplier)
                        }
                        className="flex h-6 w-6 items-center justify-center rounded-full text-[#6E5C50] transition hover:bg-[#FFF1E6] hover:text-[#E0530D] disabled:opacity-40"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                    <span className="min-w-[50px] text-right text-sm font-bold text-[#241309] tabular-nums">
                      {lineTotal !== null ? `₹${lineTotal}` : "—"}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Quote Totals */}
          <div className="space-y-2 border-t border-[#EFE3D7] pt-3.5 text-sm">
            {quoteLoading && !quote ? (
              <p className="inline-flex items-center gap-2 text-xs text-[#6E5C50]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E0530D]" aria-hidden="true" />
                <span>Calculating total…</span>
              </p>
            ) : quote ? (
              <>
                <div className="flex items-baseline justify-between text-[#574940]">
                  <span>Subtotal</span>
                  <span className="font-semibold text-[#241309] tabular-nums">
                    {quote.knownSubtotal > 0
                      ? `₹${quote.originalSubtotalInr ?? quote.knownSubtotal}${quote.hasUnlistedRates ? " +" : ""}`
                      : "In-store rates"}
                  </span>
                </div>
                {fulfillment === "delivery" && (
                  <div className="flex items-baseline justify-between text-[#574940]">
                    <span className="inline-flex items-center gap-1">
                      <span>Delivery Fee</span>
                      <DeliveryFeeInfoPopover
                        mode="delivery"
                        branchName={
                          quote.branchName ||
                          branches.find((b) => b.id === (quote.branchId || selectedBranchId))?.shortName ||
                          branches.find((b) => b.id === (quote.branchId || selectedBranchId))?.name
                        }
                        distanceKm={quote.cod?.distanceKm ?? null}
                        deliveryRadiusKm={
                          quote.cod?.maxRadiusKm ??
                          branches.find((b) => b.id === (quote.branchId || selectedBranchId))?.deliveryRadiusKm ??
                          null
                        }
                        codAvailable={quote.cod?.available ?? null}
                        codReason={quote.cod?.reason ?? null}
                      />
                    </span>
                    <span className="font-semibold text-[#15803D]">Free</span>
                  </div>
                )}
                {(quote.discountAmountInr ?? 0) > 0 && (
                  <div className="flex items-baseline justify-between font-semibold text-[#15803D]">
                    <span>Discount</span>
                    <span className="tabular-nums">−₹{quote.discountAmountInr}</span>
                  </div>
                )}
                <div className="mt-2 flex items-center justify-between rounded-2xl bg-[#FFF2E7] px-4 py-3">
                  <span className="text-[15px] font-bold text-[#241309]">
                    Payable Total
                  </span>
                  <span className="text-xl font-extrabold text-[#C84E10] tabular-nums">
                    {quote.knownSubtotal > 0
                      ? `₹${quote.payableTotalInr ?? quote.knownSubtotal}${quote.hasUnlistedRates ? " +" : ""}`
                      : "In-store rates"}
                  </span>
                </div>
              </>
            ) : (
              <p className="text-xs text-[#6E5C50]">
                Couldn&apos;t load the order total right now. Please try again in a moment.
              </p>
            )}
          </div>

          {/* Collapsible Coupon Accordion */}
          <div className="overflow-hidden rounded-2xl border border-[#F0DEC9] bg-[#FFF8F2]">
            <button
              type="button"
              onClick={() => setCouponOpen((prev) => !prev)}
              aria-expanded={couponOpen}
              className="flex min-h-[46px] w-full items-center justify-between gap-2 px-4 text-left text-sm font-bold text-[#C84E10]"
            >
              <span className="inline-flex items-center gap-2">
                <Tag className="h-4 w-4" aria-hidden="true" />
                <span>
                  {quote?.appliedOffer
                    ? `Coupon applied: ${appliedCouponCode}`
                    : "Have a coupon code?"}
                </span>
              </span>
              <ChevronDown
                className={`h-4 w-4 transition-transform ${couponOpen ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </button>

            {couponOpen && (
              <div className="space-y-2.5 border-t border-[#F0DEC9] bg-white px-4 py-3.5">
                <div className="flex gap-2">
                  <input
                    id="checkout-coupon"
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Enter coupon code"
                    aria-label="Coupon code"
                    className="min-w-0 flex-1 rounded-xl border border-[#DFD2C5] bg-white px-3 py-2 font-mono text-xs uppercase text-[#241309] outline-none focus:border-[#E0530D]"
                  />
                  {appliedCouponCode ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedCouponCode("");
                        setCouponInput("");
                      }}
                      className="shrink-0 rounded-xl border border-[#DFD2C5] bg-white px-3.5 py-2 text-xs font-bold text-[#241309] hover:border-[#C82333] hover:text-[#C82333]"
                    >
                      Remove
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAppliedCouponCode(couponInput.trim().toUpperCase())}
                      disabled={!couponInput.trim()}
                      className="shrink-0 rounded-xl bg-[#E0530D] px-4 py-2 text-xs font-bold text-white hover:bg-[#C84E10] disabled:opacity-50"
                    >
                      Apply
                    </button>
                  )}
                </div>
                {quote?.offerError && (
                  <p role="alert" className="text-xs font-medium text-[#991B1B]">
                    {quote.offerError.error}
                  </p>
                )}
                {quote?.appliedOffer && (
                  <p className="text-xs font-semibold text-[#15803D]">
                    {quote.appliedOffer.title} ({quote.appliedOffer.badgeLabel})
                  </p>
                )}

                <AvailableCouponsPicker
                  items={entries.map((e) => ({
                    productId: e.item.id,
                    quantity: e.quantity,
                    ...(e.packMultiplier !== undefined ? { packMultiplier: e.packMultiplier } : {}),
                  }))}
                  branchId={
                    fulfillment === "dine_in" && dineInEligibility.ok
                      ? dineInEligibility.branchId
                      : null
                  }
                  location={
                    fulfillment !== "dine_in"
                      ? {
                          pin: locationPin || undefined,
                          lat: deliveryCoords?.lat ?? activeLocation?.lat ?? undefined,
                          lng: deliveryCoords?.lng ?? activeLocation?.lng ?? undefined,
                          source:
                            activeLocation?.source ||
                            (deliveryCoords ? "geolocation" : "user-address"),
                        }
                      : null
                  }
                  customerPhone={customerPhone}
                  appliedCode={quote?.appliedOffer ? appliedCouponCode : null}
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
            )}
          </div>

          {/* Required Terms & Policies Checkbox */}
          <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#574940]">
            <input
              type="checkbox"
              checked={policyAccepted}
              onChange={(e) => {
                setPolicyAccepted(e.target.checked);
                if (e.target.checked) setErrorMsg("");
              }}
              className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#E0530D]"
            />
            <span>
              I agree to the{" "}
              <Link
                href="/terms-and-conditions"
                className="font-bold text-[#C84E10] underline underline-offset-2"
              >
                Terms &amp; Conditions
              </Link>
              ,{" "}
              <Link
                href="/refund-and-cancellation-policy"
                className="font-bold text-[#C84E10] underline underline-offset-2"
              >
                Refund &amp; Cancellation Policy
              </Link>
              {fulfillment === "delivery" && (
                <>
                  , and{" "}
                  <Link
                    href="/delivery-policy"
                    className="font-bold text-[#C84E10] underline underline-offset-2"
                  >
                    Delivery Policy
                  </Link>
                </>
              )}
              .
            </span>
          </label>

          {/* Primary CTA */}
          {step === 1 ? (
            <button
              type="button"
              onClick={handleContinueToReview}
              disabled={
                hasUnavailableItems ||
                (fulfillment === "dine_in" &&
                  (tableLookupLoading || !dineInEligibility.ok))
              }
              className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#E0530D] px-6 text-[15px] font-bold text-white shadow-[0_8px_20px_rgba(224,83,13,0.26)] transition hover:bg-[#C84E10] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E0530D] disabled:cursor-not-allowed disabled:opacity-55"
            >
              <span>Continue to Review &amp; Pay</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={
                submitting ||
                deliveryCodDisabled ||
                hasUnavailableItems ||
                (fulfillment === "dine_in" &&
                  (tableLookupLoading || !dineInEligibility.ok))
              }
              className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#E0530D] px-6 text-[15px] font-bold text-white shadow-[0_8px_20px_rgba(224,83,13,0.26)] transition hover:bg-[#C84E10] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E0530D] disabled:cursor-not-allowed disabled:opacity-55"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Placing Order…</span>
                </>
              ) : (
                <>
                  <span>Place Order</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </button>
          )}
        </aside>
      </div>
    </form>
  );
}
