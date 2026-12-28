"use client";

import React, { useEffect, useState } from "react";
import { History, X } from "lucide-react";
import { apiFetch, type BranchInventoryMovement } from "@/lib/api";

interface BranchInventoryHistoryModalProps {
  branchId: string;
  branchName: string;
  onClose: () => void;
}

const MOVEMENT_LABELS: Record<BranchInventoryMovement["movementType"], { label: string; cls: string }> = {
  manual_set: { label: "Stock Set", cls: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]" },
  manual_adjust: { label: "Adjusted", cls: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]" },
  order_reserved: { label: "Order Reserved", cls: "bg-[#FFF4E5] text-[#9A4D00] border-[#F6D5A8]" },
  order_restored: { label: "Order Restored", cls: "bg-[#EAF6EE] text-[#14663B] border-[#C9E7D4]" },
  assortment_changed: { label: "Assortment", cls: "bg-[#F3F4F6] text-[#374151] border-[#D1D5DB]" },
  availability_changed: { label: "Availability", cls: "bg-[#FCECED] text-[#991B1B] border-[#F3C8CD]" },
};

function describeMovement(m: BranchInventoryMovement): string {
  if (m.movementType === "assortment_changed") {
    return `${m.previousVisible === false ? "Not Sold" : "Sold"} → ${m.newVisible === false ? "Not Sold" : "Sold"}`;
  }
  if (m.movementType === "availability_changed") {
    const fmt = (v: boolean | null) => (v === null ? "Inherit" : v ? "Available" : "Sold Out");
    return `${fmt(m.previousAvailable)} → ${fmt(m.newAvailable)}`;
  }
  const prev = m.previousQty === null ? "∞" : String(m.previousQty);
  const next = m.newQty === null ? "∞" : String(m.newQty);
  const deltaStr =
    m.delta !== null && m.delta !== undefined
      ? ` (${m.delta > 0 ? `+${m.delta}` : m.delta})`
      : "";
  return `${prev} → ${next}${deltaStr}`;
}

export function BranchInventoryHistoryModal({
  branchId,
  branchName,
  onClose,
}: BranchInventoryHistoryModalProps) {
  const [movements, setMovements] = useState<BranchInventoryMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    apiFetch<{ movements: BranchInventoryMovement[] }>(
      `/admin/v1/branches/${encodeURIComponent(branchId)}/inventory/movements?limit=80`
    )
      .then((data) => {
        if (!active) return;
        setMovements(data.movements || []);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load movement history.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [branchId]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="inv-history-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <History className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 id="inv-history-modal-title" className="text-base font-bold text-ink">
                Inventory History · {branchName}
              </h2>
              <p className="text-xs text-muted">
                Immutable audit log of assortment, stock counts, and order reservations.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-full p-1.5 text-muted hover:bg-subtle hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-14 animate-pulse rounded-xl bg-subtle" />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-xl border border-[#F3C8CD] bg-[#FCECED] p-4 text-xs text-[#991B1B]">
              {error}
            </div>
          ) : movements.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border py-10 text-center">
              <p className="text-sm font-semibold text-ink">No inventory movements yet</p>
              <p className="mt-1 text-xs text-muted">
                Changes to branch assortment, availability, or stock counts appear here automatically.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border rounded-xl border border-border bg-white">
              {movements.map((m) => {
                const badge = MOVEMENT_LABELS[m.movementType] || MOVEMENT_LABELS.manual_set;
                return (
                  <div
                    key={m.id}
                    className="flex flex-col justify-between gap-1.5 px-4 py-3 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-xs font-semibold text-ink">
                          {m.itemName}
                          {m.variantLabel ? ` · ${m.variantLabel}` : ""}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {m.actorEmail}
                        {m.orderId ? ` · Order #${m.orderId.slice(-6)}` : ""}
                        {m.reason ? ` · ${m.reason}` : ""}
                      </p>
                    </div>
                    <div className="shrink-0 text-left sm:text-right">
                      <p className="text-xs font-semibold tabular-nums text-ink">
                        {describeMovement(m)}
                      </p>
                      <p className="text-[10px] tabular-nums text-muted">
                        {new Date(m.createdAt).toLocaleString("en-IN", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
