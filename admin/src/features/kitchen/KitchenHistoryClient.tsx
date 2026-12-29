"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { History, MapPin, RefreshCw, Search } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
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
  resolveTargetBranchIds,
} from "@/lib/branchScope";

interface KitchenTicket {
  id: string;
  orderId: string;
  branchId: string;
  status: "QUEUED" | "IN_PREPARATION" | "READY";
  fulfillment: string;
  tableCode?: string | null;
  createdAt: string;
  updatedAt: string;
}

interface KitchenEvent {
  id: string;
  ticketId: string;
  orderId: string;
  branchId: string;
  actorEmail: string;
  actorRole: string;
  fromStatus: string | null;
  toStatus: string;
  note: string | null;
  createdAt: string;
}

export function KitchenHistoryClient() {
  const { user, branches, selectedBranchId } = useAdmin();
  const access = useMemo(() => resolveAdminAccess(user), [user]);
  const targetBranchIds = useMemo(
    () => resolveTargetBranchIds(selectedBranchId, branches, access.allowedBranchIds),
    [selectedBranchId, branches, access.allowedBranchIds]
  );

  const [events, setEvents] = useState<KitchenEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    if (targetBranchIds.length === 0) {
      setEvents([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const allEvents: KitchenEvent[] = [];
      for (const bId of targetBranchIds) {
        const ticketRes = await apiFetch<{ tickets: KitchenTicket[] }>(
          `/admin/v1/branches/${encodeURIComponent(bId)}/kitchen/tickets`
        );
        const tickets = (ticketRes.tickets || []).slice(0, 30);
        const evSettled = await Promise.allSettled(
          tickets.map(async (t) => {
            const evRes = await apiFetch<{ events: Omit<KitchenEvent, "orderId">[] }>(
              `/admin/v1/branches/${encodeURIComponent(bId)}/kitchen/tickets/${encodeURIComponent(t.id)}/events`
            );
            return (evRes.events || []).map((ev) => ({
              ...ev,
              orderId: t.orderId,
              branchId: ev.branchId || bId,
            }));
          })
        );
        for (const r of evSettled) {
          if (r.status === "fulfilled") allEvents.push(...r.value);
        }
      }
      allEvents.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      setEvents(allEvents);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load kitchen ticket history.");
    } finally {
      setLoading(false);
    }
  }, [targetBranchIds]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return events;
    return events.filter(
      (ev) =>
        ev.orderId.toLowerCase().includes(q) ||
        ev.ticketId.toLowerCase().includes(q) ||
        ev.toStatus.toLowerCase().includes(q) ||
        (ev.actorEmail || "").toLowerCase().includes(q)
    );
  }, [events, search]);

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-border bg-white p-4 text-ink shadow-[0_2px_10px_rgba(28,31,38,0.03)] sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <History className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight sm:text-xl">
                Ticket History
              </h1>
              <p className="text-xs text-muted">
                Append-only transition log for recent kitchen tickets.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-xs font-semibold text-ink transition hover:bg-subtle"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        </div>
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs font-medium text-muted">
          {formatBranchScopeSubtitle(branches, targetBranchIds)} · {filtered.length} event(s)
        </p>
        <div className="flex h-10 w-full items-center rounded-full border border-border bg-white px-3.5 shadow-xs focus-within:border-brand/60 sm:w-72">
          <Search className="mr-2 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order ID, status, actor…"
            aria-label="Search ticket history"
            className="w-full bg-transparent text-xs text-ink outline-none placeholder:text-muted/80"
          />
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-white">
        {loading ? (
          <div className="p-5">
            <DashboardSkeleton lines={5} />
          </div>
        ) : error ? (
          <div className="p-5">
            <DashboardErrorState message={error} onRetry={() => void load()} />
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-5">
            <DashboardEmptyState
              title="No ticket history recorded yet"
              description="Kitchen status transitions will appear here chronologically."
            />
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {filtered.map((ev) => (
              <li
                key={`${ev.branchId}-${ev.id}`}
                className="flex flex-col justify-between gap-2 px-4 py-3.5 text-xs sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-ink">#{ev.orderId}</span>
                    <span className="rounded-full bg-subtle px-2 py-0.5 text-[10px] font-bold text-ink">
                      {ev.fromStatus ? `${ev.fromStatus.replaceAll("_", " ")} → ` : ""}
                      {ev.toStatus.replaceAll("_", " ")}
                    </span>
                    {targetBranchIds.length > 1 && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-border bg-page px-2 py-0.5 text-[10px] font-semibold text-ink">
                        <MapPin className="h-2.5 w-2.5 text-brand" aria-hidden="true" />
                        {getBranchLabel(branches, ev.branchId)}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-muted">
                    {ev.actorEmail} ({ev.actorRole.replaceAll("_", " ")})
                  </p>
                  {ev.note && (
                    <p className="text-[11px] italic text-ink/80">Note: {ev.note}</p>
                  )}
                </div>
                <span className="shrink-0 tabular-nums text-[11px] text-muted">
                  {new Date(ev.createdAt).toLocaleString("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
