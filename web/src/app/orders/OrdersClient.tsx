"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  RefreshCw,
  Search,
} from "lucide-react";
import { useCart } from "@/components/CartContext";
import { useCustomerAuth } from "@/components/CustomerAuthContext";
import { EmptyState } from "@/components/feedback/EmptyState";
import { OrdersPageSkeleton } from "@/components/feedback/RouteSkeletons";
import { useToast } from "@/components/feedback/ToastProvider";
import {
  formatOrderDateTime,
  formatOrderDisplayId,
  getDisplayStatusCode,
  getOrderFilterGroup,
  isTerminalStatus,
  resolveOrderPollDelayMs,
  type CustomerOrderSummary,
  type OrderStatusFilter,
  type OrderTrackingSnapshot,
} from "@/lib/orderProgress";
import { buildAuthHref } from "@/lib/safeRedirect";
import {
  OrderDetailPanel,
  OrderDishThumbnail,
  OrderStatusPill,
  type OrderMenuLookupItem,
} from "./OrderDetailPanel";

export type { OrderMenuLookupItem } from "./OrderDetailPanel";

interface ServerCartVersionResponse {
  cart?: {
    version?: number;
  };
  error?: string;
}

const FILTER_OPTIONS: {
  id: OrderStatusFilter;
  desktopLabel: string;
  mobileLabel: string;
}[] = [
  { id: "all", desktopLabel: "All Orders", mobileLabel: "All" },
  { id: "ongoing", desktopLabel: "Ongoing", mobileLabel: "Ongoing" },
  { id: "delivered", desktopLabel: "Delivered", mobileLabel: "Delivered" },
  { id: "cancelled", desktopLabel: "Cancelled", mobileLabel: "Cancelled" },
];

export function OrdersClient({
  menuItems = [],
}: {
  menuItems?: OrderMenuLookupItem[];
}) {
  const router = useRouter();
  const { customer, loading, authedFetch } = useCustomerAuth();
  const { cartVersion, refreshCart, openCart } = useCart();
  const toast = useToast();

  const [orders, setOrders] = useState<CustomerOrderSummary[]>([]);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<OrderStatusFilter>("all");
  const [query, setQuery] = useState("");
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  const [detailOrder, setDetailOrder] = useState<CustomerOrderSummary | null>(
    null
  );
  const [trackingMap, setTrackingMap] = useState<
    Record<string, OrderTrackingSnapshot>
  >({});
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [reordering, setReordering] = useState(false);

  const menuMap = useMemo(() => {
    const map = new Map<string, OrderMenuLookupItem>();
    for (const item of menuItems) {
      map.set(item.id, item);
    }
    return map;
  }, [menuItems]);

  // Redirect unauthenticated users to login
  useEffect(() => {
    if (!loading && !customer) {
      router.replace(buildAuthHref("/login", "/orders"));
    }
  }, [loading, customer, router]);

  // Sync mobile drill-down with browser Back button
  useEffect(() => {
    const syncFromUrl = () => {
      const params = new URLSearchParams(window.location.search);
      const id = params.get("order");
      if (id) {
        setSelectedOrderId(id);
        setMobileDetailOpen(true);
      } else {
        setMobileDetailOpen(false);
      }
    };
    syncFromUrl();
    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
  }, []);

  const loadOrders = useCallback(async () => {
    if (!customer) return;
    setFetching(true);
    setError(null);
    try {
      const res = await authedFetch("/customer/orders?limit=100");
      if (res.status === 401) {
        router.replace(
          buildAuthHref("/login", "/orders", { reason: "session-expired" })
        );
        return;
      }
      if (!res.ok) {
        setError("We could not load your orders right now. Please try again.");
        return;
      }
      const data = (await res.json()) as { orders?: CustomerOrderSummary[] };
      const list = Array.isArray(data.orders) ? data.orders : [];
      setOrders(list);
      setSelectedOrderId((prev) => {
        if (prev && list.some((o) => o.id === prev)) return prev;
        return list[0]?.id ?? null;
      });
    } catch {
      setError("Couldn't load your orders right now. Please try again.");
    } finally {
      setFetching(false);
    }
  }, [authedFetch, customer, router]);

  useEffect(() => {
    setOrders([]);
    setDetailOrder(null);
    setTrackingMap({});
    if (customer) {
      void loadOrders();
    }
  }, [customer?.id, loadOrders]);

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((order) => {
      const group = getOrderFilterGroup(order.status, trackingMap[order.id]);
      if (filter !== "all" && group !== filter) return false;
      if (!q) return true;
      if (order.id.toLowerCase().includes(q)) return true;
      if (order.branchName?.toLowerCase().includes(q)) return true;
      return (order.lines ?? []).some((l) => l.name.toLowerCase().includes(q));
    });
  }, [orders, filter, query, trackingMap]);

  // Keep selectedOrderId valid within filtered list on desktop
  const activeOrder = useMemo(() => {
    if (!selectedOrderId) return filteredOrders[0] ?? null;
    const matchInAll = orders.find((o) => o.id === selectedOrderId);
    const matchInFiltered = filteredOrders.find((o) => o.id === selectedOrderId);
    if (matchInFiltered) return matchInFiltered;
    return filteredOrders[0] ?? matchInAll ?? null;
  }, [filteredOrders, orders, selectedOrderId]);

  const activeOrderId = activeOrder?.id ?? null;
  const activeOrderSummaryStatus = activeOrder?.status ?? null;

  // Fetch full order detail + live tracking for the currently selected order
  useEffect(() => {
    if (!customer || !activeOrderId) return;
    let cancelled = false;
    let pollId: number | null = null;
    let errorCount = 0;
    let isTerminal = isTerminalStatus(
      activeOrderSummaryStatus,
      trackingMap[activeOrderId]
    );
    let lastStatus = activeOrderSummaryStatus;
    let lastTracking: OrderTrackingSnapshot | null =
      trackingMap[activeOrderId] ?? null;
    let lastFetchAt = 0;
    let activeController: AbortController | null = null;

    const stopPolling = () => {
      if (pollId !== null) {
        window.clearTimeout(pollId);
        pollId = null;
      }
    };

    const scheduleNext = () => {
      stopPolling();
      if (cancelled || isTerminal || document.visibilityState !== "visible") {
        return;
      }
      const delayMs = resolveOrderPollDelayMs({
        status: lastStatus,
        tracking: lastTracking,
        errorCount,
      });
      if (delayMs === null) return;
      pollId = window.setTimeout(() => {
        void loadDetail(false);
      }, delayMs);
    };

    const loadDetail = async (isInitial: boolean) => {
      stopPolling();
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;
      lastFetchAt = Date.now();
      if (isInitial) setLoadingDetail(true);
      try {
        const [ordRes, trkRes] = await Promise.all([
          authedFetch(`/orders/${encodeURIComponent(activeOrderId)}`, {
            signal: controller.signal,
          }),
          authedFetch(`/orders/${encodeURIComponent(activeOrderId)}/tracking`, {
            signal: controller.signal,
          }),
        ]);
        if (controller.signal.aborted || cancelled) return;

        let fetchedOrder: CustomerOrderSummary | null = null;
        let fetchedTracking: OrderTrackingSnapshot | null = null;
        let anyOk = false;

        if (ordRes.ok) {
          anyOk = true;
          const data = (await ordRes.json()) as { order?: CustomerOrderSummary };
          if (data.order) {
            fetchedOrder = data.order;
            lastStatus = data.order.status;
            setDetailOrder(data.order);
            setOrders((prev) =>
              prev.map((o) => (o.id === data.order!.id ? { ...o, ...data.order } : o))
            );
          }
        }
        if (trkRes.ok) {
          anyOk = true;
          const data = (await trkRes.json()) as {
            tracking?: OrderTrackingSnapshot;
          };
          if (data.tracking) {
            fetchedTracking = data.tracking;
            lastTracking = data.tracking;
            setTrackingMap((prev) => ({
              ...prev,
              [activeOrderId]: data.tracking!,
            }));
          }
        }
        if (!anyOk) {
          errorCount += 1;
        } else {
          errorCount = 0;
        }
        isTerminal = isTerminalStatus(
          fetchedOrder?.status ?? lastStatus,
          fetchedTracking ?? lastTracking
        );
      } catch (err) {
        if (controller.signal.aborted || cancelled) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        errorCount += 1;
      } finally {
        if (activeController === controller) {
          activeController = null;
        }
        if (!cancelled) {
          if (isInitial) setLoadingDetail(false);
          scheduleNext();
        }
      }
    };

    const handleWake = () => {
      if (cancelled || isTerminal) return;
      if (document.visibilityState !== "visible") {
        stopPolling();
        return;
      }
      if (Date.now() - lastFetchAt < 1_500) {
        scheduleNext();
        return;
      }
      void loadDetail(false);
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        handleWake();
      } else {
        stopPolling();
      }
    };

    void loadDetail(true);
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleWake);
    window.addEventListener("online", handleWake);

    return () => {
      cancelled = true;
      stopPolling();
      activeController?.abort();
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleWake);
      window.removeEventListener("online", handleWake);
    };
    // Intentionally keyed by customer + selected order id
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer?.id, activeOrderId, authedFetch]);

  const handleSelectOrder = useCallback((orderId: string, openOnMobile: boolean) => {
    setSelectedOrderId(orderId);
    if (openOnMobile) {
      setMobileDetailOpen(true);
      const url = new URL(window.location.href);
      url.searchParams.set("order", orderId);
      window.history.pushState({ order: orderId }, "", url.toString());
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, []);

  const handleBackToList = useCallback(() => {
    setMobileDetailOpen(false);
    const url = new URL(window.location.href);
    url.searchParams.delete("order");
    window.history.pushState({}, "", url.toString());
  }, []);

  const handleReorder = useCallback(
    async (order: CustomerOrderSummary) => {
      const lines = order.lines ?? [];
      if (lines.length === 0) return;

      setReordering(true);
      let version = cartVersion;
      let addedCount = 0;
      const unavailableNames: string[] = [];

      try {
        for (const line of lines) {
          const menuItem = menuMap.get(line.productId);
          if (menuMap.size > 0 && (!menuItem || menuItem.available === false)) {
            unavailableNames.push(line.name);
            continue;
          }
          const qty = Math.max(1, Math.min(50, Math.round(line.quantity || 1)));
          const mult = line.packMultiplier ?? 1;
          const res = await authedFetch("/customer/cart/items", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              productId: line.productId,
              quantity: qty,
              packMultiplier: mult,
              ...(line.variantId != null ? { variantId: line.variantId } : {}),
              expectedVersion: version,
            }),
          });
          if (!res.ok) {
            unavailableNames.push(line.name);
            continue;
          }
          const payload = (await res.json()) as ServerCartVersionResponse;
          if (typeof payload.cart?.version === "number") {
            version = payload.cart.version;
          }
          addedCount += 1;
        }

        await refreshCart();
        if (addedCount > 0) {
          toast.success(
            unavailableNames.length > 0
              ? `Added ${addedCount} item${addedCount === 1 ? "" : "s"} to your bag. ${unavailableNames.length} unavailable right now.`
              : `Added ${addedCount} item${addedCount === 1 ? "" : "s"} to your bag.`
          );
          openCart();
        } else {
          toast.error("Those items are currently unavailable to reorder.");
        }
      } catch {
        toast.error("Could not reorder right now. Please try again.");
      } finally {
        setReordering(false);
      }
    },
    [authedFetch, cartVersion, menuMap, openCart, refreshCart, toast]
  );

  const resolvedDetailOrder = useMemo(() => {
    if (!activeOrder) return null;
    if (detailOrder && detailOrder.id === activeOrder.id) {
      return { ...activeOrder, ...detailOrder };
    }
    return activeOrder;
  }, [activeOrder, detailOrder]);

  if (loading || !customer) {
    return <OrdersPageSkeleton />;
  }

  return (
    <div className="min-h-[80vh] bg-[#FFF9F3] pb-28 md:pb-14">
      {/* Mobile Header */}
      <div className="flex items-center justify-between border-b border-[#EFE3D7] bg-[#FFF9F3] px-4 py-3 md:hidden">
        <div className="flex items-center gap-2.5">
          {mobileDetailOpen ? (
            <button
              type="button"
              onClick={handleBackToList}
              aria-label="Back to orders list"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#241309] transition hover:bg-[#F7E8DA]"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : (
            <Link
              href="/"
              aria-label="Back to home"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#241309] transition hover:bg-[#F7E8DA]"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </Link>
          )}
          <h1 className="font-serif text-xl font-bold text-[#241309]">
            My Orders
          </h1>
        </div>
        <button
          type="button"
          onClick={() => void loadOrders()}
          disabled={fetching}
          aria-label="Refresh orders"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E7D6C7] bg-white text-[#241309] transition hover:border-saffron hover:text-saffron disabled:opacity-60"
        >
          <RefreshCw
            className={`h-4 w-4 ${fetching ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
        </button>
      </div>

      {/* Tablet & Desktop Hero Banner */}
      <section className="relative hidden overflow-hidden bg-[linear-gradient(90deg,#9A3312_0%,#9A3312_42%,#B54B19_100%)] text-white md:block">
        <div className="relative mx-auto flex min-h-[205px] max-w-[1440px] items-center justify-between px-6 lg:min-h-[235px] lg:px-10">
          {/* Uncropped right-aligned hero illustration with seamless left dissolve */}
          <div className="pointer-events-none absolute inset-y-0 right-0 flex w-full justify-end">
            <Image
              src="/images/orders/orders-hero-banner.webp"
              alt="MFC takeaway bag and order checklist"
              width={1344}
              height={756}
              priority
              sizes="(max-width: 767px) 0vw, 1440px"
              style={{
                WebkitMaskImage:
                  "linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.45) 14%, black 34%, black 100%)",
                maskImage:
                  "linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.45) 14%, black 34%, black 100%)",
              }}
              className="h-full w-auto max-w-none select-none object-contain object-right"
            />
          </div>
          {/* Soft left scrim to keep heading crisp */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,#9A3312_0%,rgba(154,51,18,0.88)_36%,rgba(154,51,18,0)_62%)]"
          />

          <div className="relative z-10 max-w-lg py-8">
            <h1 className="font-serif text-[clamp(2rem,1.25rem+1.8vw,2.9rem)] font-bold leading-tight tracking-[-0.015em] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.22)]">
              My Orders
            </h1>
            <p className="mt-2 text-[15px] leading-relaxed text-[#FBE8D6] lg:text-base">
              Track your orders, view past orders and order your favourites again.
            </p>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1440px] px-4 pt-5 sm:px-6 lg:px-10 lg:pt-7">
        {/* Filter Pills + Optional Search (hidden on mobile when drilled into an order) */}
        <div
          className={`${mobileDetailOpen ? "hidden lg:flex" : "flex"} flex-col gap-3 sm:flex-row sm:items-center sm:justify-between`}
        >
          <div
            role="group"
            aria-label="Filter orders by status"
            className="no-scrollbar flex flex-nowrap gap-2 overflow-x-auto overscroll-x-contain pb-1 sm:pb-0"
          >
            {FILTER_OPTIONS.map((item) => {
              const active = filter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  aria-pressed={active}
                  className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-full px-4 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-saffron sm:px-5 sm:text-[13px] ${
                    active
                      ? "bg-saffron text-white shadow-xs md:bg-[#FCEEE1] md:text-[#241309] md:ring-1 md:ring-[#ECC9AA]"
                      : "border border-[#E7D8C9] bg-white text-[#4A3B33] hover:border-saffron/60 hover:text-[#241309]"
                  }`}
                >
                  <span className="sm:hidden">{item.mobileLabel}</span>
                  <span className="hidden sm:inline">{item.desktopLabel}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5">
            {orders.length > 0 && (
              <label className="relative flex w-full items-center sm:w-64">
                <Search
                  className="pointer-events-none absolute left-3 h-4 w-4 text-saffron"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search order ID or dish..."
                  aria-label="Search orders"
                  className="h-10 w-full rounded-full border border-[#E7D8C9] bg-white pl-9 pr-4 text-xs font-medium text-[#241309] placeholder:text-[#7A685B] outline-none transition focus:border-saffron"
                />
              </label>
            )}
            <button
              type="button"
              onClick={() => void loadOrders()}
              disabled={fetching}
              className="hidden min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border border-[#E7D8C9] bg-white px-4 text-xs font-bold text-[#241309] transition hover:border-saffron hover:text-saffron disabled:opacity-60 md:inline-flex"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${fetching ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              Refresh
            </button>
          </div>
        </div>

        {/* Main Content States */}
        <div className="mt-5">
          {error ? (
            <div
              role="alert"
              className="flex flex-col items-center rounded-3xl border border-[#F3C8CD] bg-white px-6 py-14 text-center"
            >
              <AlertCircle className="h-8 w-8 text-error" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-[#241309]">
                {error}
              </p>
              <button
                type="button"
                onClick={() => void loadOrders()}
                className="mt-4 inline-flex min-h-[42px] items-center rounded-full bg-saffron px-6 text-xs font-bold text-white hover:bg-saffron-deep"
              >
                Try Again
              </button>
            </div>
          ) : fetching && orders.length === 0 ? (
            <div
              className="grid gap-5 lg:grid-cols-[minmax(340px,410px)_1fr]"
              aria-busy="true"
              aria-label="Loading orders"
            >
              <div className="space-y-3">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-24 animate-pulse rounded-2xl border border-[#EFE3D7] bg-white/80"
                  />
                ))}
              </div>
              <div className="hidden h-[440px] animate-pulse rounded-3xl border border-[#EFE3D7] bg-white/80 lg:block" />
            </div>
          ) : orders.length === 0 ? (
            <EmptyState
              variant="orders"
              title="No Orders Yet"
              description="You haven't placed any orders with MFC. Explore our menu and order your favourites."
              actionLabel="Browse Menu"
              actionHref="/menu"
              actionVariant="primary"
            />
          ) : (
            <div className="grid gap-6 lg:grid-cols-[minmax(340px,410px)_1fr] lg:items-start">
              {/* Left Column: Order Cards + Order Again Promo */}
              <div
                className={`${mobileDetailOpen ? "hidden lg:block" : "block"} space-y-5`}
              >
                {filteredOrders.length === 0 ? (
                  <EmptyState
                    variant="results"
                    title="No Orders Match"
                    description="Try clearing your search or choosing another status filter."
                    actionLabel="Browse Menu"
                    actionHref="/menu"
                    actionVariant="outline"
                  />
                ) : (
                  <ul className="space-y-3" aria-label="Your orders">
                    {filteredOrders.map((order) => {
                      const isSelected = activeOrder?.id === order.id;
                      const firstLine = order.lines?.[0];
                      const firstMenuItem = firstLine
                        ? menuMap.get(firstLine.productId)
                        : undefined;
                      const total = order.payableTotalInr ?? order.knownSubtotal;
                      const dateLabel = formatOrderDateTime(order.createdAt);
                      const statusCode = getDisplayStatusCode(
                        order,
                        trackingMap[order.id]
                      );

                      return (
                        <li key={order.id}>
                          <button
                            type="button"
                            onClick={() => {
                              const isMobileViewport =
                                window.matchMedia("(max-width: 1023px)").matches;
                              handleSelectOrder(order.id, isMobileViewport);
                            }}
                            aria-current={isSelected ? "true" : undefined}
                            className={`group flex w-full items-center gap-2.5 rounded-2xl border bg-white p-3 text-left transition focus-visible:outline-2 focus-visible:outline-saffron min-[400px]:gap-3.5 sm:p-4 ${
                              isSelected
                                ? "border-saffron bg-[#FFFDFA] ring-1 ring-saffron/25 shadow-[0_8px_22px_rgba(234,88,12,0.08)]"
                                : "border-[#EFE3D7] hover:border-saffron/55 shadow-[0_4px_14px_rgba(36,19,9,0.04)]"
                            }`}
                          >
                            <OrderDishThumbnail
                              item={firstMenuItem}
                              alt={firstLine?.name || `Order ${order.id}`}
                              sizeClass="h-12 w-12 min-[400px]:h-14 min-[400px]:w-14 sm:h-[60px] sm:w-[60px]"
                            />

                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="truncate text-[14px] font-bold text-[#241309] tabular-nums min-[400px]:text-[14.5px]">
                                  {formatOrderDisplayId(order.id)}
                                </span>
                                <span className="shrink-0 text-[14.5px] font-extrabold text-[#241309] tabular-nums min-[400px]:text-[15px]">
                                  {total > 0 || !order.hasUnlistedRates
                                    ? `₹${total}${order.hasUnlistedRates ? "+" : ""}`
                                    : "In-store"}
                                </span>
                              </div>

                              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                                <span className="truncate text-[11px] text-[#6E5C50] min-[400px]:text-[11.5px]">
                                  {dateLabel}
                                </span>
                                <OrderStatusPill
                                  code={statusCode}
                                  fulfillment={order.fulfillment}
                                />
                              </div>
                            </div>

                            <ChevronRight
                              className={`h-4 w-4 shrink-0 transition ${
                                isSelected
                                  ? "text-saffron"
                                  : "text-[#B69F8C] group-hover:text-saffron"
                              }`}
                              aria-hidden="true"
                            />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {/* Order Again Promo Card (exact warm #FCEEE1 match with uncropped noodle bowl) */}
                <div className="flex items-center justify-between gap-3 overflow-hidden rounded-3xl border border-[#F3DFCA] bg-[#FCEEE1] p-5 shadow-[0_6px_20px_rgba(36,19,9,0.04)]">
                  <div className="min-w-0 flex-1">
                    <h2 className="font-serif text-[22px] font-bold leading-tight text-[#241309]">
                      Order Again
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#5A4A40] sm:text-[13px]">
                      Your previous favourites are just a click away.
                    </p>
                    <Link
                      href="/menu"
                      className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-saffron px-5 text-xs font-bold text-white transition hover:bg-saffron-deep focus-visible:outline-2 focus-visible:outline-saffron"
                    >
                      <span>Browse Menu</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                  <div className="relative h-28 w-28 shrink-0 sm:h-32 sm:w-32">
                    <Image
                      src="/images/orders/order-again-noodles.webp"
                      alt="Terracotta bowl of steaming Hakka noodles"
                      width={480}
                      height={480}
                      sizes="128px"
                      className="h-full w-full select-none object-contain"
                    />
                  </div>
                </div>
              </div>

              {/* Right Column: Sticky Order Detail on desktop; drill-down view on mobile */}
              {resolvedDetailOrder && (
                <>
                  {/* Desktop detail view */}
                  <div className="hidden lg:sticky lg:top-24 lg:block">
                    <OrderDetailPanel
                      order={resolvedDetailOrder}
                      tracking={trackingMap[resolvedDetailOrder.id] ?? null}
                      loadingDetail={loadingDetail}
                      menuMap={menuMap}
                      reordering={reordering}
                      onReorder={(o) => void handleReorder(o)}
                    />
                  </div>

                  {/* Mobile drill-down detail view */}
                  {mobileDetailOpen && (
                    <div className="lg:hidden">
                      <OrderDetailPanel
                        order={resolvedDetailOrder}
                        tracking={trackingMap[resolvedDetailOrder.id] ?? null}
                        loadingDetail={loadingDetail}
                        menuMap={menuMap}
                        reordering={reordering}
                        onReorder={(o) => void handleReorder(o)}
                        showBackButton
                        onBack={handleBackToList}
                        isMobileMode
                      />
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
