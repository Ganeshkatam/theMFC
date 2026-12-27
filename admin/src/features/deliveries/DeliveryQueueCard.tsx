"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, History, Inbox, ListOrdered, MapPin } from "lucide-react";
import { CustomSelect } from "@/components/ui/CustomSelect";
import {
  DashboardErrorState,
  DashboardSkeleton,
} from "@/components/ui/SurfaceCard";
import {
  type Branch,
  formatPaymentMethod,
  formatPaymentStatus,
  paymentStatusBadgeClass,
} from "@/lib/api";
import { getBranchLabel } from "@/lib/branchScope";
import {
  canAssignOrReassign,
  deliveryStatusBadgeClass,
  formatDeliveryStatus,
  formatRelativeTimestamp,
  isRiderOnline,
  type DeliveryRecord,
  type QueueFilterValue,
  type RiderRecord,
} from "./deliveryTypes";

interface DeliveryQueueCardProps {
  title?: string;
  subtitle?: string;
  deliveries: DeliveryRecord[];
  allCountByFilter?: Record<string, number>;
  riders: RiderRecord[];
  branches: Branch[];
  isAllBranchesView: boolean;
  filter: QueueFilterValue;
  onFilterChange: (next: QueueFilterValue) => void;
  showFilterDropdown?: boolean;
  loading: boolean;
  error: string;
  onRetry: () => void;
  canAssign: boolean;
  selectedRiderByDelivery: Record<string, string>;
  onSelectRider: (deliveryId: string, riderId: string) => void;
  onAssign: (delivery: DeliveryRecord) => Promise<void>;
  assigningDeliveryId: string | null;
  onViewEvents: (delivery: DeliveryRecord) => void;
  emptyTitle?: string;
  emptyDescription?: string;
}

export function DeliveryQueueCard({
  title = "Delivery Queue",
  subtitle = "Orders ready for rider assignment.",
  deliveries,
  riders,
  branches,
  isAllBranchesView,
  filter,
  onFilterChange,
  showFilterDropdown = true,
  loading,
  error,
  onRetry,
  canAssign,
  selectedRiderByDelivery,
  onSelectRider,
  onAssign,
  assigningDeliveryId,
  onViewEvents,
  emptyTitle = "No deliveries in queue",
  emptyDescription = "Accepted orders will appear here for rider assignment.",
}: DeliveryQueueCardProps) {
  const filterOptions = [
    { value: "live", label: `Live (${filter === "live" ? deliveries.length : "Active"})` },
    { value: "UNASSIGNED", label: "Unassigned" },
    { value: "ASSIGNED", label: "Assigned" },
    { value: "ACCEPTED", label: "Accepted" },
    { value: "PICKED_UP", label: "Picked Up" },
    { value: "DELIVERED", label: "Delivered" },
    { value: "CANCELLED", label: "Cancelled" },
    { value: "all", label: "All Deliveries" },
  ];

  return (
    <section className="flex h-full flex-col rounded-2xl border border-border bg-white p-5 shadow-[0_1px_6px_rgba(28,31,38,0.03)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
            <ListOrdered className="h-4 w-4" aria-hidden={true} />
          </span>
          <div>
            <h2 className="text-base font-bold tracking-tight text-ink">{title}</h2>
            <p className="text-xs text-muted">{subtitle}</p>
          </div>
        </div>

        {showFilterDropdown && (
          <CustomSelect
            ariaLabel="Filter delivery queue"
            value={filter}
            onChange={(val) => onFilterChange(val as QueueFilterValue)}
            options={filterOptions}
          />
        )}
      </div>

      <div className="mt-4 flex-1">
        {loading ? (
          <DashboardSkeleton lines={4} />
        ) : error ? (
          <DashboardErrorState message={error} onRetry={onRetry} />
        ) : deliveries.length === 0 ? (
          <div className="flex h-full min-h-[180px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-[#FCF9F6] px-5 py-8 text-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-muted shadow-xs">
              <Inbox className="h-5 w-5" aria-hidden={true} />
            </span>
            <p className="mt-3 text-sm font-bold text-ink">{emptyTitle}</p>
            <p className="mt-1 max-w-sm text-xs text-muted">{emptyDescription}</p>
            <Link
              href="/orders"
              className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-brand/40 bg-brand-soft/60 px-4 py-1.5 text-xs font-semibold text-brand transition hover:bg-brand hover:text-white"
            >
              <span>View Orders</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden={true} />
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-border/80">
            {deliveries.map((d) => {
              const eligibleBranchRiders = riders.filter(
                (r) => r.branchId === d.branchId && isRiderOnline(r)
              );
              const assignable = canAssign && canAssignOrReassign(d.status);
              const busy = assigningDeliveryId === d.id;

              return (
                <div
                  key={d.id}
                  className="flex flex-col justify-between gap-3 py-3.5 first:pt-1 last:pb-1 xl:flex-row xl:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold text-ink">{d.orderId}</span>
                      {isAllBranchesView && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-border bg-page px-2 py-0.5 text-[10px] font-semibold text-ink">
                          <MapPin className="h-2.5 w-2.5 text-brand" aria-hidden={true} />
                          {getBranchLabel(branches, d.branchId)}
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${deliveryStatusBadgeClass(d.status)}`}
                      >
                        {formatDeliveryStatus(d.status)}
                      </span>
                      {d.knownSubtotal !== null && d.knownSubtotal > 0 && (
                        <span className="text-xs font-bold tabular-nums text-ink">
                          ₹{d.knownSubtotal}
                          {d.hasUnlistedRates ? "+" : ""}
                        </span>
                      )}
                      <span className="rounded-full bg-subtle px-2 py-0.5 text-[10px] font-semibold text-ink">
                        {formatPaymentMethod(d.paymentMethod || "cod")}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${paymentStatusBadgeClass(d.paymentStatus)}`}
                      >
                        {formatPaymentStatus(d.paymentStatus)}
                      </span>
                    </div>

                    <p className="text-xs text-muted">
                      {d.customerName || "Customer"}
                      {d.customerPhone ? ` · ${d.customerPhone}` : ""} ·{" "}
                      <span className={d.riderName ? "font-medium text-ink" : "font-medium text-[#9E5705]"}>
                        {d.riderName ? `Rider: ${d.riderName}` : "Unassigned"}
                      </span>
                      {d.updatedAt ? ` · ${formatRelativeTimestamp(d.updatedAt)}` : ""}
                    </p>

                    {d.deliveryAddress && (
                      <p className="truncate text-xs text-muted" title={d.deliveryAddress}>
                        {d.deliveryAddress}
                      </p>
                    )}

                    {d.lines && d.lines.length > 0 && (
                      <p className="text-[11px] text-ink/90">
                        {d.lines.map((l) => `${l.quantity} × ${l.name}`).join(", ")}
                      </p>
                    )}

                    {d.instructions && (
                      <p className="text-[11px] italic text-muted">
                        Note: {d.instructions}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {assignable && (
                      <>
                        <div className="min-w-[175px]">
                          <CustomSelect
                            variant="field"
                            ariaLabel={`Choose rider for ${d.orderId}`}
                            value={selectedRiderByDelivery[d.id] || ""}
                            placeholder={
                              eligibleBranchRiders.length === 0
                                ? "No online riders"
                                : "Choose online rider…"
                            }
                            disabled={eligibleBranchRiders.length === 0 || busy}
                            onChange={(val) => onSelectRider(d.id, val)}
                            options={eligibleBranchRiders.map((r) => ({
                              value: r.id,
                              label: r.name,
                            }))}
                            triggerClassName="bg-page text-ink hover:bg-subtle/70 py-1.5 text-xs"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={busy || !selectedRiderByDelivery[d.id]}
                          onClick={() => void onAssign(d)}
                          className="rounded-xl bg-brand px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {busy
                            ? "Saving…"
                            : d.currentRiderId
                            ? "Reassign"
                            : "Assign"}
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => onViewEvents(d)}
                      aria-label={`View delivery events for ${d.orderId}`}
                      className="inline-flex items-center gap-1 rounded-xl border border-border bg-white px-2.5 py-2 text-xs font-semibold text-ink transition hover:bg-subtle"
                    >
                      <History className="h-3.5 w-3.5 text-muted" aria-hidden={true} />
                      <span className="hidden sm:inline">History</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
