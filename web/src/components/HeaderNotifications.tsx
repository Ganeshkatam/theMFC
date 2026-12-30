"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AlertCircle, ArrowRight, Bell, CheckCheck, RefreshCw } from "lucide-react";
import { useCustomerAuth } from "@/components/CustomerAuthContext";
import { EmptyState } from "@/components/feedback/EmptyState";
import { useToast } from "@/components/feedback/ToastProvider";
import { formatAccountDateTime } from "@/lib/accountCore";
import { WEB_CACHE_TTLS } from "@/lib/cacheConfig";
import {
  clearTtlCachePrefix,
  getTtlCacheEntry,
  loadWithTtlCache,
  setTtlCacheEntry,
} from "@/lib/ttlCache";

interface HeaderNotification {
  id: string;
  orderId: string | null;
  type: string;
  subject: string | null;
  body: string;
  readAt: string | null;
  createdAt: string;
}

const NOTIFICATIONS_CACHE_PREFIX = "notifications:";

export function HeaderNotifications({ isElevated }: { isElevated: boolean }) {
  const pathname = usePathname();
  const toast = useToast();
  const { customer, csrfToken, authedFetch } = useCustomerAuth();

  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<HeaderNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const cacheKey = customer ? `${NOTIFICATIONS_CACHE_PREFIX}${customer.id}` : null;

  const fetchNotifications = useCallback(
    async ({ force = false }: { force?: boolean } = {}) => {
      if (!customer || !cacheKey) return;
      const existing = !force
        ? getTtlCacheEntry<HeaderNotification[]>(cacheKey)
        : null;
      if (existing) {
        setItems(existing.value);
        setLoadError(null);
        return;
      }

      setLoading(true);
      setLoadError(null);
      try {
        const result = await loadWithTtlCache<HeaderNotification[]>({
          key: cacheKey,
          ttlMs: WEB_CACHE_TTLS.notificationsTtlMs,
          force,
          fetcher: async () => {
            const res = await authedFetch("/customer/notifications?limit=20");
            if (!res.ok) {
              throw new Error("NOTIFICATIONS_FETCH_FAILED");
            }
            const data = (await res.json()) as { notifications?: HeaderNotification[] };
            return Array.isArray(data.notifications) ? data.notifications : [];
          },
        });
        setItems(result.value);
      } catch {
        setLoadError("We couldn't load your notifications right now.");
      } finally {
        setLoading(false);
      }
    },
    [authedFetch, cacheKey, customer]
  );

  // Hydrate badge strictly from unexpired cache (zero eager network call on mount)
  useEffect(() => {
    setLoadError(null);
    setOpen(false);
    if (!customer?.id) {
      clearTtlCachePrefix(NOTIFICATIONS_CACHE_PREFIX);
      setItems([]);
      return;
    }
    const cached = getTtlCacheEntry<HeaderNotification[]>(
      `${NOTIFICATIONS_CACHE_PREFIX}${customer.id}`
    );
    setItems(cached ? cached.value : []);
  }, [customer?.id]);

  // Close popover on route navigation
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Close on Escape / outside click
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  const unreadItems = useMemo(() => items.filter((n) => !n.readAt), [items]);
  const unreadCount = unreadItems.length;
  const visibleItems = useMemo(() => items.slice(0, 6), [items]);

  if (!customer) return null;

  const handleToggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        void fetchNotifications({ force: false });
      }
      return next;
    });
  };

  const handleMarkRead = async (id: string) => {
    if (!csrfToken) return;
    try {
      const res = await authedFetch(
        `/customer/notifications/${encodeURIComponent(id)}/read`,
        { method: "POST" }
      );
      if (res.ok) {
        const nowIso = new Date().toISOString();
        setItems((prev) => {
          const next = prev.map((n) =>
            n.id === id ? { ...n, readAt: n.readAt || nowIso } : n
          );
          if (cacheKey) {
            setTtlCacheEntry(cacheKey, next, WEB_CACHE_TTLS.notificationsTtlMs);
          }
          return next;
        });
      }
    } catch {
      toast.error("Couldn't update notification.");
    }
  };

  const handleMarkAllRead = async () => {
    if (!csrfToken || unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    try {
      const results = await Promise.allSettled(
        unreadItems.map((n) =>
          authedFetch(`/customer/notifications/${encodeURIComponent(n.id)}/read`, {
            method: "POST",
          })
        )
      );
      const readIds = new Set<string>();
      results.forEach((r, idx) => {
        if (r.status === "fulfilled" && r.value.ok) {
          readIds.add(unreadItems[idx].id);
        }
      });
      if (readIds.size > 0) {
        const nowIso = new Date().toISOString();
        setItems((prev) => {
          const next = prev.map((n) =>
            readIds.has(n.id) ? { ...n, readAt: n.readAt || nowIso } : n
          );
          if (cacheKey) {
            setTtlCacheEntry(cacheKey, next, WEB_CACHE_TTLS.notificationsTtlMs);
          }
          return next;
        });
        toast.success(
          readIds.size === unreadCount
            ? "All notifications marked as read."
            : `Marked ${readIds.size} notification${readIds.size === 1 ? "" : "s"} as read.`
        );
      } else {
        toast.error("Couldn't mark notifications as read right now.");
      }
    } finally {
      setMarkingAll(false);
    }
  };

  const badgeText = unreadCount > 99 ? "99+" : String(unreadCount);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls="mfc-header-notifications-panel"
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : "Notifications"
        }
        title="Notifications"
        className={`relative inline-flex h-10 w-10 items-center justify-center rounded-full border transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] ${
          open
            ? "border-[#EA580C] bg-[#FFF1E1] text-[#C2410C]"
            : isElevated
              ? "border-[#DFD3C8] bg-white text-[#2D160B] hover:border-[#EA580C] hover:text-[#EA580C]"
              : "border-[#D8C3B0] bg-white/80 text-[#2D160B] hover:border-[#EA580C] hover:text-[#EA580C] lg:border-white/55 lg:bg-transparent lg:text-white lg:hover:border-white lg:hover:bg-white/15 lg:hover:text-white"
        }`}
      >
        <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-[20px] min-w-[20px] items-center justify-center rounded-full bg-[#EA580C] px-1 text-[10px] font-bold leading-none text-white tabular-nums shadow-xs">
            {badgeText}
          </span>
        )}
      </button>

      {open && (
        <div
          id="mfc-header-notifications-panel"
          role="dialog"
          aria-label="Notifications"
          className="fixed inset-x-3 top-[78px] z-50 overflow-hidden rounded-2xl border border-[#EEDEC9] bg-[#FFFCF8] text-[#241309] shadow-[0_18px_48px_rgba(36,19,9,0.18)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2.5 sm:w-[376px]"
        >
          {/* Panel Header */}
          <div className="flex items-center justify-between gap-2 border-b border-[#EFE1D2] bg-[#FCF6EA]/80 px-4 py-3">
            <div className="flex items-center gap-2">
              <h2 className="font-serif text-[17px] font-bold text-[#241309]">
                Notifications
              </h2>
              {unreadCount > 0 && (
                <span className="rounded-full bg-[#FDE4CE] px-2 py-0.5 text-[11px] font-bold text-[#C2410C] tabular-nums">
                  {unreadCount} new
                </span>
              )}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={loading}
                onClick={() => void fetchNotifications({ force: true })}
                aria-label="Refresh notifications"
                title="Refresh notifications"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#6B4A32] transition hover:bg-[#FCE8D5] hover:text-[#C2410C] disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
              </button>
              {unreadCount > 0 && csrfToken && (
                <button
                  type="button"
                  disabled={markingAll}
                  onClick={() => void handleMarkAllRead()}
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-full px-2.5 text-[11px] font-bold text-[#C2410C] transition hover:bg-[#FCE8D5] disabled:opacity-50"
                >
                  <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {markingAll ? "Marking…" : "Mark all read"}
                </button>
              )}
            </div>
          </div>

          {/* Panel Body */}
          <div className="max-h-[min(62vh,400px)] overflow-y-auto overscroll-contain">
            {loading && items.length === 0 ? (
              <div className="space-y-2.5 p-4" aria-busy="true" aria-label="Loading notifications">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-16 animate-pulse rounded-xl bg-[#F3E6D6] motion-reduce:animate-none"
                  />
                ))}
              </div>
            ) : loadError && items.length === 0 ? (
              <div className="p-6 text-center">
                <AlertCircle
                  className="mx-auto h-6 w-6 text-[#B91C1C]"
                  aria-hidden="true"
                />
                <p className="mt-2 text-xs font-medium text-[#7F1D1D]">{loadError}</p>
                <button
                  type="button"
                  onClick={() => void fetchNotifications({ force: true })}
                  className="mt-3 inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#E5B4BA] bg-white px-4 text-xs font-bold text-[#991B1B] hover:bg-[#FCECED]"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry
                </button>
              </div>
            ) : visibleItems.length === 0 ? (
              <EmptyState
                variant="notifications"
                compact
                flat
                title="No Notifications"
                description="You're all caught up! We'll notify you about your orders, reservations and special offers."
              />
            ) : (
              <ul className="divide-y divide-[#F2E5D6]">
                {visibleItems.map((n) => {
                  const isUnread = !n.readAt;
                  return (
                    <li
                      key={n.id}
                      className={`px-4 py-3 transition ${
                        isUnread ? "bg-[#FFF5E8]/85" : "bg-[#FFFCF8]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            {isUnread && (
                              <span
                                aria-label="Unread"
                                className="h-2 w-2 shrink-0 rounded-full bg-[#EA580C]"
                              />
                            )}
                            <p className="truncate text-[13px] font-bold text-[#241309]">
                              {n.subject || n.type.replaceAll("_", " ")}
                            </p>
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[#4E433A]">
                            {n.body}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#6E6055]">
                            <span>{formatAccountDateTime(n.createdAt)}</span>
                            {n.orderId && (
                              <Link
                                href={`/orders/${encodeURIComponent(n.orderId)}`}
                                onClick={() => {
                                  if (isUnread) void handleMarkRead(n.id);
                                  setOpen(false);
                                }}
                                className="font-bold text-[#C2410C] hover:underline"
                              >
                                View order
                              </Link>
                            )}
                          </div>
                        </div>
                        {isUnread && csrfToken && (
                          <button
                            type="button"
                            onClick={() => void handleMarkRead(n.id)}
                            className="shrink-0 rounded-full px-2 py-1 text-[11px] font-bold text-[#C2410C] hover:bg-[#FCE8D5]"
                          >
                            Read
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Panel Footer */}
          <div className="border-t border-[#EFE1D2] bg-[#FCF6EA]/60 px-4 py-2.5">
            <Link
              href="/account?tab=notifications"
              onClick={() => setOpen(false)}
              className="flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-full text-xs font-bold text-[#C2410C] transition hover:bg-[#FCE8D5]"
            >
              <span>Notification settings</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
