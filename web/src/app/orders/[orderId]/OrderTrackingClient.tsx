"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { getPublicApiBase } from "@/lib/env";
import type { OrderRecord } from "@/lib/api/schemas";

interface OrderTrackingClientProps {
  initialOrder: OrderRecord;
  initialRedacted: boolean;
}

export function OrderTrackingClient({
  initialOrder,
  initialRedacted,
}: OrderTrackingClientProps) {
  const [order, setOrder] = useState<OrderRecord>(initialOrder);
  const [redacted, setRedacted] = useState<boolean>(initialRedacted);

  useEffect(() => {
    let token = "";
    try {
      token = window.sessionStorage.getItem(`mfc_order_token_${initialOrder.id}`) || "";
    } catch {
      return;
    }
    if (!token) return;

    let cancelled = false;
    const loadAuthorized = async () => {
      try {
        const res = await fetch(
          `${getPublicApiBase()}/orders/${encodeURIComponent(initialOrder.id)}`,
          {
            headers: { "X-Order-Token": token },
            cache: "no-store",
          }
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          order?: OrderRecord;
          redacted?: boolean;
        };
        if (data.order && !cancelled) {
          setOrder(data.order);
          setRedacted(Boolean(data.redacted));
        }
      } catch {
        // Keep initial server tracking view
      }
    };

    void loadAuthorized();
    return () => {
      cancelled = true;
    };
  }, [initialOrder.id]);

  const badgeStatus =
    order.status === "CANCELLED"
      ? "Error"
      : order.status === "DELIVERED" || order.status === "READY_FOR_PICKUP"
        ? "Success"
        : "Warning";

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mfc-card-shadow rounded-[16px] border border-border-warm bg-surface p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-warm pb-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-grey">
              Order Reference
            </p>
            <h1 className="mt-0.5 font-serif text-3xl font-bold text-charcoal tabular-nums">
              {order.id}
            </h1>
          </div>
          <StatusBadge
            status={badgeStatus}
            label={order.status.replaceAll("_", " ")}
          />
        </div>

        <div className="mt-5 rounded-[12px] border border-border-warm bg-parchment/70 p-4">
          <p className="text-base font-semibold text-charcoal">
            {order.customerMessage}
          </p>
          <p className="mt-1 text-xs text-grey">
            Branch: <strong className="text-charcoal">{order.branchName}</strong>{" "}
            ({order.branchPhone}) · Fulfillment:{" "}
            <strong className="capitalize text-charcoal">
              {order.fulfillment}
            </strong>
          </p>
        </div>

        {!redacted && order.customerName ? (
          <div className="mt-5 rounded-[12px] border border-border-warm bg-white p-4 text-xs text-grey">
            <p className="font-semibold text-charcoal">{order.customerName}</p>
            {order.customerPhone && <p className="mt-0.5">{order.customerPhone}</p>}
            {order.deliveryAddress && (
              <p className="mt-0.5">{order.deliveryAddress}</p>
            )}
            {order.instructions && (
              <p className="mt-1 italic">Note: {order.instructions}</p>
            )}
          </div>
        ) : (
          <p className="mt-4 text-xs text-grey">
            Personal contact and delivery details are hidden on shared tracking links for privacy.
          </p>
        )}

        <h2 className="mt-6 font-serif text-xl font-semibold text-charcoal">
          Items
        </h2>
        <ul className="mt-3 divide-y divide-border-warm text-sm">
          {order.lines.map((line) => (
            <li
              key={line.productId}
              className="flex items-center justify-between gap-3 py-2.5"
            >
              <span>
                {line.quantity} × {line.name}
              </span>
              <span className="font-semibold tabular-nums">
                {line.lineSubtotal !== null
                  ? `₹${line.lineSubtotal}`
                  : line.rateLabel}
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-4 flex items-baseline justify-between border-t border-border-warm pt-4 text-base font-semibold text-charcoal">
          <span>Server Total</span>
          <span className="tabular-nums">
            {order.knownSubtotal > 0
              ? `₹${order.knownSubtotal}${
                  order.hasUnlistedRates ? " + in-store items" : ""
                }`
              : "In-store rates"}
          </span>
        </div>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/menu"
            className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-maroon px-5 py-2.5 text-sm font-semibold text-cream hover:bg-maroon-deep"
          >
            Explore Menu
          </Link>
        </div>
      </div>
    </div>
  );
}
