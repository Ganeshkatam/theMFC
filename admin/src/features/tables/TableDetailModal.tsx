"use client";

import React, { useEffect } from "react";
import {
  Ban,
  Calendar,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  Pencil,
  Play,
  Square,
  X,
} from "lucide-react";
import type { Branch } from "@/lib/api";
import { getBranchLabel } from "@/lib/branchScope";
import {
  TABLE_STATUS_META,
  formatSessionDuration,
  formatTimeShort,
  type DerivedTableState,
  type DineInSession,
  type DiningTable,
} from "./tableTypes";

interface TableDetailModalProps {
  state: DerivedTableState | null;
  branches: Branch[];
  nowMs: number;
  canManageTables: boolean;
  canManageSessions: boolean;
  onClose: () => void;
  onCopyQr: (table: DiningTable) => void;
  onStartSession: (table: DiningTable) => void;
  onViewSession: (session: DineInSession) => void;
  onCloseSession: (session: DineInSession) => Promise<void>;
  onEditTable: (table: DiningTable) => void;
  onToggleAvailability: (table: DiningTable, nextAvailable: boolean) => Promise<void>;
}

export function TableDetailModal({
  state,
  branches,
  nowMs,
  canManageTables,
  canManageSessions,
  onClose,
  onCopyQr,
  onStartSession,
  onViewSession,
  onCloseSession,
  onEditTable,
  onToggleAvailability,
}: TableDetailModalProps) {
  useEffect(() => {
    if (!state) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state, onClose]);

  if (!state) return null;

  const { table, status, activeSession, upcomingReservation } = state;
  const meta = TABLE_STATUS_META[status];
  const qrUrl = `https://mfc.grkone.in/qr/${encodeURIComponent(table.branchId)}?table=${encodeURIComponent(table.tableCode)}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="table-detail-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div className="fixed inset-0 bg-black/45 backdrop-blur-xs" onClick={onClose} />
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-border bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-2 border-b border-border pb-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 id="table-detail-title" className="text-lg font-extrabold text-ink">
                {table.tableCode}
              </h2>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${meta.pillClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} aria-hidden="true" />
                {!table.active ? "Inactive" : meta.label}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-muted">
              {table.label} · {table.capacity} seats · {table.section || "Main Floor"} ·{" "}
              {getBranchLabel(branches, table.branchId)}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="rounded-full p-1.5 text-muted hover:bg-subtle hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-xs">
          {activeSession && (
            <div className="rounded-xl border border-[#F4C4C9] bg-[#FEF2F3] p-3">
              <p className="font-bold text-[#991B1B]">Active Dine-In Session</p>
              <p className="mt-1 tabular-nums text-ink">
                Started {formatTimeShort(activeSession.openedAt)} · Duration{" "}
                {formatSessionDuration(activeSession.openedAt, null, nowMs)} ·{" "}
                {activeSession.guestCount} guests
              </p>
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onViewSession(activeSession);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-white px-3 py-1.5 font-semibold text-ink hover:bg-subtle"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  View Orders
                </button>
                {canManageSessions && (
                  <button
                    type="button"
                    onClick={async () => {
                      await onCloseSession(activeSession);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-error px-3 py-1.5 font-semibold text-white hover:opacity-90"
                  >
                    <Square className="h-3 w-3" aria-hidden="true" />
                    Close Session
                  </button>
                )}
              </div>
            </div>
          )}

          {!activeSession && upcomingReservation && (
            <div className="rounded-xl border border-[#DACDF6] bg-[#F6F2FE] p-3">
              <p className="flex items-center gap-1.5 font-bold text-[#5B21B6]">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                Upcoming Reservation Today
              </p>
              <p className="mt-1 text-ink">
                <span className="font-semibold tabular-nums">
                  {formatTimeShort(upcomingReservation.reservationStart)}
                </span>{" "}
                · {upcomingReservation.customerName || upcomingReservation.guestName || upcomingReservation.referenceCode} ·{" "}
                {upcomingReservation.guestCount} guests ({upcomingReservation.status})
              </p>
            </div>
          )}

          {/* QR Actions */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onCopyQr(table)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-border bg-page px-3 py-2 font-semibold text-ink transition hover:bg-subtle"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Copy QR Link
            </button>
            <a
              href={qrUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-page px-3 py-2 font-semibold text-brand transition hover:bg-brand-soft/60"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Preview QR
            </a>
          </div>

          {/* Primary Ops Actions */}
          <div className="grid grid-cols-1 gap-2 border-t border-border pt-3 sm:grid-cols-2">
            {!activeSession && table.active && table.available && canManageSessions && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartSession(table);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-hover sm:col-span-2"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Start Session
              </button>
            )}

            {canManageTables && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEditTable(table);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full border border-border bg-white px-4 py-2 font-semibold text-ink hover:bg-subtle"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit Table
                </button>

                <button
                  type="button"
                  disabled={Boolean(activeSession)}
                  title={
                    activeSession
                      ? "Close active session before changing service status"
                      : undefined
                  }
                  onClick={async () => {
                    await onToggleAvailability(table, !table.available);
                    onClose();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full border border-border bg-white px-4 py-2 font-semibold text-ink hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {table.available ? (
                    <>
                      <Ban className="h-3.5 w-3.5 text-[#991B1B]" aria-hidden="true" />
                      Mark Out of Service
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                      Return to Service
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
