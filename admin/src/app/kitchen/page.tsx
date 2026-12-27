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
import { apiFetch, type AuthUser } from "@/lib/api";
import { resolveAdminAccess } from "@/lib/authz";
import {
  formatBranchScopeSubtitle,
  getBranchLabel,
  mergeBranchResults,
  resolveTargetBranchIds,
} from "@/lib/branchScope";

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

function canTransitionKitchen(user: AuthUser): boolean {
  if (user.role === "owner" || user.role === "kitchen_staff") return true;
  return (user.memberships || []).some(
    (m) => m.status === "active" && m.role === "kitchen_staff"
  );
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

export default function KitchenPage() {
  const { user, branches, selectedBranchId, setSelectedBranchId, setStatusMsg } =
    useAdmin();
  const access = useMemo(() => resolveAdminAccess(user), [user]);
  const canTransition = useMemo(() => canTransitionKitchen(user), [user]);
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
  const [filter, setFilter] = useState<"ALL" | "QUEUED" | "IN_PREPARATION" | "READY">("ALL");
  const [search, setSearch] = useState("");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const menuHostRef = useRef<HTMLDivElement>(null);
  const hasLoadedRef = useRef(false);
  const inFlightRef = useRef(false);
  const scopeKey = targetBranchIds.join("|");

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
    for (const t of tickets) {
      if (t.status === "QUEUED") queued += 1;
      else if (t.status === "IN_PREPARATION") inPrep += 1;
      else if (t.status === "READY") ready += 1;
    }
    return { all: tickets.length, queued, inPrep, ready };
  }, [tickets]);

  const visibleTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (filter !== "ALL" && t.status !== filter) return false;
      if (!q) return true;
      const inOrder = t.orderId.toLowerCase().includes(q) || t.id.toLowerCase().includes(q);
      const inItems = (t.items || []).some((it) => it.name.toLowerCase().includes(q));
      const inTable = (t.tableCode || "").toLowerCase().includes(q);
      return inOrder || inItems || inTable;
    });
  }, [tickets, filter, search]);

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

  return (
    <div className="space-y-0">
      {/* Dark Warm Kitchen Operations Hero Banner */}
      <section className="relative overflow-hidden rounded-t-[24px] bg-[linear-gradient(115deg,#241711_0%,#3B2216_48%,#5A321B_100%)] px-4 pb-8 pt-5 text-white shadow-[0_6px_24px_rgba(32,20,14,0.16)] sm:px-6 sm:pb-10 sm:pt-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-[#FF8A2B]/20 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-1/3 h-28 w-72 rounded-full bg-[#F05A0A]/15 blur-2xl"
        />

        <div className="relative flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex min-w-0 items-center gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-[#FFB169]">
              <ChefHat className="h-6 w-6" aria-hidden={true} />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#FF9B4A]">
                Kitchen Operations
              </p>
              <h1 className="text-[24px] font-extrabold leading-tight tracking-[-0.02em] sm:text-[28px]">
                Kitchen Queue
              </h1>
              <p className="mt-0.5 text-xs text-white/75 sm:text-[13px]">
                Prepare accepted tickets in sequence and move them to Ready.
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
                triggerClassName="bg-white text-ink hover:bg-[#FFF5EC] py-2 text-xs shadow-xs"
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
              className="inline-flex h-9 items-center gap-2 rounded-full border border-white/20 bg-white px-3.5 text-xs font-semibold text-ink shadow-xs transition hover:bg-[#FFF5EC]"
            >
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${
                  autoRefresh ? "bg-success" : "bg-[#A8A29E]"
                }`}
              />
              <span>{autoRefresh ? "Auto Refresh (10s)" : "Auto Refresh Off"}</span>
            </button>

            <button
              type="button"
              aria-label="Refresh kitchen queue"
              onClick={() => void loadTickets({ silent: true })}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white text-ink shadow-xs transition hover:bg-[#FFF5EC]"
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? "animate-spin text-brand" : ""}`}
                aria-hidden={true}
              />
            </button>
          </div>
        </div>
      </section>

      {/* Main Warm-Cream Ticket Board */}
      <section className="relative -mt-4 rounded-[24px] border border-border bg-[#FCF6EE] p-3.5 shadow-[0_6px_24px_rgba(32,28,29,0.06)] sm:p-5">
        {/* Status Filter Pills + Search Bar */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label="Filter tickets by stage"
            className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar"
          >
            {(
              [
                {
                  id: "ALL",
                  label: `All Orders (${counts.all})`,
                  icon: ListFilter,
                },
                {
                  id: "QUEUED",
                  label: `Queued (${counts.queued})`,
                  icon: Clock,
                },
                {
                  id: "IN_PREPARATION",
                  label: `In Preparation (${counts.inPrep})`,
                  icon: Flame,
                },
                {
                  id: "READY",
                  label: `Ready (${counts.ready})`,
                  icon: BellRing,
                },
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
                      ? "border-transparent bg-[linear-gradient(135deg,#FF7A18_0%,#F05A0A_100%)] text-white shadow-[0_4px_12px_rgba(240,90,10,0.28)]"
                      : "border-border bg-white text-ink hover:border-brand/40 hover:text-brand"
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 ${active ? "text-white" : "text-muted"}`}
                    aria-hidden={true}
                  />
                  <span>{pill.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex h-10 w-full items-center rounded-full border border-border bg-white px-3.5 shadow-xs focus-within:border-brand/60 lg:w-64">
            <Search className="mr-2 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by order ID, item…"
              aria-label="Search kitchen tickets"
              className="w-full bg-transparent text-xs text-ink outline-none placeholder:text-muted/80"
            />
          </div>
        </div>

        <p className="mt-2.5 text-[11px] font-medium text-muted">
          {formatBranchScopeSubtitle(branches, targetBranchIds)}
          {!canTransition && " · View-only access (kitchen staff or owner can advance tickets)"}
        </p>

        {partialWarning && (
          <div className="mt-3 rounded-xl border border-[#F3D9B1] bg-[#FDF3E7] px-3.5 py-2 text-xs font-medium text-[#9E5705]">
            {partialWarning}
          </div>
        )}

        {/* Ticket Rows */}
        <div ref={menuHostRef} className="mt-3.5 space-y-3">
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
                title={tickets.length === 0 ? "Kitchen queue is clear" : "No matching tickets"}
                description={
                  tickets.length === 0
                    ? "Accepted orders automatically generate kitchen tickets here."
                    : "Try clearing the search or switching ticket status."
                }
              />
            </div>
          ) : (
            visibleTickets.map((t) => {
              const isQueued = t.status === "QUEUED";
              const isInPrep = t.status === "IN_PREPARATION";
              const isReady = t.status === "READY";
              const busy = busyTicketId === t.id;

              const rowSurface = isReady
                ? "border-[#CBE7D4] bg-[#F2FBF4]"
                : isInPrep
                ? "border-[#F7D7B7] bg-[#FFF5EB]"
                : "border-border bg-white";

              const barColor = isReady
                ? "bg-[#22A35A]"
                : isInPrep
                ? "bg-[#F59E0B]"
                : "bg-[#CBD5E1]";

              const iconWrap = isReady
                ? "bg-[#E2F5E8] text-success"
                : isInPrep
                ? "bg-[#FDE9D2] text-brand"
                : "bg-[#F1F5F9] text-[#334155]";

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
                  className={`relative flex flex-col gap-3 rounded-2xl border p-3.5 shadow-[0_2px_10px_rgba(32,28,29,0.04)] transition lg:flex-row lg:items-center lg:justify-between lg:gap-4 lg:px-4 lg:py-3.5 ${rowSurface}`}
                >
                  {/* Left status accent bar */}
                  <span
                    aria-hidden="true"
                    className={`absolute bottom-3 left-1.5 top-3 w-1 rounded-full ${barColor}`}
                  />

                  {/* Ticket identity + status + fulfillment */}
                  <div className="flex flex-wrap items-center gap-3 pl-2.5 lg:w-[370px] lg:shrink-0 lg:flex-nowrap">
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconWrap}`}
                    >
                      {isReady ? (
                        <BellRing className="h-5 w-5" aria-hidden={true} />
                      ) : isInPrep ? (
                        <Flame className="h-5 w-5" aria-hidden={true} />
                      ) : (
                        <ClipboardCheck className="h-5 w-5" aria-hidden={true} />
                      )}
                    </span>

                    <div className="min-w-[105px]">
                      <p className="text-sm font-extrabold tracking-tight text-ink">
                        #{t.orderId}
                      </p>
                      <p className="text-[11px] font-medium tabular-nums text-muted">
                        {isReady
                          ? `Ready ${formatRelativeAgo(t.updatedAt, nowMs)}`
                          : formatRelativeAgo(t.createdAt, nowMs)}
                      </p>
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${statusPill}`}
                    >
                      {isInPrep ? "In Preparation" : isReady ? "Ready" : "Queued"}
                    </span>

                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border/80 bg-[#FCF9F6] px-2.5 py-1 text-[11px] font-semibold text-ink">
                      {t.fulfillment === "dine_in" ? (
                        <UtensilsCrossed className="h-3 w-3 text-brand" aria-hidden={true} />
                      ) : t.fulfillment === "pickup" ? (
                        <ShoppingBag className="h-3 w-3 text-brand" aria-hidden={true} />
                      ) : (
                        <Bike className="h-3 w-3 text-brand" aria-hidden={true} />
                      )}
                      {fulfillmentLabel}
                    </span>
                  </div>

                  {/* Item list */}
                  <div className="min-w-0 flex-1 pl-2.5 lg:border-l lg:border-border/80 lg:pl-4">
                    <div className="mb-1 flex flex-wrap items-center gap-1.5">
                      {isAllBranchesView && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-border bg-white px-2 py-0.5 text-[10px] font-semibold text-ink">
                          <MapPin className="h-2.5 w-2.5 text-brand" aria-hidden="true" />
                          {getBranchLabel(branches, t.branchId)}
                        </span>
                      )}
                      {t.priority > 0 && (
                        <span className="rounded-full bg-[#FDF3E7] px-2 py-0.5 text-[10px] font-bold text-[#9E5705]">
                          Priority {t.priority}
                        </span>
                      )}
                    </div>

                    {t.items && t.items.length > 0 ? (
                      <ul className="space-y-0.5 text-xs text-ink">
                        {t.items.map((it, idx) => (
                          <li key={it.id ?? `${it.productId}-${idx}`}>
                            <span className="font-semibold">{it.name}</span>{" "}
                            <span className="font-bold tabular-nums text-ink/80">
                              ×{it.quantity}
                            </span>
                            {it.unit && (
                              <span className="ml-1 text-[11px] text-muted">
                                ({it.unit})
                              </span>
                            )}
                            {it.note && (
                              <span className="mt-0.5 block text-[11px] italic text-muted">
                                Note: {it.note}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-muted">Ticket {t.id}</p>
                    )}
                  </div>

                  {/* Right controls: prep timer + transition button + overflow menu */}
                  <div className="flex shrink-0 items-center justify-end gap-2 pl-2.5 lg:pl-0">
                    {isInPrep && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#FDE4C8] px-2.5 py-1 text-[11px] font-bold tabular-nums text-[#C2410C]">
                        <Clock className="h-3 w-3" aria-hidden={true} />
                        {formatElapsedCompact(t.updatedAt, nowMs)}
                      </span>
                    )}

                    {isQueued && canTransition && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void advanceTicket(t, "IN_PREPARATION")}
                        className="inline-flex h-9 min-w-[146px] items-center justify-center gap-1.5 rounded-full border border-[#F0A06A] bg-white px-4 text-xs font-semibold text-brand transition hover:bg-brand-soft disabled:opacity-50"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden={true} />
                        {busy ? "Starting…" : "Start Preparation"}
                      </button>
                    )}

                    {isInPrep && canTransition && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void advanceTicket(t, "READY")}
                        className="inline-flex h-9 min-w-[146px] items-center justify-center gap-1.5 rounded-full bg-[linear-gradient(135deg,#FF7A18_0%,#F05A0A_100%)] px-4 text-xs font-semibold text-white shadow-[0_3px_10px_rgba(240,90,10,0.24)] transition hover:brightness-105 disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden={true} />
                        {busy ? "Updating…" : "Mark as Ready"}
                      </button>
                    )}

                    {isReady && (
                      <span className="inline-flex h-9 min-w-[120px] items-center justify-center gap-1.5 rounded-full border border-[#86CF9E] bg-white px-4 text-xs font-semibold text-success">
                        <Check className="h-3.5 w-3.5" aria-hidden={true} />
                        Ready
                      </span>
                    )}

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
                </article>
              );
            })
          )}
        </div>
      </section>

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
                  Immutable append-only kitchen log ({historyTicket.id})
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
