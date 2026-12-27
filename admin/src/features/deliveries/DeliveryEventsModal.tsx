"use client";

import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import {
  formatDeliveryStatus,
  type DeliveryEventRecord,
  type DeliveryRecord,
} from "./deliveryTypes";

interface DeliveryEventsModalProps {
  delivery: DeliveryRecord | null;
  onClose: () => void;
}

export function DeliveryEventsModal({
  delivery,
  onClose,
}: DeliveryEventsModalProps) {
  const [events, setEvents] = useState<DeliveryEventRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!delivery) return;
    let active = true;
    setLoading(true);
    setError("");
    setEvents([]);
    apiFetch<{ events: DeliveryEventRecord[] }>(
      `/admin/v1/branches/${encodeURIComponent(delivery.branchId)}/deliveries/${encodeURIComponent(delivery.id)}/events`
    )
      .then((res) => {
        if (active) setEvents(res.events || []);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load delivery history.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [delivery]);

  useEffect(() => {
    if (!delivery) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [delivery, onClose]);

  if (!delivery) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delivery-events-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-xs"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-border bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div>
            <h2 id="delivery-events-title" className="text-base font-bold text-ink">
              Delivery History
            </h2>
            <p className="text-xs text-muted">
              {delivery.orderId} · {formatDeliveryStatus(delivery.status)}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close history"
            onClick={onClose}
            className="rounded-full p-1.5 text-muted hover:bg-subtle hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 max-h-[60vh] overflow-y-auto">
          {loading ? (
            <p className="py-6 text-center text-xs text-muted">Loading events…</p>
          ) : error ? (
            <div className="rounded-xl border border-[#F3C8CD] bg-[#FCECED] px-3 py-2 text-xs text-[#991B1B]">
              {error}
            </div>
          ) : events.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted">
              No delivery events recorded yet.
            </p>
          ) : (
            <ol className="space-y-3 border-l-2 border-border pl-4 text-xs">
              {events.map((ev) => (
                <li key={ev.id} className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-brand"
                  />
                  <p className="font-semibold text-ink">
                    {ev.action.replaceAll("_", " ")}{" "}
                    <span className="font-normal text-muted">
                      ({ev.fromStatus ? `${ev.fromStatus} → ` : ""}
                      {ev.toStatus})
                    </span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {ev.actorEmail} ·{" "}
                    {new Date(ev.createdAt).toLocaleString("en-IN", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </p>
                  {ev.reason && (
                    <p className="mt-0.5 text-[11px] italic text-ink/80">
                      Reason: {ev.reason}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
