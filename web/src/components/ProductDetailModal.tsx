"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  ChefHat,
  Info,
  Minus,
  Plus,
  ShoppingCart,
  Star,
  Store,
  Tag,
  X,
} from "lucide-react";
import type { MenuCategory, MenuItem } from "@/lib/types";
import { formatMenuItemRate } from "@/lib/format";
import { getMenuItemImage } from "@/lib/images";
import { useCart } from "./CartContext";

const MAX_CART_ITEM_QTY = 50;

type ModalTab = "about" | "ordering";

function getVariantPrice(
  item: MenuItem,
  variant: {
    multiplier: number;
    overrideRate?: number | null;
    effectiveRate?: number | null;
  }
): number | null {
  if (variant.effectiveRate !== undefined && variant.effectiveRate !== null) {
    return variant.effectiveRate;
  }
  if (variant.overrideRate !== undefined && variant.overrideRate !== null) {
    return variant.overrideRate;
  }
  return item.rate !== null ? Math.round(item.rate * variant.multiplier) : null;
}

export function ProductDetailModal({
  item,
  category,
  onClose,
}: {
  item: MenuItem | null;
  category?: MenuCategory;
  onClose: () => void;
}) {
  const { entries, addItem } = useCart();
  const variants = item && Array.isArray(item.variants) ? item.variants : [];
  const supportsWeight = variants.length > 0;
  const defaultWeightIdx = (() => {
    const firstAvailableIdx = variants.findIndex(
      (v) => v.multiplier === 1 && v.available !== false
    );
    if (firstAvailableIdx >= 0) return firstAvailableIdx;
    const fallbackAvailableIdx = variants.findIndex((v) => v.available !== false);
    if (fallbackAvailableIdx >= 0) return fallbackAvailableIdx;
    return Math.max(
      0,
      variants.findIndex((v) => v.multiplier === 1)
    );
  })();
  const itemKey = item?.id ?? "";
  const [quantityState, setQuantityState] = useState<{ key: string; value: number }>({
    key: itemKey,
    value: 1,
  });
  const [weightState, setWeightState] = useState<{ key: string; value: number }>({
    key: itemKey,
    value: defaultWeightIdx,
  });
  const [tabState, setTabState] = useState<{ key: string; value: ModalTab }>({
    key: itemKey,
    value: "about",
  });
  const [justAddedKey, setJustAddedKey] = useState<string | null>(null);
  const quantity = quantityState.key === itemKey ? quantityState.value : 1;
  const weightIdx = weightState.key === itemKey ? weightState.value : defaultWeightIdx;
  const tab = tabState.key === itemKey ? tabState.value : "about";
  const justAdded = justAddedKey !== null && justAddedKey === itemKey;
  const setQuantity = (updater: number | ((prev: number) => number)) => {
    setQuantityState((prev) => {
      const current = prev.key === itemKey ? prev.value : 1;
      const next = typeof updater === "function" ? updater(current) : updater;
      return { key: itemKey, value: next };
    });
  };
  const setWeightIdx = (next: number) => setWeightState({ key: itemKey, value: next });
  const setTab = (next: ModalTab) => setTabState({ key: itemKey, value: next });
  const setJustAdded = (next: boolean) => setJustAddedKey(next ? itemKey : null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const addedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current !== null) {
        window.clearTimeout(addedTimerRef.current);
      }
    };
  }, []);

  const activeWeight = supportsWeight ? variants[weightIdx] ?? variants[0] : null;
  const activePackMultiplier = activeWeight?.multiplier ?? 1;
  const activeVariantId = activeWeight?.id ?? null;
  const isVariantAvailable = activeWeight ? activeWeight.available !== false : true;
  const canOrder = Boolean(item?.available && isVariantAvailable);
  const showOffer =
    !supportsWeight &&
    Boolean(item?.activeOffer && item.activeOffer.discountInr > 0);
  const inCartQty = item
    ? entries.reduce(
        (sum, e) =>
          e.item.id === item.id && (e.packMultiplier ?? 1) === activePackMultiplier
            ? sum + e.quantity
            : sum,
        0
      )
    : 0;
  const remainingCap = Math.max(0, MAX_CART_ITEM_QTY - inCartQty);
  const effectiveQty = remainingCap > 0 ? Math.min(quantity, remainingCap) : 0;
  const unitPrice = item
    ? activeWeight
      ? getVariantPrice(item, activeWeight)
      : showOffer && item.activeOffer
        ? item.activeOffer.sellingPrice
        : item.rate
    : null;
  const displayUnit = activeWeight ? activeWeight.label : item?.unit ?? "";

  useEffect(() => {
    if (!item) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const focusTimer = window.requestAnimationFrame(() => {
      const root = dialogRef.current;
      if (!root) return;
      const firstFocusable = root.querySelector<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      (firstFocusable ?? root).focus();
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key !== "Tab") return;
      const root = dialogRef.current;
      if (!root) return;
      const focusable = Array.from(
        root.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null);
      if (focusable.length === 0) {
        e.preventDefault();
        root.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (e.shiftKey) {
        if (active === first || !root.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last || !root.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(focusTimer);
      window.removeEventListener("keydown", onKeyDown);
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected) {
        prev.focus();
      }
    };
  }, [item, onClose]);

  const handleAddToCart = () => {
    if (!item || !canOrder || remainingCap <= 0 || effectiveQty <= 0) return;
    let added = false;
    if (supportsWeight && activeWeight && activeWeight.multiplier !== 1) {
      added = addItem(
        {
          ...item,
          unit: activeWeight.label,
          rate: unitPrice,
          note: item.note
            ? `${item.note} · Selected: ${activeWeight.label}`
            : `Selected pack: ${activeWeight.label}`,
        },
        effectiveQty,
        activeWeight.multiplier,
        activeVariantId
      );
    } else {
      added = addItem(
        item,
        effectiveQty,
        supportsWeight ? 1 : undefined,
        supportsWeight ? activeVariantId : null
      );
    }
    if (!added) {
      // Waiting for explicit multi-location confirmation — close modal cleanly without misleading "Added" flash
      onClose();
      return;
    }
    setJustAdded(true);
    if (addedTimerRef.current !== null) {
      window.clearTimeout(addedTimerRef.current);
    }
    addedTimerRef.current = window.setTimeout(() => {
      addedTimerRef.current = null;
      setJustAdded(false);
      onClose();
    }, 650);
  };

  return (
    <AnimatePresence>
      {item && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-modal-title"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#2A1810]/60 backdrop-blur-[2px]"
          />

          {/* Modal Surface */}
          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.22 }}
            className="relative z-10 max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-[24px] border border-[#EFE3D7] bg-[#FFFBF7] shadow-[0_28px_80px_rgba(42,24,16,0.32)] focus:outline-none"
          >
            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close product details"
              className="absolute right-4 top-4 z-20 flex h-9 w-9 items-center justify-center rounded-full border border-[#EFE3D7] bg-white/95 text-[#2A1810] shadow-xs transition hover:border-[#C84E10] hover:text-[#C84E10]"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Top Split: Image Showcase + Details & Actions */}
            <div className="grid gap-6 p-5 sm:p-7 md:grid-cols-12">
              {/* Left: Product Photography */}
              <div className="md:col-span-6">
                <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-[#EFE3D7] bg-[#FDF7F0]">
                  <img
                    src={getMenuItemImage(item)}
                    alt={item.name}
                    className="h-full w-full object-cover"
                  />

                  {((showOffer && item.activeOffer) || item.featured) && (
                    <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
                      {showOffer && item.activeOffer && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#C2410C] px-3 py-1 text-xs font-bold text-white shadow-xs">
                          <Tag className="h-3 w-3" aria-hidden="true" />
                          {item.activeOffer.offerLabel}
                        </span>
                      )}
                      {item.featured && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FBE7C6] px-3 py-1 text-xs font-bold text-[#8A4A0B] shadow-xs">
                          <Star className="h-3.5 w-3.5 fill-[#D95B16] text-[#D95B16]" aria-hidden="true" />
                          Featured
                        </span>
                      )}
                    </div>
                  )}

                  {!canOrder && (
                    <span className="absolute bottom-3 left-3 rounded-full bg-[#2A1810]/85 px-3 py-1 text-xs font-bold uppercase tracking-wide text-white">
                      {!item.available ? "Currently Unavailable" : "Option Sold Out"}
                    </span>
                  )}
                </div>
              </div>

              {/* Right: Product Info & Cart Controls */}
              <div className="flex flex-col justify-between md:col-span-6 md:pr-8">
                <div>
                  {/* Dietary + Category */}
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#6B5A50]">
                    <span
                      aria-label={
                        item.dietary === "veg"
                          ? "Vegetarian"
                          : "Non-vegetarian"
                      }
                      className={`inline-flex h-4 w-4 items-center justify-center rounded-[3px] border bg-white ${
                        item.dietary === "veg"
                          ? "border-leaf"
                          : "border-error"
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          item.dietary === "veg" ? "bg-leaf" : "bg-error"
                        }`}
                      />
                    </span>
                    <span>{category?.label || item.category}</span>
                  </div>

                  {/* Title */}
                  <h2
                    id="product-modal-title"
                    className="mt-2 font-serif text-3xl font-bold leading-tight text-[#2A1810]"
                  >
                    {item.name}
                  </h2>

                  {/* Product description */}
                  <p className="mt-2.5 text-sm leading-relaxed text-[#4B3A32]">
                    {item.description ||
                      item.note ||
                      category?.subtitle ||
                      "Prepared fresh using authentic MFC recipes."}
                  </p>

                  {/* Price & Unit */}
                  <div className="mt-5 flex flex-wrap items-baseline gap-2">
                    {unitPrice !== null ? (
                      <>
                        <span className="text-3xl font-extrabold text-[#2A1810] tabular-nums">
                          ₹{unitPrice * (effectiveQty > 0 ? effectiveQty : 1)}
                        </span>
                        {showOffer && item.activeOffer && (
                          <span className="text-base font-semibold text-[#8A786D] line-through tabular-nums">
                            ₹
                            {item.activeOffer.originalPrice *
                              (effectiveQty > 0 ? effectiveQty : 1)}
                          </span>
                        )}
                        <span className="text-sm font-medium text-[#7A685E]">
                          {effectiveQty > 1
                            ? `(₹${unitPrice} / ${displayUnit})`
                            : `/ ${displayUnit}`}
                        </span>
                        {showOffer && item.activeOffer && (
                          <span className="inline-flex items-center rounded-full bg-[#FFF0E0] px-2 py-0.5 text-[11px] font-bold text-[#C2410C]">
                            Save ₹
                            {item.activeOffer.discountInr *
                              (effectiveQty > 0 ? effectiveQty : 1)}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="inline-flex items-center rounded-xl bg-[#FDEEE2] px-3 py-1.5 text-sm font-bold text-[#C84E10]">
                        {formatMenuItemRate(item)}
                      </span>
                    )}
                    {inCartQty > 0 && (
                      <span className="ml-auto inline-flex items-center rounded-full border border-[#D96A2C]/40 bg-[#FFF5EC] px-2.5 py-1 text-xs font-bold text-[#C84E10] tabular-nums">
                        {inCartQty} in bag
                      </span>
                    )}
                  </div>

                  {/* Portion / Variant Selection */}
                  {supportsWeight ? (
                    <div className="mt-4">
                      <span className="block text-xs font-bold uppercase tracking-wider text-[#7A685E]">
                        Select Weight
                      </span>
                      <div
                        role="radiogroup"
                        aria-label="Select weight"
                        className="mt-2 grid grid-cols-3 gap-2.5"
                      >
                        {variants.map((opt, idx) => {
                          const selected = idx === weightIdx;
                          const optPrice = getVariantPrice(item, opt);
                          const optAvailable = opt.available !== false;
                          return (
                            <button
                              key={opt.label}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              disabled={!optAvailable}
                              onClick={() => setWeightIdx(idx)}
                              className={`relative flex flex-col items-center justify-center rounded-xl border px-3 py-2.5 text-center transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                selected
                                  ? "border-[#C84E10] bg-[#FDEEE2] text-[#2A1810] shadow-[0_4px_12px_rgba(200,78,16,0.12)]"
                                  : "border-[#E5D5C5] bg-white text-[#4B3A32] hover:border-[#C84E10]/50"
                              }`}
                            >
                              {selected && (
                                <span
                                  aria-hidden="true"
                                  className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#C84E10] text-white"
                                >
                                  <Check className="h-2.5 w-2.5 stroke-[3]" />
                                </span>
                              )}
                              <span
                                className={`text-xs font-bold sm:text-sm ${
                                  optAvailable ? "" : "line-through"
                                }`}
                              >
                                {opt.label}
                              </span>
                              <span
                                className={`mt-0.5 text-[11px] font-semibold tabular-nums ${
                                  !optAvailable
                                    ? "text-[#7A685E]"
                                    : selected
                                      ? "text-[#C84E10]"
                                      : "text-[#7A685E]"
                                }`}
                              >
                                {!optAvailable
                                  ? "Sold out"
                                  : optPrice !== null
                                    ? `₹${optPrice}`
                                    : "In-store"}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4">
                      <span className="block text-xs font-bold uppercase tracking-wider text-[#7A685E]">
                        Portion / Unit
                      </span>
                      <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-xl border border-[#C84E10] bg-[#FDEEE2] px-4 py-2 text-sm font-bold text-[#C84E10]">
                        <span>{item.unit}</span>
                        {item.rate !== null && (
                          <span className="text-xs font-semibold text-[#6B5A50]">
                            · ₹{item.rate}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Quantity Stepper + Add to Cart */}
                <div className="mt-6 flex items-center gap-3">
                  <div className="inline-flex h-12 items-center rounded-xl border border-[#E5D5C5] bg-white">
                    <button
                      type="button"
                      disabled={!canOrder || remainingCap <= 0 || effectiveQty <= 1}
                      onClick={() =>
                        setQuantity((q) => Math.max(1, Math.min(q, remainingCap) - 1))
                      }
                      aria-label="Decrease quantity"
                      className="px-3.5 text-[#2A1810] hover:text-[#C84E10] disabled:opacity-40"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="min-w-7 text-center text-base font-bold tabular-nums">
                      {effectiveQty}
                    </span>
                    <button
                      type="button"
                      disabled={!canOrder || remainingCap <= 0 || effectiveQty >= remainingCap}
                      onClick={() =>
                        setQuantity((q) => Math.min(remainingCap, Math.max(1, q) + 1))
                      }
                      aria-label="Increase quantity"
                      className="px-3.5 text-[#2A1810] hover:text-[#C84E10] disabled:opacity-40"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={!canOrder || remainingCap <= 0}
                    onClick={handleAddToCart}
                    className={`inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-45 ${
                      justAdded
                        ? "bg-leaf"
                        : "bg-[#C84E10] hover:bg-[#A93F0A]"
                    }`}
                  >
                    {justAdded ? (
                      <>
                        <Check className="h-4 w-4" />
                        Added to Cart
                      </>
                    ) : !canOrder ? (
                      "Unavailable"
                    ) : remainingCap <= 0 ? (
                      `Max ${MAX_CART_ITEM_QTY} in Bag`
                    ) : (
                      <>
                        <ShoppingCart className="h-4 w-4" />
                        {inCartQty > 0 ? `Add ${effectiveQty} More` : "Add to Cart"}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Bottom Tabs Section */}
            <div className="border-t border-[#EFE3D7] bg-white px-5 pb-6 pt-4 sm:px-7">
              <div
                role="tablist"
                aria-label="Product information tabs"
                className="flex gap-6 border-b border-[#EFE3D7]"
              >
                {(
                  [
                    { id: "about", label: "About" },
                    { id: "ordering", label: "Ordering Info" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={tab === t.id}
                    onClick={() => setTab(t.id)}
                    className={`relative pb-3 text-sm font-bold transition ${
                      tab === t.id
                        ? "text-[#C84E10] after:absolute after:inset-x-0 after:bottom-0 after:h-[2.5px] after:rounded-full after:bg-[#C84E10]"
                        : "text-[#6B5A50] hover:text-[#2A1810]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {tab === "about" ? (
                <div className="mt-4 grid gap-5 md:grid-cols-12 md:items-center">
                  <div className="md:col-span-6">
                    <h3 className="text-base font-bold text-[#2A1810]">
                      About this Item
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#4B3A32]">
                      {item.description ||
                        item.note ||
                        category?.subtitle ||
                        "Freshly prepared at MFC kitchens."}
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-center md:col-span-6 md:border-l md:border-[#EFE3D7] md:pl-5">
                    <div className="flex flex-col items-center gap-1.5">
                      <ChefHat
                        className="h-6 w-6 text-[#C84E10]"
                        aria-hidden="true"
                      />
                      <span className="text-[11px] font-bold text-[#2A1810]">
                        Dietary
                      </span>
                      <span className="text-xs capitalize text-[#6B5A50]">
                        {item.dietary}
                      </span>
                    </div>

                    <div className="flex flex-col items-center gap-1.5 border-x border-[#EFE3D7] px-2">
                      <Store
                        className="h-6 w-6 text-[#C84E10]"
                        aria-hidden="true"
                      />
                      <span className="text-[11px] font-bold text-[#2A1810]">
                        Availability
                      </span>
                      <span className="text-xs text-[#6B5A50]">
                        {item.available ? "Available" : "Sold Out"}
                      </span>
                    </div>

                    <div className="flex flex-col items-center gap-1.5">
                      <Info
                        className="h-6 w-6 text-[#C84E10]"
                        aria-hidden="true"
                      />
                      <span className="text-[11px] font-bold text-[#2A1810]">
                        Pricing
                      </span>
                      <span className="text-xs text-[#6B5A50]">
                        {item.rate !== null ? "Fixed rate" : "In-store"}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-4 space-y-2 text-sm text-[#4B3A32]">
                  <p>
                    • Prices and availability are revalidated directly with our
                    kitchens before checkout is finalized.
                  </p>
                  <p>
                    • If this item requires a different fulfilment location than
                    items already in your cart, you will be asked to confirm
                    before it is added.
                  </p>
                  <p>
                    • Special cooking preferences or spice notes can be
                    added on the cart page before checkout.
                  </p>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
