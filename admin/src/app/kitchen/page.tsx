"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { MapPin, RefreshCw } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
  SurfaceCard,
  WidgetHeader,
} from "@/components/ui/SurfaceCard";
import { apiFetch } from "@/lib/api";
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

const NEXT_STAGE: Record<string, "IN_PREPARATION" | "READY" | null> = {
  QUEUED: "IN_PREPARATION",
  IN_PREPARATION: "READY",
  READY: null,
};

export default function KitchenPage() {
  const { user, branches, selectedBranchId, setStatusMsg } = useAdmin();
  const allowedBranchIds = useMemo(() => resolveAdminAccess(user).allowedBranchIds, [user]);
  const targetBranchIds = useMemo(
    () => resolveTargetBranchIds(selectedBranchId, branches, allowedBranchIds),
    [selectedBranchId, branches, allowedBranchIds]
  );
  const isAllBranchesView = targetBranchIds.length > 1;
  const [tickets, setTickets] = useState<KitchenTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [partialWarning, setPartialWarning] = useState("");
  const [busyTicketId, setBusyTicketId] = useState<string | null>(null);
  const [filter, setFilter] = useState<"ALL" | "QUEUED" | "IN_PREPARATION" | "READY">("ALL");

  const loadTickets = useCallback(async () => {
    if (targetBranchIds.length === 0) {
      setTickets([]);
      setPartialWarning("");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    setPartialWarning("");
    try {
      const qs = filter === "ALL" ? "" : `?status=${filter}`;
      const settled = await Promise.allSettled(
        targetBranchIds.map(async (bId) => {
          const data = await apiFetch<{ tickets: KitchenTicket[] }>(
            `/admin/v1/branches/${encodeURIComponent(bId)}/kitchen/tickets${qs}`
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
        setTickets([]);
        setError(merged.firstError || "Failed to load kitchen queue.");
      } else {
        const sorted = [...merged.items].sort((a, b) => {
          if ((b.priority || 0) !== (a.priority || 0)) return (b.priority || 0) - (a.priority || 0);
          return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        });
        setTickets(sorted);
        if (merged.failedBranchIds.length > 0) {
          const names = merged.failedBranchIds.map((id) => getBranchLabel(branches, id)).join(", ");
          setPartialWarning(`Could not load tickets for: ${names}.`);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load kitchen queue.");
    } finally {
      setLoading(false);
    }
  }, [targetBranchIds, filter, branches]);

  useEffect(() => {
    void loadTickets();
    if (targetBranchIds.length === 0) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadTickets();
    }, 15_000);
    return () => window.clearInterval(id);
  }, [loadTickets, targetBranchIds]);

  const advanceTicket = async (ticket: KitchenTicket, nextStatus: "IN_PREPARATION" | "READY") => {
    if (busyTicketId === ticket.id) return;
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
          t.id === ticket.id ? { ...res.ticket, branchId: res.ticket.branchId || ticketBranchId } : t
        )
      );
      setStatusMsg(`Ticket ${ticket.id} moved to ${nextStatus.replaceAll("_", " ")}.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Unable to update ticket.");
    } finally {
      setBusyTicketId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-ink">Kitchen Queue</h1>
          <p className="text-sm text-muted">
            Prepare accepted tickets in sequence: QUEUED → IN PREPARATION → READY.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadTickets()}
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Refresh
        </button>
      </div>

      <SurfaceCard>
        <WidgetHeader
          title={isAllBranchesView ? `Kitchen Tickets (${tickets.length})` : `Branch Tickets (${tickets.length})`}
          subtitle={formatBranchScopeSubtitle(branches, targetBranchIds)}
          action={
            <div className="flex flex-wrap gap-1.5">
              {(["ALL", "QUEUED", "IN_PREPARATION", "READY"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setFilter(s)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    filter === s
                      ? "bg-brand text-white"
                      : "bg-subtle text-ink hover:bg-brand-soft"
                  }`}
                >
                  {s.replaceAll("_", " ")}
                </button>
              ))}
            </div>
          }
        />

        {partialWarning && (
          <div className="mb-4 rounded-xl border border-[#F3D9B1] bg-[#FDF3E7] px-3.5 py-2 text-xs font-medium text-[#9e5705]">
            {partialWarning}
          </div>
        )}

        {loading ? (
          <DashboardSkeleton lines={5} />
        ) : error ? (
          <DashboardErrorState message={error} onRetry={() => void loadTickets()} />
        ) : tickets.length === 0 ? (
          <DashboardEmptyState
            title="Kitchen queue is clear"
            description="Accepted orders automatically generate kitchen tickets here."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {tickets.map((t) => {
              const next = NEXT_STAGE[t.status];
              return (
                <div
                  key={t.id}
                  className="flex flex-col justify-between rounded-xl border border-border bg-page p-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold text-ink">{t.orderId}</span>
                      <span className="rounded-full bg-subtle px-2.5 py-0.5 text-[11px] font-semibold text-ink">
                        {t.status.replaceAll("_", " ")}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                      {isAllBranchesView && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 font-semibold text-ink">
                          <MapPin className="h-2.5 w-2.5 text-brand" aria-hidden="true" />
                          {getBranchLabel(branches, t.branchId)}
                        </span>
                      )}
                      <span className="rounded-full bg-brand-soft px-2 py-0.5 font-semibold uppercase text-brand">
                        {t.fulfillment.replaceAll("_", " ")}
                      </span>
                      {t.fulfillment === "dine_in" && (t.tableCode || t.dineInSessionId) && (
                        <span className="rounded-full border border-border bg-card px-2 py-0.5 font-medium text-ink">
                          {t.tableCode
                            ? `Table ${t.tableCode}${t.tableLabel ? ` (${t.tableLabel})` : ""}`
                            : `Session ${t.dineInSessionId}`}
                        </span>
                      )}
                      {t.priority > 0 && (
                        <span className="rounded-full bg-[#FDF3E7] px-2 py-0.5 font-semibold text-[#9e5705]">
                          Priority {t.priority}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-muted">Ticket {t.id}</p>
                    {t.items && t.items.length > 0 && (
                      <ul className="mt-3 space-y-1 text-xs text-ink">
                        {t.items.map((it, idx) => (
                          <li key={it.id ?? `${it.productId}-${idx}`}>
                            <span>
                              {it.quantity} × {it.name}
                              {it.unit ? ` (${it.unit})` : ""}
                            </span>
                            {it.note && (
                              <span className="mt-0.5 block text-[11px] italic text-muted">
                                Note: {it.note}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  {next && (
                    <button
                      type="button"
                      disabled={busyTicketId === t.id}
                      onClick={() => void advanceTicket(t, next)}
                      className="mt-4 rounded-lg bg-brand px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                    >
                      {busyTicketId === t.id
                        ? "Updating…"
                        : `Mark ${next.replaceAll("_", " ")}`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </SurfaceCard>
    </div>
  );
}
