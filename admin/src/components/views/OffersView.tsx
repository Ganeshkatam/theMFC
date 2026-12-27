"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  History,
  Pencil,
  Plus,
  RefreshCw,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
  SurfaceCard,
  WidgetHeader,
} from "@/components/ui/SurfaceCard";
import { apiFetch } from "@/lib/api";

type DiscountType = "percentage" | "fixed_amount";
type OfferScope = "product" | "category" | "cart";
type OfferStatus = "draft" | "active" | "paused" | "expired";
type CustomerEligibility = "all" | "authenticated" | "new_customer";

interface OfferStats {
  appliedCount: number;
  reversedCount: number;
  totalDiscountInr: number;
}

interface AdminOffer {
  id: string;
  title: string;
  description: string | null;
  badgeLabel: string | null;
  computedBadge: string;
  couponCode: string | null;
  discountType: DiscountType;
  discountValue: number;
  scope: OfferScope;
  minOrderInr: number;
  maxDiscountInr: number | null;
  totalUsageLimit: number | null;
  perCustomerUsageLimit: number | null;
  usedCount: number;
  customerEligibility: CustomerEligibility;
  branchIds: string[] | null;
  showBanner: boolean;
  status: OfferStatus;
  startsAt: string;
  endsAt: string | null;
  productIds: string[];
  categoryIds: string[];
  stats: OfferStats;
}

interface OfferRedemption {
  id: string;
  orderId: string;
  orderStatus: string | null;
  customerName: string | null;
  isGuest: boolean;
  couponCode: string | null;
  discountAmountInr: number;
  orderSubtotalInr: number;
  status: "applied" | "reversed";
  reversalReason: string | null;
  createdAt: string;
  reversedAt: string | null;
}

interface FormState {
  title: string;
  description: string;
  badgeLabel: string;
  couponCode: string;
  discountType: DiscountType;
  discountValue: string;
  scope: OfferScope;
  minOrderInr: string;
  maxDiscountInr: string;
  totalUsageLimit: string;
  perCustomerUsageLimit: string;
  customerEligibility: CustomerEligibility;
  showBanner: boolean;
  status: OfferStatus;
  startsAt: string;
  endsAt: string;
  productIds: string[];
  categoryIds: string[];
}

function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function createEmptyForm(): FormState {
  return {
    title: "",
    description: "",
    badgeLabel: "",
    couponCode: "",
    discountType: "percentage",
    discountValue: "10",
    scope: "cart",
    minOrderInr: "0",
    maxDiscountInr: "",
    totalUsageLimit: "",
    perCustomerUsageLimit: "",
    customerEligibility: "all",
    showBanner: false,
    status: "active",
    startsAt: toDatetimeLocalValue(new Date().toISOString()),
    endsAt: "",
    productIds: [],
    categoryIds: [],
  };
}

function statusPillClasses(status: OfferStatus): string {
  switch (status) {
    case "active":
      return "border-[#C9E7D4] bg-[#EAF6EE] text-[#14663b]";
    case "paused":
      return "border-[#F3DFB8] bg-[#FFF7E6] text-[#9A6008]";
    case "expired":
      return "border-[#F3C8CD] bg-[#FCECED] text-[#991B1B]";
    default:
      return "border-border bg-subtle text-muted";
  }
}

interface OfferStatusToggleProps {
  id: string;
  label: string;
  checked: boolean;
  disabled?: boolean;
  tone: "warning" | "danger";
  title?: string;
  onChange: () => void;
}

function OfferStatusToggle({
  id,
  label,
  checked,
  disabled = false,
  tone,
  title,
  onChange,
}: OfferStatusToggleProps) {
  const activeTrack = tone === "warning" ? "bg-[#A65F0D]" : "bg-[#B42332]";
  const activeBorder =
    tone === "warning"
      ? "border-[#F3DFB8] bg-[#FFF7E6] text-[#9A6008]"
      : "border-[#F3C8CD] bg-[#FCECED] text-[#991B1B]";
  return (
    <label
      htmlFor={id}
      title={title}
      className={`inline-flex min-h-[34px] select-none items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
        checked ? activeBorder : "border-border bg-card text-ink hover:bg-subtle"
      } ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
    >
      <span className="whitespace-nowrap">{label}</span>
      <span className="relative inline-flex h-5 w-9 shrink-0 items-center">
        <input
          id={id}
          type="checkbox"
          role="switch"
          checked={checked}
          aria-checked={checked}
          disabled={disabled}
          onChange={onChange}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className={`h-5 w-9 rounded-full transition-colors motion-reduce:transition-none peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand ${
            checked ? activeTrack : "bg-border-strong"
          }`}
        />
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute left-0.5 h-4 w-4 rounded-full bg-white shadow-xs transition-transform motion-reduce:transition-none ${
            checked ? "translate-x-4" : "translate-x-0"
          }`}
        />
      </span>
    </label>
  );
}

interface StoreCatalog {
  categories: { id: string; label: string }[];
  items: {
    id: string;
    name: string;
    category: string;
    branches?: { branchId: string; branchName: string; visible: boolean; available: boolean }[];
  }[];
}

export function OffersView() {
  const { setStatusMsg } = useAdmin();
  const [catalog, setCatalog] = useState<StoreCatalog>({ categories: [], items: [] });
  const [offers, setOffers] = useState<AdminOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(createEmptyForm);
  const [formError, setFormError] = useState("");
  const [productQuery, setProductQuery] = useState("");
  const [redemptionsOffer, setRedemptionsOffer] = useState<AdminOffer | null>(null);
  const [redemptions, setRedemptions] = useState<OfferRedemption[]>([]);
  const [redemptionsLoading, setRedemptionsLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminOffer | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [updatingStatusIds, setUpdatingStatusIds] = useState<Set<string>>(() => new Set());
  const hasLoadedRef = React.useRef(false);

  const loadOffers = useCallback(async () => {
    if (!hasLoadedRef.current) {
      setLoading(true);
      setError("");
    }
    try {
      const [offersData, storeData] = await Promise.all([
        apiFetch<{ offers: AdminOffer[] }>("/admin/offers"),
        apiFetch<StoreCatalog>("/admin/catalog").catch(() => ({ categories: [], items: [] })),
      ]);
      setOffers(offersData.offers || []);
      setCatalog({
        categories: storeData.categories || [],
        items: storeData.items || [],
      });
      setError("");
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        setError(err instanceof Error ? err.message : "Failed to load offers.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOffers();
  }, [loadOffers]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setModalOpen(false);
        setRedemptionsOffer(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const kpis = useMemo(() => {
    let active = 0;
    let paused = 0;
    let expired = 0;
    let totalRedemptions = 0;
    let totalDiscount = 0;
    for (const o of offers) {
      if (o.status === "active") active += 1;
      else if (o.status === "paused") paused += 1;
      else if (o.status === "expired") expired += 1;
      totalRedemptions += o.stats?.appliedCount ?? o.usedCount ?? 0;
      totalDiscount += o.stats?.totalDiscountInr ?? 0;
    }
    return { active, paused, expired, totalRedemptions, totalDiscount };
  }, [offers]);

  const categories = catalog.categories;
  const menuItems = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    const list = catalog.items;
    if (!q) return list.slice(0, 60);
    return list
      .filter((m) => m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q))
      .slice(0, 60);
  }, [catalog.items, productQuery]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm(createEmptyForm());
    setFormError("");
    setProductQuery("");
    setModalOpen(true);
  };

  const openEditModal = (offer: AdminOffer) => {
    setEditingId(offer.id);
    setForm({
      title: offer.title,
      description: offer.description || "",
      badgeLabel: offer.badgeLabel || "",
      couponCode: offer.couponCode || "",
      discountType: offer.discountType,
      discountValue: String(offer.discountValue),
      scope: offer.scope,
      minOrderInr: String(offer.minOrderInr ?? 0),
      maxDiscountInr: offer.maxDiscountInr !== null ? String(offer.maxDiscountInr) : "",
      totalUsageLimit: offer.totalUsageLimit !== null ? String(offer.totalUsageLimit) : "",
      perCustomerUsageLimit:
        offer.perCustomerUsageLimit !== null ? String(offer.perCustomerUsageLimit) : "",
      customerEligibility: offer.customerEligibility,
      showBanner: offer.showBanner,
      status: offer.status,
      startsAt: toDatetimeLocalValue(offer.startsAt),
      endsAt: toDatetimeLocalValue(offer.endsAt),
      productIds: offer.productIds || [],
      categoryIds: offer.categoryIds || [],
    });
    setFormError("");
    setProductQuery("");
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError("");
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim() || null,
        badgeLabel: form.badgeLabel.trim() || null,
        couponCode: form.couponCode.trim() ? form.couponCode.trim().toUpperCase() : null,
        discountType: form.discountType,
        discountValue: Number(form.discountValue),
        scope: form.scope,
        minOrderInr: form.minOrderInr.trim() ? Number(form.minOrderInr) : 0,
        maxDiscountInr: form.maxDiscountInr.trim() ? Number(form.maxDiscountInr) : null,
        totalUsageLimit: form.totalUsageLimit.trim() ? Number(form.totalUsageLimit) : null,
        perCustomerUsageLimit: form.perCustomerUsageLimit.trim()
          ? Number(form.perCustomerUsageLimit)
          : null,
        customerEligibility: form.customerEligibility,
        showBanner: form.showBanner,
        status: form.status,
        startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : new Date().toISOString(),
        endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
        productIds: form.scope === "product" ? form.productIds : [],
        categoryIds: form.scope === "category" ? form.categoryIds : [],
      };

      if (editingId) {
        const res = await apiFetch<{ offer: AdminOffer }>(
          `/admin/offers/${encodeURIComponent(editingId)}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          }
        );
        setOffers((prev) => prev.map((o) => (o.id === editingId ? res.offer : o)));
        setStatusMsg(`Updated offer "${res.offer.title}".`);
      } else {
        const res = await apiFetch<{ offer: AdminOffer }>("/admin/offers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        setOffers((prev) => [res.offer, ...prev]);
        setStatusMsg(`Created offer "${res.offer.title}".`);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save offer.");
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (offer: AdminOffer, nextStatus: OfferStatus) => {
    if (updatingStatusIds.has(offer.id)) return;
    setUpdatingStatusIds((prev) => {
      const next = new Set(prev);
      next.add(offer.id);
      return next;
    });
    try {
      const res = await apiFetch<{ offer: AdminOffer }>(
        `/admin/offers/${encodeURIComponent(offer.id)}/status`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      setOffers((prev) => prev.map((o) => (o.id === offer.id ? res.offer : o)));
      setStatusMsg(`Offer "${res.offer.title}" marked ${res.offer.status}.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not update offer status.");
    } finally {
      setUpdatingStatusIds((prev) => {
        const next = new Set(prev);
        next.delete(offer.id);
        return next;
      });
    }
  };

  const confirmDeleteOffer = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await apiFetch(`/admin/offers/${encodeURIComponent(deleteTarget.id)}`, {
        method: "DELETE",
      });
      setOffers((prev) => prev.filter((o) => o.id !== deleteTarget.id));
      setStatusMsg(`Deleted offer "${deleteTarget.title}".`);
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Could not delete offer.");
    } finally {
      setDeleting(false);
    }
  };

  const openRedemptions = async (offer: AdminOffer) => {
    setRedemptionsOffer(offer);
    setRedemptionsLoading(true);
    try {
      const data = await apiFetch<{ redemptions: OfferRedemption[] }>(
        `/admin/offers/${encodeURIComponent(offer.id)}/redemptions`
      );
      setRedemptions(data.redemptions || []);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not load redemption history.");
      setRedemptions([]);
    } finally {
      setRedemptionsLoading(false);
    }
  };

  const toggleId = (list: string[], id: string) =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-ink">
            Offers &amp; Promotions
          </h1>
          <p className="text-sm text-muted">
            Create server-verified discounts, coupon codes, validity windows, and redemption limits.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadOffers()}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New Offer
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <SurfaceCard className="p-4">
          <p className="text-xs font-medium text-muted">Active</p>
          <p className="mt-1 text-2xl font-bold text-[#14663b]">{kpis.active}</p>
        </SurfaceCard>
        <SurfaceCard className="p-4">
          <p className="text-xs font-medium text-muted">Paused</p>
          <p className="mt-1 text-2xl font-bold text-[#9A6008]">{kpis.paused}</p>
        </SurfaceCard>
        <SurfaceCard className="p-4">
          <p className="text-xs font-medium text-muted">Expired</p>
          <p className="mt-1 text-2xl font-bold text-[#991B1B]">{kpis.expired}</p>
        </SurfaceCard>
        <SurfaceCard className="p-4">
          <p className="text-xs font-medium text-muted">Redemptions</p>
          <p className="mt-1 text-2xl font-bold text-ink">{kpis.totalRedemptions}</p>
        </SurfaceCard>
        <SurfaceCard className="col-span-2 p-4 lg:col-span-1">
          <p className="text-xs font-medium text-muted">Discount Granted</p>
          <p className="mt-1 text-2xl font-bold text-brand">₹{kpis.totalDiscount}</p>
        </SurfaceCard>
      </div>

      <SurfaceCard>
        <WidgetHeader
          title={`All Promotions (${offers.length})`}
          subtitle="Non-stacking in V1 · Server calculates every discount authoritatively"
        />

        {loading ? (
          <DashboardSkeleton lines={5} />
        ) : error ? (
          <DashboardErrorState message={error} onRetry={() => void loadOffers()} />
        ) : offers.length === 0 ? (
          <DashboardEmptyState
            title="No offers configured yet"
            description="Create a percentage, fixed-amount, product, category, or coupon promotion."
          />
        ) : (
          <div className="divide-y divide-border text-xs">
            {offers.map((offer) => (
              <div
                key={offer.id}
                className="flex flex-wrap items-center justify-between gap-4 py-4"
              >
                <div className="min-w-[240px] flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Tag className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                    <span className="text-sm font-bold text-ink">{offer.title}</span>
                    <span className="rounded-full bg-[#FEF08A] px-2.5 py-0.5 text-[11px] font-bold text-[#3D2206]">
                      {offer.computedBadge}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold capitalize ${statusPillClasses(offer.status)}`}
                    >
                      {offer.status}
                    </span>
                    {offer.couponCode && (
                      <span className="rounded-md border border-dashed border-brand/50 bg-brand-soft px-2 py-0.5 font-mono text-[11px] font-bold text-brand">
                        {offer.couponCode}
                      </span>
                    )}
                    {offer.showBanner && (
                      <span className="rounded-full bg-subtle px-2 py-0.5 text-[10px] font-semibold text-ink">
                        Banner
                      </span>
                    )}
                  </div>

                  <p className="text-muted">
                    Scope: <strong className="text-ink capitalize">{offer.scope}</strong>
                    {offer.scope === "product" ? ` (${offer.productIds.length} items)` : ""}
                    {offer.scope === "category" ? ` (${offer.categoryIds.join(", ")})` : ""}
                    {" · "}
                    Min order: <strong className="text-ink">₹{offer.minOrderInr}</strong>
                    {offer.maxDiscountInr ? ` · Max ₹${offer.maxDiscountInr}` : ""}
                    {" · "}
                    Eligibility: <strong className="text-ink">{offer.customerEligibility.replace("_", " ")}</strong>
                    {" · "}
                    Used:{" "}
                    <strong className="text-ink">
                      {offer.usedCount}
                      {offer.totalUsageLimit ? ` / ${offer.totalUsageLimit}` : ""}
                    </strong>
                    {offer.stats?.totalDiscountInr > 0
                      ? ` · ₹${offer.stats.totalDiscountInr} granted`
                      : ""}
                  </p>

                  <p className="text-[11px] text-muted">
                    Valid: {new Date(offer.startsAt).toLocaleString()} →{" "}
                    {offer.endsAt ? new Date(offer.endsAt).toLocaleString() : "No expiry"}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void openRedemptions(offer)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 font-semibold text-ink hover:bg-subtle"
                  >
                    <History className="h-3.5 w-3.5" aria-hidden="true" />
                    History
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(offer)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 font-semibold text-ink hover:bg-subtle"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit
                  </button>
                  {offer.status === "draft" && (
                    <button
                      type="button"
                      disabled={updatingStatusIds.has(offer.id)}
                      onClick={() => void changeStatus(offer, "active")}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#C9E7D4] bg-[#EAF6EE] px-2.5 py-1.5 font-semibold text-[#14663b] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Activate
                    </button>
                  )}
                  <OfferStatusToggle
                    id={`offer-pause-${offer.id}`}
                    label={offer.status === "paused" ? "Paused" : "Pause"}
                    checked={offer.status === "paused"}
                    tone="warning"
                    disabled={offer.status === "expired" || updatingStatusIds.has(offer.id)}
                    title={
                      offer.status === "expired"
                        ? "Expired offers cannot be paused or resumed. Edit the end date to reactivate."
                        : offer.status === "paused"
                          ? `Resume "${offer.title}"`
                          : `Pause "${offer.title}"`
                    }
                    onChange={() =>
                      void changeStatus(offer, offer.status === "paused" ? "active" : "paused")
                    }
                  />
                  <OfferStatusToggle
                    id={`offer-expire-${offer.id}`}
                    label={offer.status === "expired" ? "Expired" : "Expire"}
                    checked={offer.status === "expired"}
                    tone="danger"
                    disabled={offer.status === "expired" || updatingStatusIds.has(offer.id)}
                    title={
                      offer.status === "expired"
                        ? "Expired. Edit the offer's end date to extend or reactivate."
                        : `Expire "${offer.title}" immediately`
                    }
                    onChange={() => void changeStatus(offer, "expired")}
                  />
                  <button
                    type="button"
                    disabled={(offer.stats?.appliedCount ?? offer.usedCount ?? 0) > 0}
                    title={
                      (offer.stats?.appliedCount ?? offer.usedCount ?? 0) > 0
                        ? "Offers with redemption history cannot be deleted. Pause or expire instead."
                        : `Delete ${offer.title}`
                    }
                    onClick={() => {
                      setDeleteError("");
                      setDeleteTarget(offer);
                    }}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 font-semibold text-[#991B1B] hover:border-[#F3C8CD] hover:bg-[#FCECED] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-offer-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            onClick={() => setDeleteTarget(null)}
          />
          <div className="relative z-10 w-full max-w-sm rounded-2xl border border-border bg-card p-5 shadow-2xl">
            <h2 id="delete-offer-title" className="text-base font-bold text-ink">
              Delete offer?
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              Permanently delete{" "}
              <strong className="text-ink">&ldquo;{deleteTarget.title}&rdquo;</strong>.
              This action cannot be undone.
            </p>
            {deleteError && (
              <p className="mt-3 rounded-xl border border-[#F3C8CD] bg-[#FCECED] px-3 py-2 text-xs text-[#991B1B]">
                {deleteError}
              </p>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-full border border-border bg-card px-4 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void confirmDeleteOffer()}
                className="rounded-full bg-[#991B1B] px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                {deleting ? "Deleting…" : "Delete Offer"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="offer-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            onClick={() => setModalOpen(false)}
          />
          <form
            onSubmit={handleSave}
            className="relative z-10 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 id="offer-modal-title" className="text-lg font-bold text-ink">
                {editingId ? "Edit Offer" : "Create Offer"}
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setModalOpen(false)}
                className="rounded-full p-1.5 text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <div className="mt-4 rounded-xl border border-[#F3C8CD] bg-[#FCECED] px-3 py-2 text-xs font-medium text-[#991B1B]">
                {formError}
              </div>
            )}

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <label className="block sm:col-span-2">
                <span className="font-semibold text-ink">Offer Title *</span>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="Weekend Biryani Feast"
                  className="mt-1 w-full rounded-lg border border-border bg-page px-3 py-2"
                />
              </label>

              <label className="block sm:col-span-2">
                <span className="font-semibold text-ink">Description</span>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Shown on homepage banner and coupon validation summary."
                  className="mt-1 w-full rounded-lg border border-border bg-page px-3 py-2"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-ink">Badge Label (optional)</span>
                <input
                  value={form.badgeLabel}
                  onChange={(e) => setForm((f) => ({ ...f, badgeLabel: e.target.value }))}
                  placeholder="Auto e.g. 20% OFF"
                  className="mt-1 w-full rounded-lg border border-border bg-page px-3 py-2"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-ink">Coupon Code (optional)</span>
                <input
                  value={form.couponCode}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, couponCode: e.target.value.toUpperCase() }))
                  }
                  placeholder="Leave blank for auto-apply"
                  className="mt-1 w-full rounded-lg border border-border bg-page px-3 py-2 font-mono uppercase"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-ink">Discount Type *</span>
                <select
                  value={form.discountType}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, discountType: e.target.value as DiscountType }))
                  }
                  className="mt-1 w-full rounded-lg border border-border bg-page px-3 py-2"
                >
                  <option value="percentage">Percentage (%)</option>
                  <option value="fixed_amount">Fixed Amount (₹)</option>
                </select>
              </label>

              <label className="block">
                <span className="font-semibold text-ink">
                  Discount Value * ({form.discountType === "percentage" ? "%" : "₹"})
                </span>
                <input
                  required
                  type="number"
                  min={1}
                  max={form.discountType === "percentage" ? 100 : undefined}
                  step="any"
                  value={form.discountValue}
                  onChange={(e) => setForm((f) => ({ ...f, discountValue: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-border bg-page px-3 py-2"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-ink">Scope *</span>
                <select
                  value={form.scope}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, scope: e.target.value as OfferScope }))
                  }
                  className="mt-1 w-full rounded-lg border border-border bg-page px-3 py-2"
                >
                  <option value="cart">Entire Cart</option>
                  <option value="category">Specific Categories</option>
                  <option value="product">Specific Products</option>
                </select>
              </label>

              <label className="block">
                <span className="font-semibold text-ink">Customer Eligibility</span>
                <select
                  value={form.customerEligibility}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      customerEligibility: e.target.value as CustomerEligibility,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-border bg-page px-3 py-2"
                >
                  <option value="all">All Customers</option>
                  <option value="authenticated">Signed-in Customers</option>
                  <option value="new_customer">First-Time Customers</option>
                </select>
              </label>

              <label className="block">
                <span className="font-semibold text-ink">Min Order Value (₹)</span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={form.minOrderInr}
                  onChange={(e) => setForm((f) => ({ ...f, minOrderInr: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-border bg-page px-3 py-2"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-ink">Max Discount Cap (₹)</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={form.maxDiscountInr}
                  onChange={(e) => setForm((f) => ({ ...f, maxDiscountInr: e.target.value }))}
                  placeholder="No limit"
                  className="mt-1 w-full rounded-lg border border-border bg-page px-3 py-2"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-ink">Total Usage Limit</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={form.totalUsageLimit}
                  onChange={(e) => setForm((f) => ({ ...f, totalUsageLimit: e.target.value }))}
                  placeholder="Unlimited"
                  className="mt-1 w-full rounded-lg border border-border bg-page px-3 py-2"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-ink">Per-Customer Limit</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={form.perCustomerUsageLimit}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, perCustomerUsageLimit: e.target.value }))
                  }
                  placeholder="Unlimited"
                  className="mt-1 w-full rounded-lg border border-border bg-page px-3 py-2"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-ink">Starts At *</span>
                <input
                  required
                  type="datetime-local"
                  value={form.startsAt}
                  onChange={(e) => setForm((f) => ({ ...f, startsAt: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-border bg-page px-3 py-2"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-ink">Expires At (optional)</span>
                <input
                  type="datetime-local"
                  value={form.endsAt}
                  onChange={(e) => setForm((f) => ({ ...f, endsAt: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-border bg-page px-3 py-2"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-ink">Status</span>
                <select
                  value={form.status}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, status: e.target.value as OfferStatus }))
                  }
                  className="mt-1 w-full rounded-lg border border-border bg-page px-3 py-2"
                >
                  <option value="active">Active</option>
                  <option value="draft">Draft</option>
                  <option value="paused">Paused</option>
                  <option value="expired">Expired</option>
                </select>
              </label>

              <label className="flex items-center gap-2 self-end pb-2">
                <input
                  type="checkbox"
                  checked={form.showBanner}
                  onChange={(e) => setForm((f) => ({ ...f, showBanner: e.target.checked }))}
                  className="h-4 w-4 rounded border-border accent-brand"
                />
                <span className="font-semibold text-ink">Show on homepage banner</span>
              </label>

              {form.scope === "category" && (
                <div className="sm:col-span-2">
                  <p className="font-semibold text-ink">Eligible Categories *</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {categories.map((cat) => {
                      const selected = form.categoryIds.includes(cat.id);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() =>
                            setForm((f) => ({
                              ...f,
                              categoryIds: toggleId(f.categoryIds, cat.id),
                            }))
                          }
                          className={`rounded-full border px-3 py-1 font-semibold transition ${
                            selected
                              ? "border-brand bg-brand text-white"
                              : "border-border bg-page text-ink hover:border-brand/50"
                          }`}
                        >
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {form.scope === "product" && (
                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-ink">
                      Eligible Products * ({form.productIds.length} selected)
                    </p>
                    <input
                      type="search"
                      placeholder="Filter dishes…"
                      value={productQuery}
                      onChange={(e) => setProductQuery(e.target.value)}
                      className="rounded-lg border border-border bg-page px-2.5 py-1 text-xs"
                    />
                  </div>
                  <div className="mt-2 max-h-44 overflow-y-auto rounded-lg border border-border bg-page p-2">
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {menuItems.map((item) => {
                        const selected = form.productIds.includes(item.id);
                        return (
                          <label
                            key={item.id}
                            className={`flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 ${
                              selected ? "bg-brand-soft text-brand" : "hover:bg-subtle"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={() =>
                                setForm((f) => ({
                                  ...f,
                                  productIds: toggleId(f.productIds, item.id),
                                }))
                              }
                              className="h-3.5 w-3.5 accent-brand"
                            />
                            <div className="min-w-0">
                              <span className="block truncate font-medium">{item.name}</span>
                              {item.branches && item.branches.length > 0 && (
                                <span className="block truncate text-[10px] text-muted">
                                  {item.branches
                                    .filter((b) => b.visible)
                                    .map((b) => b.branchName)
                                    .join(" · ") || "Hidden in all branches"}
                                </span>
                              )}
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-border pt-4">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-full border border-border bg-card px-5 py-2 text-xs font-semibold text-ink hover:bg-subtle"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
              >
                {saving ? "Saving…" : editingId ? "Save Changes" : "Create Offer"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Redemption History Modal */}
      {redemptionsOffer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="redemptions-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            onClick={() => setRedemptionsOffer(null)}
          />
          <div className="relative z-10 max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h2 id="redemptions-modal-title" className="text-lg font-bold text-ink">
                  Redemption History
                </h2>
                <p className="text-xs text-muted">{redemptionsOffer.title}</p>
              </div>
              <button
                type="button"
                aria-label="Close history"
                onClick={() => setRedemptionsOffer(null)}
                className="rounded-full p-1.5 text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {redemptionsLoading ? (
              <div className="mt-4">
                <DashboardSkeleton lines={4} />
              </div>
            ) : redemptions.length === 0 ? (
              <div className="mt-4">
                <DashboardEmptyState
                  title="No redemptions yet"
                  description="Applied discounts will appear here as orders are placed."
                />
              </div>
            ) : (
              <div className="mt-3 divide-y divide-border text-xs">
                {redemptions.map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div>
                      <p className="font-semibold text-ink">
                        Order {r.orderId}{" "}
                        <span className="text-muted font-normal">
                          · {r.isGuest ? "Guest" : r.customerName || "Customer"}
                        </span>
                      </p>
                      <p className="text-muted">
                        Subtotal ₹{r.orderSubtotalInr} · Discount{" "}
                        <strong className="text-brand">−₹{r.discountAmountInr}</strong>
                        {r.couponCode ? ` · Code ${r.couponCode}` : ""}
                      </p>
                      <p className="text-[11px] text-muted">
                        {new Date(r.createdAt).toLocaleString()}
                        {r.reversalReason ? ` · Reversed: ${r.reversalReason}` : ""}
                      </p>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 font-semibold capitalize ${
                        r.status === "applied"
                          ? "border-[#C9E7D4] bg-[#EAF6EE] text-[#14663b]"
                          : "border-[#F3C8CD] bg-[#FCECED] text-[#991B1B]"
                      }`}
                    >
                      {r.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
