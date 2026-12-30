"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, RefreshCw, RotateCcw } from "lucide-react";
import { apiFetch, type Branch } from "@/lib/api";
import { getBranchLabel } from "@/lib/branchScope";
import { formatRelativeTimestamp } from "./deliveryTypes";

export interface RiderIssueRecord {
  id: string;
  riderId: string;
  riderName: string;
  riderCode?: string | null;
  riderPhone?: string | null;
  branchId?: string | null;
  branchName?: string | null;
  orderId?: string | null;
  category: string;
  description: string;
  status: "open" | "resolved";
  createdAt: string;
  resolvedAt?: string | null;
}

interface RiderIssuesCardProps {
  branches: Branch[];
  targetBranchIds: string[];
  canManage: boolean;
  onNotify: (msg: string) => void;
}

export function RiderIssuesCard({
  branches,
  targetBranchIds,
  canManage,
  onNotify,
}: RiderIssuesCardProps) {
  const [issues, setIssues] = useState<RiderIssueRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [resolving, setResolving] = useState<RiderIssueRecord | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const loadIssues = useCallback(async () => {
    if (targetBranchIds.length === 0) {
      setIssues([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const results = await Promise.allSettled(
        targetBranchIds.map(async (bId) => {
          const res = await apiFetch<{ issues: RiderIssueRecord[] }>(
            `/admin/v1/branches/${encodeURIComponent(bId)}/rider-issues`
          );
          return (res.issues || []).map((it) => ({
            ...it,
            branchId: it.branchId || bId,
          }));
        })
      );
      const seen = new Set<string>();
      const merged: RiderIssueRecord[] = [];
      for (const r of results) {
        if (r.status === "fulfilled") {
          for (const it of r.value) {
            if (!seen.has(it.id)) {
              seen.add(it.id);
              merged.push(it);
            }
          }
        }
      }
      merged.sort((a, b) => {
        if (a.status === "open" && b.status !== "open") return -1;
        if (a.status !== "open" && b.status === "open") return 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
      setIssues(merged);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load rider issues.");
    } finally {
      setLoading(false);
    }
  }, [targetBranchIds]);

  useEffect(() => {
    void loadIssues();
  }, [loadIssues]);

  const handleAction = async (
    issue: RiderIssueRecord,
    action: "resolve" | "reopen",
    resolutionNote?: string
  ) => {
    const scopeBranch = issue.branchId || targetBranchIds[0];
    if (!scopeBranch) return;
    setBusyId(issue.id);
    setError("");
    try {
      const res = await apiFetch<{ issue: RiderIssueRecord }>(
        `/admin/v1/branches/${encodeURIComponent(scopeBranch)}/rider-issues/${encodeURIComponent(issue.id)}/resolve`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            note: resolutionNote || undefined,
          }),
        }
      );
      setIssues((prev) =>
        prev.map((it) => (it.id === issue.id ? { ...it, ...res.issue } : it))
      );
      onNotify(
        action === "resolve"
          ? `Marked ${issue.riderName}'s issue as resolved.`
          : `Reopened ${issue.riderName}'s issue.`
      );
      if (action === "resolve") {
        setResolving(null);
        setNote("");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update issue status.");
    } finally {
      setBusyId(null);
    }
  };

  const openCount = issues.filter((it) => it.status === "open").length;

  return (
    <section className="rounded-2xl border border-border bg-white p-5 shadow-[0_1px_6px_rgba(28,31,38,0.03)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
            <AlertCircle className="h-4 w-4" aria-hidden={true} />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold tracking-tight text-ink">
                Rider Issue Reports
              </h2>
              {openCount > 0 && (
                <span className="rounded-full bg-[#FCECED] px-2 py-0.5 text-[11px] font-bold text-[#991B1B]">
                  {openCount} open
                </span>
              )}
            </div>
            <p className="text-xs text-muted">
              Review and resolve delivery, payment, or app issues reported by riders.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadIssues()}
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden={true} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="mt-3 rounded-xl border border-[#F3C8CD] bg-[#FCECED] px-3 py-2 text-xs font-medium text-[#991B1B]">
          {error}
        </div>
      )}

      {loading && issues.length === 0 ? (
        <p className="mt-4 text-xs text-muted">Loading rider issues…</p>
      ) : issues.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-border bg-page/50 px-4 py-6 text-center">
          <p className="text-xs font-semibold text-ink">No rider issues reported</p>
          <p className="mt-0.5 text-[11px] text-muted">
            Reports submitted from the Rider App will appear here for follow-up.
          </p>
        </div>
      ) : (
        <div className="mt-4 divide-y divide-border/80">
          {issues.map((it) => {
            const busy = busyId === it.id;
            return (
              <div
                key={it.id}
                className="flex flex-col gap-3 py-3 text-xs sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-ink">{it.riderName}</span>
                    {it.riderCode && (
                      <span className="font-mono text-[10.5px] text-muted">{it.riderCode}</span>
                    )}
                    <span className="rounded-full bg-subtle px-2 py-0.5 text-[10.5px] font-semibold capitalize text-ink">
                      {it.category}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                        it.status === "resolved"
                          ? "bg-[#EAF6EE] text-success"
                          : "bg-[#FCECED] text-[#991B1B]"
                      }`}
                    >
                      {it.status === "resolved" ? "Resolved" : "Open"}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-ink">{it.description}</p>
                  <p className="text-[11px] text-muted">
                    {it.branchId ? getBranchLabel(branches, it.branchId) : "All branches"}
                    {it.orderId ? ` · Order #${it.orderId}` : ""} ·{" "}
                    {formatRelativeTimestamp(it.createdAt)}
                  </p>
                </div>

                {canManage && (
                  <div className="flex shrink-0 items-center gap-2">
                    {it.status === "open" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setResolving(it);
                          setNote("");
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-[#15803D] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:brightness-95 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden={true} />
                        Resolve
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleAction(it, "reopen")}
                        className="inline-flex items-center gap-1 rounded-full border border-border bg-white px-3 py-1.5 text-[11px] font-semibold text-ink transition hover:bg-subtle disabled:opacity-50"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden={true} />
                        Reopen
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {resolving && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            onClick={() => setResolving(null)}
          />
          <div className="relative z-10 w-full max-w-sm rounded-2xl border border-border bg-white p-5 shadow-2xl">
            <h3 className="text-base font-bold text-ink">Resolve rider issue</h3>
            <p className="mt-1 text-xs text-muted">
              Notify <strong className="text-ink">{resolving.riderName}</strong> that their{" "}
              {resolving.category} report is resolved.
            </p>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional resolution note sent to rider"
              className="mt-3 w-full rounded-xl border border-border bg-page px-3 py-2 text-xs text-ink outline-none focus:border-brand"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResolving(null)}
                className="rounded-full border border-border bg-white px-4 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === resolving.id}
                onClick={() => void handleAction(resolving, "resolve", note.trim())}
                className="rounded-full bg-[#15803D] px-4 py-1.5 text-xs font-semibold text-white hover:brightness-95 disabled:opacity-50"
              >
                Mark Resolved
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
