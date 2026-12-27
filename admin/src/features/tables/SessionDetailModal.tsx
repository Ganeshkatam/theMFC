"use client";

import React, { useEffect, useState } from "react";
import { Square, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import {
  formatSessionDuration,
  formatTimeShort,
  type DineInSession,
  type DineInSessionDetail,
  type DiningTable,
} from "./tableTypes";

interface SessionDetailModalProps {
  session: DineInSession | null;
  table: DiningTable | null;
  nowMs: number;
  canManageSessions: boolean;
  onClose: () => void;
  onCloseSession: (session: DineInSession) => Promise<void>;
}

export function SessionDetailModal({
  session,
  table,
  nowMs,
  canManageSessions,
  onClose,
  onCloseSession,
}: SessionDetailModalProps) {
  const [detail, setDetail] = useState<DineInSessionDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (!session) return;
    let active = true;
    setLoading(true);
    setError("");
    setDetail(null);
    apiFetch<{ session: DineInSessionDetail }>(
      `/admin/v1/branches/${encodeURIComponent(session.branchId)}/dine-in-sessions/${encodeURIComponent(session.id)}`
    )
      .then((res) => {
        if (active) setDetail(res.session);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load session orders.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [session]);

  useEffect(() => {
    if (!session) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [session, onClose]);

  if (!session) return null;

  const orders = detail?.orders || [];
  const totalSubtotal = orders.reduce(
    (sum, o) => (o.status === "REJECTED" ? sum : sum + (Number(o.knownSubtotal) || 0)),
    0
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-detail-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div className="fixed inset-0 bg-black/45 backdrop-blur-xs" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-border bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between border-b border-border pb-3">
          <div>
            <h2 id="session-detail-title" className="text-base font-bold text-ink">
              Session · Table {table?.tableCode || session.tableId}
            </h2>
            <p className="text-xs tabular-nums text-muted">
              Started {formatTimeShort(session.openedAt)} · Duration{" "}
              {formatSessionDuration(session.openedAt, session.closedAt, nowMs)} ·{" "}
              {session.guestCount} guests
            </p>
          </div>
          <button
            type="button"
            aria-label="Close session details"
            onClick={onClose}
            className="rounded-full p-1.5 text-muted hover:bg-subtle hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 max-h-[55vh] space-y-3 overflow-y-auto text-xs">
          {session.notes && (
            <p className="rounded-xl bg-page px-3 py-2 italic text-muted">
              Note: {session.notes}
            </p>
          )}

          {loading ? (
            <p className="py-6 text-center text-muted">Loading linked orders…</p>
          ) : error ? (
            <div className="rounded-xl border border-[#F3C8CD] bg-[#FCECED] px-3 py-2 text-[#991B1B]">
              {error}
            </div>
          ) : orders.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border bg-[#FCF9F6] py-6 text-center text-muted">
              No dine-in orders placed under this session yet.
            </p>
          ) : (
            <div className="divide-y divide-border rounded-xl border border-border">
              {orders.map((o) => (
                <div key={o.id} className="flex items-center justify-between px-3 py-2.5">
                  <div>
                    <p className="font-bold text-ink">{o.id}</p>
                    <p className="text-[11px] text-muted">
                      {formatTimeShort(o.createdAt)} · {o.status}
                    </p>
                  </div>
                  <p className="font-bold tabular-nums text-ink">
                    ₹{o.knownSubtotal}
                    {o.hasUnlistedRates ? "+" : ""}
                  </p>
                </div>
              ))}
              <div className="flex items-center justify-between bg-[#FCF6F0] px-3 py-2.5 font-bold text-ink">
                <span>Known Subtotal</span>
                <span className="tabular-nums">₹{totalSubtotal}</span>
              </div>
            </div>
          )}
        </div>

        <div className="mt-5 flex justify-end gap-2 border-t border-border pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-border bg-white px-4 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
          >
            Done
          </button>
          {session.status === "OPEN" && canManageSessions && (
            <button
              type="button"
              disabled={closing}
              onClick={async () => {
                setClosing(true);
                try {
                  await onCloseSession(session);
                  onClose();
                } finally {
                  setClosing(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-error px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              <Square className="h-3 w-3" aria-hidden="true" />
              {closing ? "Closing…" : "Close Session"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
