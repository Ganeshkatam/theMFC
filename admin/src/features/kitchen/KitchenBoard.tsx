"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BellRing,
  Bike,
  Check,
  ChefHat,
  ClipboardCheck,
  Clock,
  Copy,
  Eye,
  Flame,
  History,
  ListFilter,
  MapPin,
  MoreHorizontal,
  Play,
  RefreshCw,
  Search,
  ShoppingBag,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import { CustomSelect } from "@/components/ui/CustomSelect";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
} from "@/components/ui/SurfaceCard";
import { apiFetch } from "@/lib/api";
import { resolveAdminAccess } from "@/lib/authz";
import {
  formatBranchScopeSubtitle,
  getBranchLabel,
  mergeBranchResults,
  resolveTargetBranchIds,
} from "@/lib/branchScope";

export type KitchenStatusFilter = "ALL" | "QUEUED" | "IN_PREPARATION" | "READY";

interface KitchenTicketItem {
  id?: number;
  productId: string;
  name: string;
  quantity: number;
  unit: string;
  note?: string | null;
}

interface KitchenTicket {
  id: string;
  orderId: string;
  branchId: string;
  fulfillment: "pickup" | "delivery" | "dine_in";
  dineInSessionId: string | null;
  tableCode?: string | null;
  tableLabel?: string | null;
  status: "QUEUED" | "IN_PREPARATION" | "READY";
  priority: number;
  items: KitchenTicketItem[];
  createdAt: string;
  updatedAt: string;
}

interface KitchenTicketEvent {
  id: string;
  ticketId: string;
  branchId: string;
  actorEmail: string;
  actorRole: string;
  fromStatus: string | null;
  toStatus: string;
  note: string | null;
  createdAt: string;
}

function formatElapsedCompact(iso?: string | null, nowMs: number = Date.now()): string {
  if (!iso) return "—";
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return "—";
  const mins = Math.max(0, Math.floor((nowMs - ts) / 60_000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem === 0 ? `${hrs}h` : `${hrs}h ${rem}m`;
}

function formatRelativeAgo(iso?: string | null, nowMs: number = Date.now()): string {
  const compact = formatElapsedCompact(iso, nowMs);
  if (compact === "—" || compact === "Just now") return compact;
  return `${compact} ago`;
}

function elapsedMinutes(iso?: string | null, nowMs: number = Date.now()): number {
  if (!iso) return 0;
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 0;
  return Math.max(0, Math.floor((nowMs - ts) / 60_000));
}

export function KitchenBoard({
  mode = "kds",
  defaultFilter = "ALL",
  lockFilter = false,
  hideInlineFilters = false,
  title,
  subtitle,
}: {
  mode?: "kds" | "monitor" | "owner";
  defaultFilter?: KitchenStatusFilter;
  lockFilter?: boolean;
  hideInlineFilters?: boolean;
  title?: string;
  subtitle?: string;
}) {
  const { user, branches, selectedBranchId, setSelectedBranchId, setStatusMsg } =
    useAdmin();
  const access = useMemo(() => resolveAdminAccess(user), [user]);
  // Monitor mode ALWAYS stays read-only (Branch Manager cannot transition tickets).
  const canTransition = mode !== "monitor" && access.canTransitionKitchen;

  const targetBranchIds = useMemo(
    () => resolveTargetBranchIds(selectedBranchId, branches, access.allowedBranchIds),
    [selectedBranchId, branches, access.allowedBranchIds]
  );
  const isAllBranchesView = targetBranchIds.length > 1;
  const permittedBranches =
    access.allowedBranchIds === null
      ? branches
      : branches.filter((b) => access.allowedBranchIds!.includes(b.id));

  const [tickets, setTickets] = useState<KitchenTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [partialWarning, setPartialWarning] = useState("");
  const [busyTicketId, setBusyTicketId] = useState<string | null>(null);
  const [filter, setFilter] = useState<KitchenStatusFilter>(defaultFilter);
  const [search, setSearch] = useState("");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const menuHostRef = useRef<HTMLDivElement>(null);
  const hasLoadedRef = useRef(false);
  const inFlightRef = useRef(false);
  const scopeKey = targetBranchIds.join("|");

  useEffect(() => {
    setFilter(defaultFilter);
  }, [defaultFilter]);

  useEffect(() => {
    hasLoadedRef.current = false;
  }, [scopeKey]);

  const [historyTicket, setHistoryTicket] = useState<KitchenTicket | null>(null);
  const [historyEvents, setHistoryEvents] = useState<KitchenTicketEvent[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!openMenuId) return;
    const onClick = (e: MouseEvent) => {
      if (menuHostRef.current && !menuHostRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenuId(null);
    };
    window.addEventListener("mousedown", onClick);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [openMenuId]);

  const loadTickets = useCallback(
    async ({ silent = false }: { silent?: boolean } = {}) => {
      if (targetBranchIds.length === 0) {
        setTickets([]);
        setPartialWarning("");
        setLoading(false);
        return;
      }
      if (silent && inFlightRef.current) return;
      inFlightRef.current = true;
      const showSkeleton = !silent && !hasLoadedRef.current;
      if (showSkeleton) setLoading(true);
      else setRefreshing(true);
      if (!silent) {
        setError("");
        setPartialWarning("");
      }
      try {
        const settled = await Promise.allSettled(
          targetBranchIds.map(async (bId) => {
            const data = await apiFetch<{ tickets: KitchenTicket[] }>(
              `/admin/v1/branches/${encodeURIComponent(bId)}/kitchen/tickets`
            );
            return (data.tickets || []).map((t) => ({ ...t, branchId: t.branchId || bId }));
          })
        );
        const merged = mergeBranchResults(
          targetBranchIds,
          settled,
          "Failed to load kitchen queue."
        );
        if (merged.failedBranchIds.length === targetBranchIds.length) {
          if (!silent || !hasLoadedRef.current) {
            setTickets([]);
            setError(merged.firstError || "Failed to load kitchen queue.");
          }
        } else {
          const sorted = [...merged.items].sort((a, b) => {
            const rank = { QUEUED: 0, IN_PREPARATION: 1, READY: 2 } as const;
            const rDiff = (rank[a.status] ?? 3) - (rank[b.status] ?? 3);
            if (rDiff !== 0) return rDiff;
            if ((b.priority || 0) !== (a.priority || 0)) {
              return (b.priority || 0) - (a.priority || 0);
            }
            return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
          });
          setTickets(sorted);
          setError("");
          hasLoadedRef.current = true;
          if (merged.failedBranchIds.length > 0) {
            const names = merged.failedBranchIds
              .map((id) => getBranchLabel(branches, id))
              .join(", ");
            setPartialWarning(`Could not load tickets for: ${names}.`);
          } else {
            setPartialWarning("");
          }
        }
        setNowMs(Date.now());
      } catch (err) {
        if (!silent || !hasLoadedRef.current) {
          setError(err instanceof Error ? err.message : "Failed to load kitchen queue.");
        }
      } finally {
        inFlightRef.current = false;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [targetBranchIds, branches]
  );

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  useEffect(() => {
    if (!autoRefresh || targetBranchIds.length === 0) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadTickets({ silent: true });
    }, 10_000);
    return () => window.clearInterval(id);
  }, [autoRefresh, loadTickets, targetBranchIds]);

  const counts = useMemo(() => {
    let queued = 0;
    let inPrep = 0;
    let ready = 0;
    let delayed = 0;
    for (const t of tickets) {
      if (t.status === "QUEUED") {
        queued += 1;
        if (elapsedMinutes(t.createdAt, nowMs) >= 15) delayed += 1;
      } else if (t.status === "IN_PREPARATION") {
        inPrep += 1;
        if (elapsedMinutes(t.updatedAt, nowMs) >= 20) delayed += 1;
      } else if (t.status === "READY") {
        ready += 1;
      }
    }
    return { all: tickets.length, queued, inPrep, ready, delayed };
  }, [tickets, nowMs]);

  const visibleTickets = useMemo(() => {
    const activeFilter = lockFilter ? defaultFilter : filter;
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (activeFilter !== "ALL" && t.status !== activeFilter) return false;
      if (!q) return true;
      const inOrder = t.orderId.toLowerCase().includes(q) || t.id.toLowerCase().includes(q);
      const inItems = (t.items || []).some((it) => it.name.toLowerCase().includes(q));
      const inTable = (t.tableCode || "").toLowerCase().includes(q);
      return inOrder || inItems || inTable;
    });
  }, [tickets, filter, defaultFilter, lockFilter, search]);

  const advanceTicket = async (
    ticket: KitchenTicket,
    nextStatus: "IN_PREPARATION" | "READY"
  ) => {
    if (busyTicketId === ticket.id || !canTransition) return;
    const ticketBranchId = ticket.branchId;
    if (!ticketBranchId) {
      setStatusMsg("Unable to determine branch for this ticket.");
      return;
    }
    setBusyTicketId(ticket.id);
    try {
      const res = await apiFetch<{ ticket: KitchenTicket }>(
        `/admin/v1/branches/${encodeURIComponent(ticketBranchId)}/kitchen/tickets/${encodeURIComponent(ticket.id)}/transition`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus, expectedStatus: ticket.status }),
        }
      );
      setTickets((prev) =>
        prev.map((t) =>
          t.id === ticket.id
            ? { ...res.ticket, branchId: res.ticket.branchId || ticketBranchId }
            : t
        )
      );
      setNowMs(Date.now());
      setStatusMsg(
        `Ticket ${ticket.orderId} moved to ${nextStatus.replaceAll("_", " ")}.`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Unable to update ticket.");
      await loadTickets({ silent: true });
    } finally {
      setBusyTicketId(null);
    }
  };

  const openHistory = async (ticket: KitchenTicket) => {
    setOpenMenuId(null);
    setHistoryTicket(ticket);
    setHistoryEvents([]);
    setHistoryError("");
    setHistoryLoading(true);
    try {
      const res = await apiFetch<{ events: KitchenTicketEvent[] }>(
        `/admin/v1/branches/${encodeURIComponent(ticket.branchId)}/kitchen/tickets/${encodeURIComponent(ticket.id)}/events`
      );
      setHistoryEvents(res.events || []);
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : "Failed to load ticket history.");
    } finally {
      setHistoryLoading(false);
    }
  };

  const copyOrderId = async (orderId: string) => {
    setOpenMenuId(null);
    try {
      await navigator.clipboard.writeText(orderId);
      setStatusMsg(`Copied ${orderId}.`);
    } catch {
      setStatusMsg(orderId);
    }
  };

  const headingTitle =
    title ||
    (defaultFilter === "QUEUED"
      ? "Queued Tickets"
      : defaultFilter === "IN_PREPARATION"
      ? "In Preparation"
      : defaultFilter === "READY"
      ? "Ready for Dispatch"
      : "Kitchen Queue");

  const headingSubtitle =
    subtitle ||
    (mode === "monitor"
      ? "Live read-only kitchen monitor for your assigned branch."
      : "Prepare accepted tickets in sequence: QUEUED → IN PREPARATION → READY.");

  const isKds = mode === "kds";

  return (
    <div className="space-y-4">
      {/* Compact Header Strip */}
      <section
        className={`rounded-2xl border p-4 sm:p-5 ${
          isKds
            ? "border-[#2F3542] bg-[#1C1F26] text-white"
            : "border-border bg-white text-ink shadow-[0_2px_10px_rgba(28,31,38,0.03)]"
        }`}
      >
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                isKds ? "bg-brand/20 text-[#FF9B4A]" : "bg-brand-soft text-brand"
              }`}
            >
              {mode === "monitor" ? (
                <Eye className="h-5 w-5" aria-hidden={true} />
              ) : (
                <ChefHat className="h-5 w-5" aria-hidden={true} />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-extrabold tracking-tight sm:text-xl">
                  {headingTitle}
                </h1>
                {mode === "monitor" && (
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200/80">
                    Monitor Only
                  </span>
                )}
              </div>
              <p
                className={`mt-0.5 text-xs ${
                  isKds ? "text-white/70" : "text-muted"
                }`}
              >
                {headingSubtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {access.isOwner && (
              <CustomSelect
                ariaLabel="Filter kitchen queue by branch"
                value={selectedBranchId || "all"}
                onChange={(val) => setSelectedBranchId(val === "all" ? null : val)}
                icon={<MapPin className="h-3.5 w-3.5 text-brand" aria-hidden="true" />}
                triggerClassName="bg-white text-ink hover:bg-subtle py-2 text-xs shadow-xs"
                options={[
                  { value: "all", label: "All branches" },
                  ...permittedBranches.map((b) => ({
                    value: b.id,
                    label: b.shortName || b.name,
                  })),
                ]}
              />
            )}

            <button
              type="button"
              aria-pressed={autoRefresh}
              onClick={() => setAutoRefresh((prev) => !prev)}
              className={`inline-flex h-9 items-center gap-2 rounded-full border px-3 text-xs font-semibold transition ${
                isKds
                  ? "border-white/15 bg-white/10 text-white hover:bg-white/15"
                  : "border-border bg-white text-ink hover:bg-subtle"
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${
                  autoRefresh ? "bg-[#22C55E]" : "bg-[#94A3B8]"
                }`}
              />
              <span>{autoRefresh ? "Live (10s)" : "Paused"}</span>
            </button>

            <button
              type="button"
              aria-label="Refresh kitchen queue"
              onClick={() => void loadTickets({ silent: true })}
              className={`flex h-9 w-9 items-center justify-center rounded-full border transition ${
                isKds
                  ? "border-white/15 bg-white/10 text-white hover:bg-white/15"
                  : "border-border bg-white text-ink hover:bg-subtle"
              }`}
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? "animate-spin text-brand" : ""}`}
                aria-hidden={true}
              />
            </button>
          </div>
        </div>

        {/* Station Summary Counters */}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { label: "Queued", value: counts.queued, accent: isKds ? "text-white" : "text-ink" },
            { label: "In Prep", value: counts.inPrep, accent: isKds ? "text-[#FFB169]" : "text-brand" },
            { label: "Ready", value: counts.ready, accent: isKds ? "text-[#4ADE80]" : "text-success" },
            {
              label: "Aging (15m+)",
              value: counts.delayed,
              accent:
                counts.delayed > 0
                  ? isKds
                    ? "text-[#F87171]"
                    : "text-error"
                  : isKds
                  ? "text-white/70"
                  : "text-muted",
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className={`rounded-xl border px-3 py-2 ${
                isKds
                  ? "border-white/10 bg-white/5"
                  : "border-border/80 bg-page"
              }`}
            >
              <p className={`text-[10px] font-bold uppercase tracking-[0.1em] ${isKds ? "text-white/60" : "text-muted"}`}>
                {stat.label}
              </p>
              <p className={`mt-0.5 text-xl font-extrabold tabular-nums ${stat.accent}`}>
                {stat.value}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Filter Bar (shown when not locked to a dedicated station route) + Search */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {!lockFilter && !hideInlineFilters ? (
          <div
            role="group"
            aria-label="Filter tickets by stage"
            className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar"
          >
            {(
              [
                { id: "ALL", label: `All (${counts.all})`, icon: ListFilter },
                { id: "QUEUED", label: `Queued (${counts.queued})`, icon: Clock },
                { id: "IN_PREPARATION", label: `Preparing (${counts.inPrep})`, icon: Flame },
                { id: "READY", label: `Ready (${counts.ready})`, icon: BellRing },
              ] as const
            ).map((pill) => {
              const Icon = pill.icon;
              const active = filter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(pill.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-semibold transition ${
                    active
                      ? "border-transparent bg-brand text-white shadow-xs"
                      : "border-border bg-white text-ink hover:border-brand/40 hover:text-brand"
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${active ? "text-white" : "text-muted"}`} aria-hidden={true} />
                  <span>{pill.label}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-xs font-medium text-muted">
            {formatBranchScopeSubtitle(branches, targetBranchIds)}
            {!canTransition && " · Read-only monitor"}
          </p>
        )}

        <div className="flex h-10 w-full items-center rounded-full border border-border bg-white px-3.5 shadow-xs focus-within:border-brand/60 lg:w-72">
          <Search className="mr-2 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order ID, dish, table…"
            aria-label="Search kitchen tickets"
            className="w-full bg-transparent text-xs text-ink outline-none placeholder:text-muted/80"
          />
        </div>
      </div>

      {!lockFilter && !hideInlineFilters && (
        <p className="text-[11px] font-medium text-muted">
          {formatBranchScopeSubtitle(branches, targetBranchIds)}
          {!canTransition && " · Read-only monitor (kitchen staff or owner can transition tickets)"}
        </p>
      )}

      {partialWarning && (
        <div className="rounded-xl border border-[#F3D9B1] bg-[#FDF3E7] px-3.5 py-2 text-xs font-medium text-[#9E5705]">
          {partialWarning}
        </div>
      )}

      {/* KDS Card Grid on desktop/tablet, compact stack on phone */}
      <div ref={menuHostRef}>
        {loading ? (
          <div className="rounded-2xl border border-border bg-white p-5">
            <DashboardSkeleton lines={5} />
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-border bg-white p-5">
            <DashboardErrorState message={error} onRetry={() => void loadTickets()} />
          </div>
        ) : visibleTickets.length === 0 ? (
          <div className="rounded-2xl border border-border bg-white p-5">
            <DashboardEmptyState
              title={tickets.length === 0 ? "Kitchen queue is clear" : "No tickets in this lane"}
              description={
                tickets.length === 0
                  ? "Accepted orders automatically generate kitchen tickets here."
                  : "Try clearing search or checking another station lane."
              }
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {visibleTickets.map((t) => {
              const isQueued = t.status === "QUEUED";
              const isInPrep = t.status === "IN_PREPARATION";
              const isReady = t.status === "READY";
              const busy = busyTicketId === t.id;
              const ageMins = elapsedMinutes(isInPrep ? t.updatedAt : t.createdAt, nowMs);
              const isUrgent = (isQueued && ageMins >= 15) || (isInPrep && ageMins >= 20);

              const cardSurface = isReady
                ? "border-[#CBE7D4] bg-[#F2FBF4]"
                : isInPrep
                ? isUrgent
                  ? "border-error/50 bg-[#FFF5F5]"
                  : "border-[#F7D7B7] bg-[#FFF8F1]"
                : isUrgent
                ? "border-amber-400 bg-amber-50/40"
                : "border-border bg-white";

              const topStripe = isReady
                ? "bg-[#22A35A]"
                : isInPrep
                ? isUrgent
                  ? "bg-error"
                  : "bg-[#F59E0B]"
                : isUrgent
                ? "bg-amber-500"
                : "bg-[#CBD5E1]";

              const statusPill = isReady
                ? "bg-[#DDF3E4] text-[#14663B]"
                : isInPrep
                ? "bg-[#FDE5C8] text-[#B45309]"
                : "bg-[#ECEFF3] text-[#475569]";

              const fulfillmentLabel =
                t.fulfillment === "dine_in"
                  ? t.tableCode
                    ? `Dine-In · ${t.tableCode}`
                    : "Dine-In"
                  : t.fulfillment === "pickup"
                  ? "Pickup"
                  : "Delivery";

              return (
                <article
                  key={t.id}
                  className={`flex flex-col overflow-hidden rounded-2xl border shadow-[0_2px_10px_rgba(28,31,38,0.04)] transition ${cardSurface}`}
                >
                  <div className={`h-1.5 w-full ${topStripe}`} aria-hidden="true" />

                  <div className="flex flex-1 flex-col p-4">
                    {/* Ticket Header */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-base font-extrabold tracking-tight text-ink">
                            #{t.orderId}
                          </span>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${statusPill}`}>
                            {isInPrep ? "Preparing" : isReady ? "Ready" : "Queued"}
                          </span>
                          {t.priority > 0 && (
                            <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-bold text-brand">
                              P{t.priority}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-medium text-muted">
                          <span className="inline-flex items-center gap-1">
                            {t.fulfillment === "dine_in" ? (
                              <UtensilsCrossed className="h-3 w-3 text-brand" aria-hidden={true} />
                            ) : t.fulfillment === "pickup" ? (
                              <ShoppingBag className="h-3 w-3 text-brand" aria-hidden={true} />
                            ) : (
                              <Bike className="h-3 w-3 text-brand" aria-hidden={true} />
                            )}
                            {fulfillmentLabel}
                          </span>
                          {isAllBranchesView && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-white px-2 py-0.5 text-[10px] font-semibold text-ink">
                              <MapPin className="h-2.5 w-2.5 text-brand" aria-hidden={true} />
                              {getBranchLabel(branches, t.branchId)}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-bold tabular-nums ${
                            isUrgent
                              ? "bg-[#FCECED] text-error"
                              : "bg-subtle text-ink"
                          }`}
                        >
                          <Clock className="h-3 w-3" aria-hidden={true} />
                          {formatElapsedCompact(isInPrep ? t.updatedAt : t.createdAt, nowMs)}
                        </span>

                        <div className="relative">
                          <button
                            type="button"
                            aria-label={`More actions for ${t.orderId}`}
                            aria-expanded={openMenuId === t.id}
                            aria-haspopup="menu"
                            onClick={() =>
                              setOpenMenuId((prev) => (prev === t.id ? null : t.id))
                            }
                            className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition hover:bg-black/5 hover:text-ink"
                          >
                            <MoreHorizontal className="h-4 w-4" aria-hidden={true} />
                          </button>

                          {openMenuId === t.id && (
                            <div
                              role="menu"
                              className="absolute right-0 top-9 z-30 w-44 rounded-xl border border-border bg-white p-1 shadow-[0_10px_28px_rgba(32,28,29,0.14)]"
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => void openHistory(t)}
                                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-ink hover:bg-subtle"
                              >
                                <History className="h-3.5 w-3.5 text-brand" aria-hidden={true} />
                                Ticket History
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => void copyOrderId(t.orderId)}
                                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-ink hover:bg-subtle"
                              >
                                <Copy className="h-3.5 w-3.5 text-muted" aria-hidden={true} />
                                Copy Order ID
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Dish Items */}
                    <div className="my-3.5 flex-1 rounded-xl border border-border/70 bg-white/80 p-3">
                      {t.items && t.items.length > 0 ? (
                        <ul className="space-y-1.5 text-xs text-ink">
                          {t.items.map((it, idx) => (
                            <li key={it.id ?? `${it.productId}-${idx}`} className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-semibold leading-snug text-ink">{it.name}</p>
                                {it.unit && (
                                  <p className="text-[11px] text-muted">{it.unit}</p>
                                )}
                                {it.note && (
                                  <p className="mt-0.5 text-[11px] italic text-brand">
                                    Note: {it.note}
                                  </p>
                                )}
                              </div>
                              <span className="shrink-0 rounded-md bg-subtle px-2 py-0.5 text-xs font-extrabold tabular-nums text-ink">
                                ×{it.quantity}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-muted">Ticket {t.id}</p>
                      )}
                    </div>

                    {/* Action Footer */}
                    <div className="mt-auto flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-muted">
                        {isReady
                          ? `Ready ${formatRelativeAgo(t.updatedAt, nowMs)}`
                          : `In ${formatRelativeAgo(t.createdAt, nowMs)}`}
                      </span>

                      {isQueued && canTransition && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void advanceTicket(t, "IN_PREPARATION")}
                          className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-brand bg-white px-4 text-xs font-bold text-brand transition hover:bg-brand-soft disabled:opacity-50"
                        >
                          <Play className="h-3.5 w-3.5" aria-hidden={true} />
                          {busy ? "Starting…" : "Start Preparing"}
                        </button>
                      )}

                      {isInPrep && canTransition && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void advanceTicket(t, "READY")}
                          className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand px-4 text-xs font-bold text-white transition hover:bg-brand-hover disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden={true} />
                          {busy ? "Updating…" : "Mark Ready"}
                        </button>
                      )}

                      {isReady && (
                        <span className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#86CF9E] bg-white px-4 text-xs font-bold text-success">
                          <ClipboardCheck className="h-3.5 w-3.5" aria-hidden={true} />
                          Ready for handover
                        </span>
                      )}

                      {!canTransition && !isReady && (
                        <span className="inline-flex h-9 items-center rounded-lg bg-subtle px-3 text-[11px] font-semibold text-muted">
                          Kitchen Staff Action
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Kitchen Ticket Event History Modal */}
      {historyTicket && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ticket-history-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            onClick={() => setHistoryTicket(null)}
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-border bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h2 id="ticket-history-title" className="text-base font-bold text-ink">
                  Ticket History · #{historyTicket.orderId}
                </h2>
                <p className="text-xs text-muted">
                  Immutable kitchen event log ({historyTicket.id})
                </p>
              </div>
              <button
                type="button"
                aria-label="Close ticket history"
                onClick={() => setHistoryTicket(null)}
                className="rounded-full p-1.5 text-muted hover:bg-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 max-h-[55vh] overflow-y-auto text-xs">
              {historyLoading ? (
                <p className="py-6 text-center text-muted">Loading events…</p>
              ) : historyError ? (
                <p className="rounded-xl bg-[#FCECED] px-3 py-2 text-[#991B1B]">
                  {historyError}
                </p>
              ) : historyEvents.length === 0 ? (
                <p className="py-6 text-center text-muted">No events recorded yet.</p>
              ) : (
                <ol className="space-y-3 border-l-2 border-border pl-4">
                  {historyEvents.map((ev) => (
                    <li key={ev.id} className="relative">
                      <span
                        aria-hidden="true"
                        className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-brand"
                      />
                      <p className="font-semibold text-ink">
                        {ev.fromStatus ? `${ev.fromStatus} → ` : ""}
                        {ev.toStatus}
                      </p>
                      <p className="text-[11px] text-muted">
                        {ev.actorEmail} ({ev.actorRole}) ·{" "}
                        {new Date(ev.createdAt).toLocaleString("en-IN", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </p>
                      {ev.note && (
                        <p className="text-[11px] italic text-ink/80">Note: {ev.note}</p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
