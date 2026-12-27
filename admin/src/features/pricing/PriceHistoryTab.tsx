"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { CustomSelect } from "@/components/ui/CustomSelect";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
  SurfaceCard,
} from "@/components/ui/SurfaceCard";
import { apiFetch, type Branch } from "@/lib/api";
import {
  formatActionLabel,
  formatDeltaBadge,
  formatRate,
  type PriceAuditLogEntry,
} from "./pricingTypes";

interface PriceHistoryTabProps {
  branches: Branch[];
  isOwner: boolean;
  defaultBranchId: string;
  refreshToken: number;
}

export function PriceHistoryTab({
  branches,
  isOwner,
  defaultBranchId,
  refreshToken,
}: PriceHistoryTabProps) {
  const [scopeFilter, setScopeFilter] = useState<string>(
    isOwner ? "all" : `branch:${defaultBranchId || branches[0]?.id || ""}`
  );
  const [entityFilter, setEntityFilter] = useState<"all" | "item" | "variant">("all");
  const [logs, setLogs] = useState<PriceAuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const hasLoadedRef = useRef(false);

  const loadLogs = useCallback(async (isManual = false) => {
    if (!hasLoadedRef.current) {
      setLoading(true);
      setError("");
    } else if (isManual) {
      setRefreshing(true);
    }
    try {
      const qs = new URLSearchParams({ limit: "100" });
      if (scopeFilter === "global") {
        qs.set("scope", "global");
      } else if (scopeFilter.startsWith("branch:")) {
        qs.set("scope", "branch");
        qs.set("branchId", scopeFilter.slice("branch:".length));
      } else {
        qs.set("scope", "all");
      }
      if (entityFilter !== "all") {
        qs.set("entityType", entityFilter);
      }
      const data = await apiFetch<{ logs: PriceAuditLogEntry[] }>(
        `/admin/v1/pricing/audit-logs?${qs.toString()}`
      );
      setLogs(data.logs || []);
      setError("");
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        setError(err instanceof Error ? err.message : "Failed to load price history.");
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [scopeFilter, entityFilter]);

  useEffect(() => {
    void loadLogs(false);
  }, [loadLogs, refreshToken]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <CustomSelect
            ariaLabel="Filter history by scope"
            value={scopeFilter}
            onChange={setScopeFilter}
            options={[
              ...(isOwner
                ? [
                    { value: "all", label: "All Scopes" },
                    { value: "global", label: "Global Base Prices" },
                  ]
                : []),
              ...branches.map((b) => ({
                value: `branch:${b.id}`,
                label: `Branch: ${b.shortName || b.name}`,
              })),
            ]}
          />
          <CustomSelect
            ariaLabel="Filter history by entity type"
            value={entityFilter}
            onChange={(val) => setEntityFilter(val as "all" | "item" | "variant")}
            options={[
              { value: "all", label: "Items & Variants" },
              { value: "item", label: "Items only" },
              { value: "variant", label: "Variants only" },
            ]}
          />
        </div>
        <button
          type="button"
          disabled={refreshing}
          onClick={() => void loadLogs(true)}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-4 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-60"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Refresh
        </button>
      </div>

      <SurfaceCard className="overflow-hidden p-0">
        {loading ? (
          <div className="p-5">
            <DashboardSkeleton lines={6} />
          </div>
        ) : error ? (
          <div className="p-5">
            <DashboardErrorState message={error} onRetry={() => void loadLogs(true)} />
          </div>
        ) : logs.length === 0 ? (
          <div className="p-5">
            <DashboardEmptyState
              title="No price changes recorded yet"
              description="Every base-price edit, branch override, and bulk update is logged immutably here."
            />
          </div>
        ) : (
          <div className="divide-y divide-border text-xs">
            {logs.map((entry) => {
              const delta = formatDeltaBadge(entry.previousRate, entry.newRate);
              return (
                <div
                  key={entry.id}
                  className="flex flex-col justify-between gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold text-ink">
                        {entry.itemName || entry.entityId}
                        {entry.variantLabel ? ` · ${entry.variantLabel}` : ""}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          entry.branchId
                            ? "bg-brand-soft text-brand"
                            : "bg-subtle text-ink"
                        }`}
                      >
                        {entry.branchId ? entry.branchName || entry.branchId : "Global"}
                      </span>
                      <span className="rounded-full border border-border bg-card px-2 py-0.5 text-[10px] font-medium text-muted">
                        {formatActionLabel(entry.action)}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted">
                      By <strong className="font-medium text-ink">{entry.actorEmail}</strong>
                      {entry.reason ? ` · "${entry.reason}"` : ""}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end sm:gap-1">
                    <div className="flex items-center gap-1.5 font-bold tabular-nums">
                      <span className="text-muted line-through">
                        {formatRate(entry.previousRate)}
                      </span>
                      <span className="text-muted">→</span>
                      <span className="text-sm text-ink">{formatRate(entry.newRate)}</span>
                      {delta && (
                        <span className="rounded-full bg-brand-soft px-1.5 py-0.5 text-[10px] font-bold text-brand">
                          {delta}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] tabular-nums text-muted">
                      {new Date(entry.createdAt).toLocaleString("en-IN", {
                        timeZone: "Asia/Kolkata",
                      })}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SurfaceCard>
    </div>
  );
}
