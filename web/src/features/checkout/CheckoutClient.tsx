"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MapPin, MessageCircle } from "lucide-react";
import { useCart } from "@/components/CartContext";
import { useCustomerAuth } from "@/components/CustomerAuthContext";
import { useLocation } from "@/components/LocationContext";
import { EmptyState } from "@/components/feedback/EmptyState";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/TextInput";
import { AddressMapPicker } from "./AddressMapPicker";
import { getPublicApiBase } from "@/lib/env";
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
  initialTable = "",
}: {
  branches: Branch[];
  initialTable?: string;
}) {
  const router = useRouter();
  const { customer, authedFetch } = useCustomerAuth();
  const {
    entries,
    selectedBranchId,
    fulfillmentMode: fulfillment,
    setFulfillmentMode: setFulfillment,
    clearCart,
    buildWhatsAppUrl,
  } = useCart();
  const { activeLocation, openPicker } = useLocation();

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
  const [instructions, setInstructions] = useState(
    initialTable ? `Dine-in Table ${initialTable}` : ""
  );
  const [quote, setQuote] = useState<OrderQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const idempotencyRef = useRef<{ signature: string; key: string } | null>(null);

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

  useEffect(() => {
    if (entries.length === 0) {
      setQuote(null);
      return;
    }

    let cancelled = false;

    const loadQuote = async () => {
      setQuoteLoading(true);
      try {
        const res = await fetch(`${apiBase}/orders/quote`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fulfillment,
            location: {
              pin: activeLocation?.pin || undefined,
              lat: deliveryCoords?.lat ?? activeLocation?.lat ?? undefined,
              lng: deliveryCoords?.lng ?? activeLocation?.lng ?? undefined,
              source: activeLocation?.source || (deliveryCoords ? "geolocation" : "user-address"),
            },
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
  }, [apiBase, entries, fulfillment, activeLocation, deliveryCoords]);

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

    const resolvedAddress =
      deliveryCoords && fulfillment === "delivery"
        ? `${deliveryAddress} (Pin: ${deliveryCoords.lat.toFixed(5)}, ${deliveryCoords.lng.toFixed(5)})`
        : deliveryAddress;

    const requestBody = {
      fulfillment,
      location: {
        pin: activeLocation?.pin || undefined,
        lat: deliveryCoords?.lat ?? activeLocation?.lat ?? undefined,
        lng: deliveryCoords?.lng ?? activeLocation?.lng ?? undefined,
        source: activeLocation?.source || (deliveryCoords ? "geolocation" : "user-address"),
      },
      customerName,
      customerPhone,
      deliveryAddress: resolvedAddress,
      instructions,
      items: entries.map((entry) => ({
        productId: entry.item.id,
        quantity: entry.quantity,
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
      clearCart();
      router.push(`/orders/${payload.order.id}`);
    } catch {
      setErrorMsg("We couldn't connect. Check your connection and retry.");
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handlePlaceOrder} className="grid gap-8 lg:grid-cols-12">
      <div className="mfc-card-shadow space-y-6 rounded-[16px] border border-border-warm bg-surface p-6 sm:p-8 lg:col-span-7">
        {/* Fulfillment */}
        {!customer && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-border-warm bg-parchment/70 px-4 py-3 text-xs text-charcoal">
            <span>Sign in to save this order to your account and receive email &amp; push updates.</span>
            <Link href="/login" className="font-semibold text-maroon underline">
              Sign In
            </Link>
          </div>
        )}
        {initialTable && (
          <div className="rounded-[12px] border border-gold/50 bg-parchment px-4 py-2.5 text-xs font-semibold text-maroon">
            Dine-in table detected: Table {initialTable}
          </div>
        )}
        <div>
          <span className="block font-sans text-sm font-medium text-charcoal">
            Order Type
          </span>
          <div className="mt-2 grid grid-cols-2 gap-3">
            {(["pickup", "delivery"] as const).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setFulfillment(type)}
                className={`min-h-[44px] rounded-[10px] border px-4 py-2.5 text-sm font-semibold capitalize transition-colors ${
                  fulfillment === type
                    ? "border-maroon bg-maroon text-cream"
                    : "border-border-warm bg-cream text-charcoal hover:border-maroon"
                }`}
              >
                {type === "pickup" ? "Pickup at Branch" : "Local Delivery"}
              </button>
            ))}
          </div>
        </div>

        {/* Customer Location (Server Routes Branch Internally) */}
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
                    className="rounded-[8px] px-2.5 py-1.5 text-xs font-semibold text-grey hover:text-maroon"
                  >
                    Adjust pin
                  </button>
                )}
              <button
                type="button"
                onClick={openPicker}
                className="rounded-[8px] border border-border-warm bg-white px-3 py-1.5 text-xs font-bold text-maroon hover:border-maroon"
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
                  className="h-4 w-4 rounded accent-maroon"
                />
                <span>Yes, deliver to this saved address</span>
              </label>
            )}
        </div>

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
                    className="rounded-full border border-border-warm bg-parchment/60 px-3 py-1.5 text-xs font-semibold text-charcoal transition hover:border-maroon hover:text-maroon"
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
                  key={line.productId}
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

            <div className="border-t border-border-warm pt-4">
              <div className="flex items-baseline justify-between text-base font-semibold text-charcoal">
                <span>Server Quote</span>
                <span className="tabular-nums">
                  {quote.knownSubtotal > 0
                    ? `₹${quote.knownSubtotal}${quote.hasUnlistedRates ? " + in-store items" : ""}`
                    : "In-store rates"}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-grey">
                Totals and availability are verified by the MFC API before order confirmation.
              </p>
            </div>
          </>
        ) : (
          <p className="text-sm text-grey">
            Server quote unavailable right now. You can still send your order via WhatsApp below.
          </p>
        )}

        <Button
          type="submit"
          variant="Primary"
          size="Medium"
          disabled={submitting}
          className="w-full"
        >
          {submitting ? "Preparing your order…" : "Place Order"}
        </Button>

        <a
          href={buildWhatsAppUrl(branches, instructions)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[12px] border border-border-warm bg-cream px-4 py-2.5 text-sm font-semibold text-maroon hover:border-maroon"
        >
          <MessageCircle className="h-4 w-4" />
          Order via WhatsApp Instead
        </a>
      </aside>
    </form>
  );
}
