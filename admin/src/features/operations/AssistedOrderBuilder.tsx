"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  MapPin,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import { CustomSelect } from "@/components/ui/CustomSelect";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
} from "@/components/ui/SurfaceCard";
import { apiFetch, formatInr, type FulfillmentType, type OrderRecord } from "@/lib/api";
import { resolveAdminAccess } from "@/lib/authz";

interface CatalogueVariant {
  id: number;
  label: string;
  multiplier: number;
  rate?: number | null;
  available?: boolean;
  stockQty?: number | null;
  effectiveRate: number | null;
  effectiveAvailable: boolean;
  effectiveStockQty?: number | null;
}

interface CatalogueItem {
  id: string;
  name: string;
  category: string;
  unit?: string;
  rate?: number | null;
  available?: boolean;
  stockQty?: number | null;
  effectiveRate: number | null;
  effectiveAvailable: boolean;
  effectiveStockQty?: number | null;
  variants?: CatalogueVariant[];
}

function normalizeCatalogueItem(raw: CatalogueItem): CatalogueItem {
  const rawRate = raw.effectiveRate ?? raw.rate ?? null;
  const effectiveRate =
    typeof rawRate === "number" && Number.isFinite(rawRate) ? rawRate : null;
  return {
    ...raw,
    effectiveRate,
    effectiveAvailable: Boolean(raw.effectiveAvailable ?? raw.available ?? false),
    effectiveStockQty: raw.effectiveStockQty ?? raw.stockQty ?? null,
    variants: Array.isArray(raw.variants)
      ? raw.variants.map((v) => {
          const vRate = v.effectiveRate ?? v.rate ?? null;
          return {
            ...v,
            effectiveRate:
              typeof vRate === "number" && Number.isFinite(vRate) ? vRate : null,
            effectiveAvailable: Boolean(v.effectiveAvailable ?? v.available ?? false),
            effectiveStockQty: v.effectiveStockQty ?? v.stockQty ?? null,
          };
        })
      : raw.variants,
  };
}

interface OpenSession {
  id: string;
  tableId: string;
  tableCode?: string;
  tableLabel?: string;
  status: string;
  guestCount?: number;
}

interface DraftLine {
  key: string;
  productId: string;
  name: string;
  packMultiplier: number;
  variantLabel: string;
  unitRate: number | null;
  quantity: number;
  stockQty: number | null;
}

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `pos-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function AssistedOrderBuilder() {
  const { user, branches, selectedBranchId, setSelectedBranchId, setStatusMsg } =
    useAdmin();
  const access = useMemo(() => resolveAdminAccess(user), [user]);
  const permittedBranches = useMemo(
    () =>
      access.allowedBranchIds === null
        ? branches
        : branches.filter((b) => access.allowedBranchIds!.includes(b.id)),
    [branches, access.allowedBranchIds]
  );

  const activeBranchId = useMemo(() => {
    if (selectedBranchId && permittedBranches.some((b) => b.id === selectedBranchId)) {
      return selectedBranchId;
    }
    return access.defaultBranchId || permittedBranches[0]?.id || "";
  }, [selectedBranchId, permittedBranches, access.defaultBranchId]);

  const [items, setItems] = useState<CatalogueItem[]>([]);
  const [sessions, setSessions] = useState<OpenSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const [cart, setCart] = useState<DraftLine[]>([]);
  const [fulfillment, setFulfillment] = useState<FulfillmentType>("pickup");
  const [paymentMethod, setPaymentMethod] = useState<"pay_at_counter" | "cod">("pay_at_counter");
  const [dineInSessionId, setDineInSessionId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [instructions, setInstructions] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [createdOrder, setCreatedOrder] = useState<OrderRecord | null>(null);
  const idempotencyKeyRef = useRef<string>(generateIdempotencyKey());

  const loadData = useCallback(async () => {
    if (!activeBranchId) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const [catRes, sesRes] = await Promise.all([
        apiFetch<{ items: CatalogueItem[] }>(
          `/admin/v1/branches/${encodeURIComponent(activeBranchId)}/catalogue`
        ),
        apiFetch<{ sessions: OpenSession[] }>(
          `/admin/v1/branches/${encodeURIComponent(activeBranchId)}/sessions`
        ).catch(() => ({ sessions: [] })),
      ]);
      setItems((catRes.items || []).map(normalizeCatalogueItem));
      setSessions((sesRes.sessions || []).filter((s) => s.status === "open"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load branch menu.");
    } finally {
      setLoading(false);
    }
  }, [activeBranchId]);

  useEffect(() => {
    void loadData();
    setCart([]);
    setDineInSessionId("");
    idempotencyKeyRef.current = generateIdempotencyKey();
  }, [loadData]);

  useEffect(() => {
    if (fulfillment === "delivery") {
      setPaymentMethod("cod");
    } else {
      setPaymentMethod("pay_at_counter");
    }
  }, [fulfillment]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const it of items) {
      if (it.effectiveAvailable && it.category) set.add(it.category);
    }
    return ["all", ...Array.from(set).sort()];
  }, [items]);

  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (!it.effectiveAvailable) return false;
      if (categoryFilter !== "all" && it.category !== categoryFilter) return false;
      if (!q) return true;
      return it.name.toLowerCase().includes(q) || it.category.toLowerCase().includes(q);
    });
  }, [items, search, categoryFilter]);

  const addLine = (item: CatalogueItem, variant?: CatalogueVariant) => {
    const mult = variant?.multiplier ?? 1;
    const label = variant?.label || item.unit || "standard";
    const rate = variant ? variant.effectiveRate : item.effectiveRate;
    const stockQty = variant ? (variant.effectiveStockQty ?? null) : (item.effectiveStockQty ?? null);
    const key = `${item.id}::${mult}`;
    if (stockQty !== null && stockQty <= 0) {
      setStatusMsg(`${item.name} (${label}) is out of stock at this branch.`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((l) => l.key === key);
      if (existing) {
        if (stockQty !== null && existing.quantity >= stockQty) return prev;
        return prev.map((l) =>
          l.key === key ? { ...l, quantity: Math.min(50, l.quantity + 1) } : l
        );
      }
      return [
        ...prev,
        {
          key,
          productId: item.id,
          name: item.name,
          packMultiplier: mult,
          variantLabel: label,
          unitRate: rate,
          quantity: 1,
          stockQty,
        },
      ];
    });
    setSubmitError("");
    setCreatedOrder(null);
  };

  const updateQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((l) => {
          if (l.key !== key) return l;
          const next = l.quantity + delta;
          if (next <= 0) return null;
          if (next > 50) return l;
          if (l.stockQty !== null && next > l.stockQty) return l;
          return { ...l, quantity: next };
        })
        .filter((l): l is DraftLine => l !== null)
    );
  };

  const draftSubtotal = useMemo(
    () =>
      cart.reduce((sum, l) => sum + (l.unitRate !== null ? l.unitRate * l.quantity : 0), 0),
    [cart]
  );

  const hasUnlisted = useMemo(() => cart.some((l) => l.unitRate === null), [cart]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBranchId) {
      setSubmitError("No active branch selected.");
      return;
    }
    if (cart.length === 0) {
      setSubmitError("Add at least one dish to the order.");
      return;
    }
    if (customerName.trim().length < 2) {
      setSubmitError("Enter the customer's full name.");
      return;
    }
    const cleanPhone = customerPhone.replace(/\s+/g, "");
    if (!/^(\+91)?[6-9]\d{9}$/.test(cleanPhone)) {
      setSubmitError("Enter a valid 10-digit Indian mobile number.");
      return;
    }
    if (fulfillment === "delivery" && deliveryAddress.trim().length < 6) {
      setSubmitError("Enter the delivery address.");
      return;
    }
    if (fulfillment === "dine_in" && !dineInSessionId) {
      setSubmitError("Select an open dine-in table session.");
      return;
    }

    const selectedSession = sessions.find((s) => s.id === dineInSessionId);
    setSubmitting(true);
    setSubmitError("");
    try {
      const res = await apiFetch<{ order: OrderRecord; idempotentReplay?: boolean }>(
        `/admin/v1/branches/${encodeURIComponent(activeBranchId)}/orders/assisted`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": idempotencyKeyRef.current,
          },
          body: JSON.stringify({
            fulfillment,
            paymentMethod,
            customerName: customerName.trim(),
            customerPhone: cleanPhone,
            ...(fulfillment === "delivery"
              ? { deliveryAddress: deliveryAddress.trim() }
              : {}),
            ...(fulfillment === "dine_in"
              ? {
                  dineInSessionId,
                  dineInTableId: selectedSession?.tableId || undefined,
                }
              : {}),
            ...(couponCode.trim() ? { couponCode: couponCode.trim() } : {}),
            ...(instructions.trim() ? { instructions: instructions.trim() } : {}),
            items: cart.map((l) => ({
              productId: l.productId,
              packMultiplier: l.packMultiplier,
              quantity: l.quantity,
            })),
          }),
        }
      );
      setCreatedOrder(res.order);
      setStatusMsg(
        res.idempotentReplay
          ? `Order ${res.order.id} already created (duplicate prevented).`
          : `Created assisted order ${res.order.id}.`
      );
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Could not place order.");
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setCart([]);
    setCustomerName("");
    setCustomerPhone("");
    setDeliveryAddress("");
    setCouponCode("");
    setInstructions("");
    setDineInSessionId("");
    setSubmitError("");
    setCreatedOrder(null);
    idempotencyKeyRef.current = generateIdempotencyKey();
    void loadData();
  };

  if (createdOrder) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-border bg-white p-6 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#EAF6EE] text-[#14663b]">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.14em] text-[#14663b]">
          Order Submitted
        </p>
        <h1 className="mt-1 text-2xl font-extrabold text-ink">#{createdOrder.id}</h1>
        <p className="mt-2 text-sm text-muted">
          Created via staff-assisted desk for{" "}
          <span className="font-semibold text-ink">{createdOrder.customerName}</span> (
          {createdOrder.customerPhone}). Final prices were verified authoritatively by the
          server.
        </p>

        <div className="mt-5 rounded-xl border border-border bg-page p-4 text-left text-xs">
          <div className="flex justify-between py-1">
            <span className="text-muted">Fulfillment</span>
            <span className="font-semibold capitalize text-ink">
              {createdOrder.fulfillment.replaceAll("_", " ")}
            </span>
          </div>
          <div className="flex justify-between py-1">
            <span className="text-muted">Status</span>
            <span className="font-semibold text-ink">{createdOrder.status}</span>
          </div>
          <div className="flex justify-between border-t border-border pt-2 mt-1">
            <span className="font-semibold text-ink">Server-verified subtotal</span>
            <span className="text-sm font-extrabold tabular-nums text-brand">
              {formatInr(createdOrder.knownSubtotal)}
              {createdOrder.hasUnlistedRates ? "+" : ""}
            </span>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={resetForm}
            className="inline-flex h-10 items-center justify-center rounded-xl bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-hover"
          >
            Start Next Order
          </button>
          <Link
            href="/operations/orders"
            className="inline-flex h-10 items-center justify-center rounded-xl border border-border bg-white px-5 text-sm font-semibold text-ink hover:bg-subtle"
          >
            View Order Queue
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand">
            Staff-Assisted POS
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">New Counter Order</h1>
          <p className="text-xs text-muted">
            Prices, stock, and discounts are verified server-side upon submission.
          </p>
        </div>
        {access.isOwner && permittedBranches.length > 1 && (
          <CustomSelect
            ariaLabel="Branch for assisted order"
            value={activeBranchId}
            onChange={(val) => setSelectedBranchId(val)}
            icon={<MapPin className="h-3.5 w-3.5 text-brand" aria-hidden="true" />}
            options={permittedBranches.map((b) => ({
              value: b.id,
              label: b.shortName || b.name,
            }))}
          />
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Live Branch Catalogue */}
        <div className="space-y-3 lg:col-span-7 xl:col-span-8">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="flex h-10 flex-1 items-center rounded-xl border border-border bg-white px-3 focus-within:border-brand/60">
              <Search className="mr-2 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search branch menu…"
                aria-label="Search branch menu"
                className="w-full bg-transparent text-xs text-ink outline-none"
              />
            </div>
          </div>

          <div className="relative">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pr-6 no-scrollbar">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`inline-flex min-h-9 shrink-0 items-center rounded-full border px-3.5 py-1.5 text-xs font-semibold capitalize transition ${
                    categoryFilter === cat
                      ? "border-brand bg-brand text-white"
                      : "border-border bg-white text-ink hover:bg-subtle"
                  }`}
                >
                  {cat === "all" ? "All Items" : cat.replaceAll("-", " ")}
                </button>
              ))}
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[#FAF8F5] to-transparent sm:hidden"
            />
          </div>

          {loading ? (
            <div className="rounded-2xl border border-border bg-white p-5">
              <DashboardSkeleton lines={6} />
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-border bg-white p-5">
              <DashboardErrorState message={error} onRetry={() => void loadData()} />
            </div>
          ) : visibleItems.length === 0 ? (
            <div className="rounded-2xl border border-border bg-white p-5">
              <DashboardEmptyState
                title="No available menu items"
                description="Try clearing the search or picking another category."
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
              {visibleItems.map((it) => {
                const availableVariants = (it.variants || []).filter(
                  (v) => v.effectiveAvailable
                );
                const outOfStock =
                  availableVariants.length === 0 &&
                  it.effectiveStockQty !== null &&
                  it.effectiveStockQty !== undefined &&
                  it.effectiveStockQty <= 0;

                return (
                  <div
                    key={it.id}
                    className="flex flex-col justify-between rounded-2xl border border-border bg-white p-3.5 shadow-[0_1px_4px_rgba(28,31,38,0.03)]"
                  >
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-muted">
                        {it.category}
                      </p>
                      <h2 className="mt-0.5 text-sm font-bold leading-snug text-ink">
                        {it.name}
                      </h2>
                      {availableVariants.length === 0 && (
                        <div className="mt-1.5 flex items-center justify-between text-xs">
                          <span className="font-extrabold tabular-nums text-brand">
                            {typeof it.effectiveRate === "number" && Number.isFinite(it.effectiveRate)
                              ? formatInr(it.effectiveRate)
                              : "Unlisted"}
                          </span>
                          {it.effectiveStockQty !== null && it.effectiveStockQty !== undefined && (
                            <span
                              className={`text-[10px] font-semibold ${
                                outOfStock ? "text-error" : "text-muted"
                              }`}
                            >
                              {outOfStock ? "Out of stock" : `${it.effectiveStockQty} left`}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="mt-3 space-y-1.5">
                      {availableVariants.length > 0 ? (
                        availableVariants.map((v) => {
                          const vOos =
                            v.effectiveStockQty !== null &&
                            v.effectiveStockQty !== undefined &&
                            v.effectiveStockQty <= 0;
                          return (
                            <button
                              key={v.id}
                              type="button"
                              disabled={vOos}
                              onClick={() => addLine(it, v)}
                              className="flex min-h-10 w-full items-center justify-between rounded-xl border border-border bg-page px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-brand hover:bg-brand-soft disabled:opacity-45"
                            >
                              <span className="truncate">{v.label}</span>
                              <span className="ml-2 shrink-0 tabular-nums text-brand">
                                {vOos
                                  ? "Sold out"
                                  : typeof v.effectiveRate === "number" && Number.isFinite(v.effectiveRate)
                                  ? `+ ${formatInr(v.effectiveRate)}`
                                  : "+ Add"}
                              </span>
                            </button>
                          );
                        })
                      ) : (
                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={() => addLine(it)}
                          className="inline-flex h-9 w-full items-center justify-center gap-1 rounded-xl border border-brand/50 bg-brand-soft/60 text-xs font-bold text-brand transition hover:bg-brand hover:text-white disabled:opacity-45"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          {outOfStock ? "Out of stock" : "Add to Order"}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Order Ticket & Customer Details */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="h-fit space-y-4 rounded-2xl border border-border bg-white p-4 shadow-sm lg:sticky lg:top-32 lg:col-span-5 xl:col-span-4"
        >
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <ShoppingBag className="h-4 w-4 text-brand" aria-hidden="true" />
              <h2 className="text-sm font-bold text-ink">
                Current Ticket ({cart.reduce((s, l) => s + l.quantity, 0)})
              </h2>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => setCart([])}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-error"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                Clear
              </button>
            )}
          </div>

          {cart.length === 0 ? (
            <p className="rounded-xl bg-page px-3 py-5 text-center text-xs text-muted">
              Select dishes from the menu to build an order.
            </p>
          ) : (
            <ul className="max-h-56 space-y-2 overflow-y-auto pr-1">
              {cart.map((line) => (
                <li
                  key={line.key}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border/80 bg-page px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink">{line.name}</p>
                    <p className="text-[11px] text-muted">
                      {line.variantLabel} ·{" "}
                      {line.unitRate !== null ? formatInr(line.unitRate) : "Unlisted"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={`Decrease ${line.name}`}
                      onClick={() => updateQty(line.key, -1)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-white text-ink hover:bg-subtle"
                    >
                      <Minus className="h-3 w-3" aria-hidden="true" />
                    </button>
                    <span className="w-5 text-center font-bold tabular-nums">
                      {line.quantity}
                    </span>
                    <button
                      type="button"
                      aria-label={`Increase ${line.name}`}
                      onClick={() => updateQty(line.key, 1)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-white text-ink hover:bg-subtle"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-page p-1">
            {(["pickup", "dine_in", "delivery"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFulfillment(f)}
                className={`min-h-9 rounded-lg py-1.5 text-xs font-semibold capitalize transition ${
                  fulfillment === f
                    ? "bg-white text-brand shadow-xs ring-1 ring-border"
                    : "text-muted hover:text-ink"
                }`}
              >
                {f.replaceAll("_", " ")}
              </button>
            ))}
          </div>

          <div className="space-y-2.5 text-xs">
            <div>
              <label htmlFor="assisted-customer-name" className="mb-1 block font-semibold text-ink">
                Customer Name
              </label>
              <input
                id="assisted-customer-name"
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Walk-in or guest name"
                className="h-10 w-full rounded-xl border border-border bg-white px-3 text-xs outline-none focus:border-brand"
              />
            </div>

            <div>
              <label htmlFor="assisted-customer-phone" className="mb-1 block font-semibold text-ink">
                Mobile Number
              </label>
              <input
                id="assisted-customer-phone"
                type="tel"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="10-digit Indian mobile"
                className="h-10 w-full rounded-xl border border-border bg-white px-3 text-xs outline-none focus:border-brand"
              />
            </div>

            {fulfillment === "dine_in" && (
              <div>
                <label className="mb-1 block font-semibold text-ink">Open Table Session</label>
                {sessions.length === 0 ? (
                  <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800">
                    No open dine-in sessions found for this branch. Ask a manager to open a
                    table session first.
                  </p>
                ) : (
                  <CustomSelect
                    ariaLabel="Select open dine-in session"
                    value={dineInSessionId}
                    onChange={(v) => setDineInSessionId(v)}
                    options={[
                      { value: "", label: "Select open table…" },
                      ...sessions.map((s) => ({
                        value: s.id,
                        label: `${s.tableCode || s.tableId}${s.tableLabel ? ` · ${s.tableLabel}` : ""} (${s.id.slice(0, 8)})`,
                      })),
                    ]}
                  />
                )}
              </div>
            )}

            {fulfillment === "delivery" && (
              <div>
                <label htmlFor="assisted-delivery-address" className="mb-1 block font-semibold text-ink">
                  Delivery Address
                </label>
                <textarea
                  id="assisted-delivery-address"
                  rows={2}
                  required
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="House/street, landmark, area"
                  className="w-full rounded-xl border border-border bg-white p-2.5 text-xs outline-none focus:border-brand"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="assisted-coupon-code" className="mb-1 block font-semibold text-ink">
                  Coupon (optional)
                </label>
                <input
                  id="assisted-coupon-code"
                  type="text"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="CODE"
                  className="h-10 w-full rounded-xl border border-border bg-white px-3 text-xs uppercase outline-none focus:border-brand"
                />
              </div>
              <div>
                <span className="mb-1 block font-semibold text-ink">Payment</span>
                <div className="flex h-10 items-center rounded-xl border border-border bg-page px-3 text-xs font-semibold text-ink">
                  {paymentMethod === "cod" ? "COD (Unpaid)" : "Pay at Counter"}
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="assisted-order-note" className="mb-1 block font-semibold text-ink">
                Note (optional)
              </label>
              <input
                id="assisted-order-note"
                type="text"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Spice preference, allergy note…"
                className="h-10 w-full rounded-xl border border-border bg-white px-3 text-xs outline-none focus:border-brand"
              />
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-border pt-3 text-sm">
            <span className="font-semibold text-muted">Estimated subtotal</span>
            <span className="font-extrabold tabular-nums text-ink">
              {formatInr(draftSubtotal)}
              {hasUnlisted ? "+" : ""}
            </span>
          </div>

          {submitError && (
            <p className="rounded-xl bg-[#FCECED] px-3 py-2 text-xs font-medium text-error">
              {submitError}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || cart.length === 0}
            className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-brand px-4 text-sm font-bold text-white transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:bg-subtle disabled:text-muted"
          >
            {submitting ? "Submitting order…" : "Submit Assisted Order"}
          </button>
        </form>
      </div>
    </div>
  );
}
