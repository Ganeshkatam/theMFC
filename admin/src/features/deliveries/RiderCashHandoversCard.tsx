"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Banknote, CheckCircle2, AlertTriangle, RefreshCw } from "lucide-react";
import { apiFetch, type Branch } from "@/lib/api";
import { getBranchLabel } from "@/lib/branchScope";
import { formatRelativeTimestamp } from "./deliveryTypes";

export interface RiderCashHandoverRecord {
  id: string;
  riderId: string;
  riderName: string;
  riderCode?: string | null;
  riderPhone?: string | null;
  branchId: string;
  branchName: string;
  handoverDate: string;
  totalAmountInr: number;
  orderCount: number;
  status: "submitted" | "confirmed" | "disputed";
  note?: string | null;
  confirmedByEmail?: string | null;
  confirmedAt?: string | null;
  orderIds?: string[];
  createdAt: string;
}

interface RiderCashHandoversCardProps {
  branches: Branch[];
  targetBranchIds: string[];
  canReview: boolean;
  onNotify: (msg: string) => void;
}

export function RiderCashHandoversCard({
  branches,
  targetBranchIds,
  canReview,
  onNotify,
}: RiderCashHandoversCardProps) {
  const [handovers, setHandovers] = useState<RiderCashHandoverRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [disputing, setDisputing] = useState<RiderCashHandoverRecord | null>(null);
  const [disputeReason, setDisputeReason] = useState("");
  const [error, setError] = useState("");

  const loadHandovers = useCallback(async () => {
    if (targetBranchIds.length === 0) {
      setHandovers([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const results = await Promise.allSettled(
        targetBranchIds.map(async (bId) => {
          const res = await apiFetch<{ handovers: RiderCashHandoverRecord[] }>(
            `/admin/v1/branches/${encodeURIComponent(bId)}/rider-handovers`
          );
          return res.handovers || [];
        })
      );
      const merged: RiderCashHandoverRecord[] = [];
      for (const r of results) {
        if (r.status === "fulfilled") merged.push(...r.value);
      }
      merged.sort((a, b) => {
        if (a.status === "submitted" && b.status !== "submitted") return -1;
        if (a.status !== "submitted" && b.status === "submitted") return 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
      setHandovers(merged);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load cash handovers.");
    } finally {
      setLoading(false);
    }
  }, [targetBranchIds]);

  useEffect(() => {
    void loadHandovers();
  }, [loadHandovers]);

  const handleReview = async (
    handover: RiderCashHandoverRecord,
    action: "confirm" | "dispute",
    note?: string
  ) => {
    setBusyId(handover.id);
    setError("");
    try {
      const res = await apiFetch<{ handover: RiderCashHandoverRecord }>(
        `/admin/v1/branches/${encodeURIComponent(handover.branchId)}/rider-handovers/${encodeURIComponent(handover.id)}/review`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, note }),
        }
      );
      setHandovers((prev) =>
        prev.map((h) => (h.id === handover.id ? { ...h, ...res.handover } : h))
      );
      onNotify(
        action === "confirm"
          ? `Accepted ₹${handover.totalAmountInr} handover from ${handover.riderName}.`
          : `Flagged ₹${handover.totalAmountInr} handover from ${handover.riderName}.`
      );
      if (action === "dispute") {
        setDisputing(null);
        setDisputeReason("");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update handover status.");
    } finally {
      setBusyId(null);
    }
  };

  const pendingCount = handovers.filter((h) => h.status === "submitted").length;

  return (
    <section className="rounded-2xl border border-border bg-white p-5 shadow-[0_1px_6px_rgba(28,31,38,0.03)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
            <Banknote className="h-4 w-4" aria-hidden={true} />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold tracking-tight text-ink">
                Rider Cash Handovers
              </h2>
              {pendingCount > 0 && (
                <span className="rounded-full bg-[#FDF3E7] px-2 py-0.5 text-[11px] font-bold text-[#9E5705]">
                  {pendingCount} pending
                </span>
              )}
            </div>
            <p className="text-xs text-muted">
              Verify and accept COD cash submitted by riders at the branch.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadHandovers()}
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          Refresh
        </button>
      </div>

      {error && (
        <div className="mt-3 rounded-xl border border-[#F3C8CD] bg-[#FCECED] px-3 py-2 text-xs font-medium text-[#991B1B]">
          {error}
        </div>
      )}

      {loading && handovers.length === 0 ? (
        <p className="mt-4 text-xs text-muted">Loading cash handovers…</p>
      ) : handovers.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-border bg-page/50 px-4 py-6 text-center">
          <p className="text-xs font-semibold text-ink">No cash handovers yet</p>
          <p className="mt-0.5 text-[11px] text-muted">
            Rider COD handover submissions will appear here for branch acceptance.
          </p>
        </div>
      ) : (
        <div className="mt-4 divide-y divide-border/80">
          {handovers.map((h) => {
            const busy = busyId === h.id;
            return (
              <div
                key={h.id}
                className="flex flex-col gap-3 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-ink">{h.riderName}</span>
                    {h.riderCode && (
                      <span className="font-mono text-[10.5px] text-muted">{h.riderCode}</span>
                    )}
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                        h.status === "confirmed"
                          ? "bg-[#EAF6EE] text-success"
                          : h.status === "disputed"
                            ? "bg-[#FCECED] text-[#991B1B]"
                            : "bg-[#FDF3E7] text-[#9E5705]"
                      }`}
                    >
                      {h.status === "confirmed"
                        ? "Accepted"
                        : h.status === "disputed"
                          ? "Disputed"
                          : "Pending acceptance"}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted">
                    {getBranchLabel(branches, h.branchId)} · {h.orderCount}{" "}
                    {h.orderCount === 1 ? "order" : "orders"} · {h.handoverDate} ·{" "}
                    {formatRelativeTimestamp(h.createdAt)}
                  </p>
                  {h.note && (
                    <p className="text-[11px] text-ink/80">Note: {h.note}</p>
                  )}
                  {h.confirmedByEmail && h.status !== "submitted" && (
                    <p className="text-[10.5px] text-muted">
                      Reviewed by {h.confirmedByEmail}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  <span className="text-sm font-bold tabular-nums text-ink">
                    ₹{h.totalAmountInr}
                  </span>
                  {canReview && h.status === "submitted" && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleReview(h, "confirm")}
                        className="inline-flex items-center gap-1 rounded-full bg-[#15803D] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:brightness-95 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Accept Cash
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setDisputing(h);
                          setDisputeReason("");
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-[#F3C8CD] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#991B1B] transition hover:bg-[#FCECED] disabled:opacity-50"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        Dispute
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {disputing && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            onClick={() => setDisputing(null)}
          />
          <div className="relative z-10 w-full max-w-sm rounded-2xl border border-border bg-white p-5 shadow-2xl">
            <h3 className="text-base font-bold text-ink">Dispute cash handover</h3>
            <p className="mt-1 text-xs text-muted">
              Flag ₹{disputing.totalAmountInr} from{" "}
              <strong className="text-ink">{disputing.riderName}</strong> and explain the discrepancy.
            </p>
            <textarea
              rows={3}
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
              placeholder="e.g. Received ₹200 less than recorded amount"
              className="mt-3 w-full rounded-xl border border-border bg-page px-3 py-2 text-xs text-ink outline-none focus:border-brand"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDisputing(null)}
                className="rounded-full border border-border bg-white px-4 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={disputeReason.trim().length < 3 || busyId === disputing.id}
                onClick={() =>
                  void handleReview(disputing, "dispute", disputeReason.trim())
                }
                className="rounded-full bg-[#991B1B] px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                Submit Dispute
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
