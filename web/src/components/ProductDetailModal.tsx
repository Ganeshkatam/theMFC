"use client";

import React, { useEffect, useState } from "react";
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
  X,
} from "lucide-react";
import type { MenuCategory, MenuItem } from "@/lib/types";
import { formatMenuItemRate } from "@/lib/format";
import { getMenuItemImage } from "@/lib/images";
import { useCart } from "./CartContext";

type ModalTab = "about" | "ordering";

const BAKERY_PACK_CATEGORIES = new Set(["sweets", "namkeen", "bakery", "cakes", "pastries"]);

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
  const { addItem } = useCart();
  const [quantity, setQuantity] = useState(1);
  const [weightIdx, setWeightIdx] = useState<number>(0);
  const [tab, setTab] = useState<ModalTab>("about");
  const [justAdded, setJustAdded] = useState(false);

  const variants = item && Array.isArray(item.variants) ? item.variants : [];
  const supportsWeight = variants.length > 0;

  useEffect(() => {
    setQuantity(1);
    const list = item && Array.isArray(item.variants) ? item.variants : [];
    const defaultIdx = Math.max(
      0,
      list.findIndex((v) => v.multiplier === 1)
    );
    setWeightIdx(defaultIdx);
    setTab("about");
    setJustAdded(false);
  }, [item?.id, item?.variants]);

  const activeWeight = supportsWeight ? variants[weightIdx] ?? variants[0] : null;
  const unitPrice = item
    ? activeWeight
      ? getVariantPrice(item, activeWeight)
      : item.rate
    : null;
  const displayUnit = activeWeight ? activeWeight.label : item?.unit ?? "";

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [item, onClose]);

  const handleAddToCart = () => {
    if (!item || !item.available) return;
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
        quantity,
        activeWeight.multiplier
      );
    } else {
      added = addItem(item, quantity, supportsWeight ? 1 : undefined);
    }
    if (!added) {
      // Waiting for explicit multi-location confirmation — close modal cleanly without misleading "Added" flash
      onClose();
      return;
    }
    setJustAdded(true);
    window.setTimeout(() => {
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
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.22 }}
            className="relative z-10 max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-[24px] border border-[#EFE3D7] bg-[#FFFBF7] shadow-[0_28px_80px_rgba(42,24,16,0.32)]"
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

                  {item.featured && (
                    <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#FBE7C6] px-3 py-1 text-xs font-bold text-[#8A4A0B] shadow-xs">
                      <Star className="h-3.5 w-3.5 fill-[#D95B16] text-[#D95B16]" />
                      Featured
                    </span>
                  )}

                  {!item.available && (
                    <span className="absolute bottom-3 left-3 rounded-full bg-[#2A1810]/85 px-3 py-1 text-xs font-bold uppercase tracking-wide text-white">
                      Currently Unavailable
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
                          : "border-maroon"
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          item.dietary === "veg" ? "bg-leaf" : "bg-maroon"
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
                          ₹{unitPrice * quantity}
                        </span>
                        <span className="text-sm font-medium text-[#7A685E]">
                          {quantity > 1
                            ? `(₹${unitPrice} / ${displayUnit})`
                            : `/ ${displayUnit}`}
                        </span>
                      </>
                    ) : (
                      <span className="inline-flex items-center rounded-xl bg-[#FDEEE2] px-3 py-1.5 text-sm font-bold text-[#C84E10]">
                        {formatMenuItemRate(item)}
                      </span>
                    )}
                  </div>

                  {/* Weight / Quantity Selection for Sweets & Bakery */}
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
                          return (
                            <button
                              key={opt.label}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              onClick={() => setWeightIdx(idx)}
                              className={`relative flex flex-col items-center justify-center rounded-xl border px-3 py-2.5 text-center transition ${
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
                              <span className="text-xs font-bold sm:text-sm">
                                {opt.label}
                              </span>
                              <span
                                className={`mt-0.5 text-[11px] font-semibold tabular-nums ${
                                  selected ? "text-[#C84E10]" : "text-[#7A685E]"
                                }`}
                              >
                                {optPrice !== null ? `₹${optPrice}` : "In-store"}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : BAKERY_PACK_CATEGORIES.has(item.category) ? (
                    <div className="mt-4">
                      <span className="block text-xs font-bold uppercase tracking-wider text-[#7A685E]">
                        Quick Quantity
                      </span>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {[1, 2, 4, 6].map((preset) => {
                          const selected = quantity === preset;
                          return (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setQuantity(preset)}
                              className={`rounded-xl border px-4 py-2 text-xs font-bold transition ${
                                selected
                                  ? "border-[#C84E10] bg-[#FDEEE2] text-[#C84E10]"
                                  : "border-[#E5D5C5] bg-white text-[#4B3A32] hover:border-[#C84E10]/50"
                              }`}
                            >
                              {preset} × {item.unit}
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
                      disabled={!item.available || quantity <= 1}
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      aria-label="Decrease quantity"
                      className="px-3.5 text-[#2A1810] hover:text-[#C84E10] disabled:opacity-40"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="min-w-7 text-center text-base font-bold tabular-nums">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      disabled={!item.available || quantity >= 20}
                      onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                      aria-label="Increase quantity"
                      className="px-3.5 text-[#2A1810] hover:text-[#C84E10] disabled:opacity-40"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={!item.available}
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
                    ) : !item.available ? (
                      "Unavailable"
                    ) : (
                      <>
                        <ShoppingCart className="h-4 w-4" />
                        Add to Cart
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
                        "Freshly prepared at Sri Manikanta Sweets & Bakery / MFC kitchens."}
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
                    • Special packing, spice preferences, or gift notes can be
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
