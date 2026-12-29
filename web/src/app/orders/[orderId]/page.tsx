import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { apiFetch } from "@/lib/api/client";
import { OrderSchema } from "@/lib/api/schemas";
import { readStoreSafe } from "@/lib/store";
import type { OrderMenuLookupItem } from "../OrderDetailPanel";
import { OrderTrackingClient } from "./OrderTrackingClient";

const OrderResponseSchema = z.object({
  order: OrderSchema,
  redacted: z.boolean().optional(),
});

const TrackingResponseSchema = z.object({
  tracking: z.unknown(),
});

export const metadata: Metadata = {
  title: "Track Order",
};

export default async function OrderTrackingPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  const encodedId = encodeURIComponent(orderId);
  const [result, trackingResult, storeResult] = await Promise.all([
    apiFetch(`/orders/${encodedId}`, OrderResponseSchema),
    apiFetch(`/orders/${encodedId}/tracking`, TrackingResponseSchema, { timeoutMs: 4000 }),
    readStoreSafe(),
  ]);

  if (!result.ok) {
    notFound();
  }

  // Pass only menu lookup rows matching items in this order to minimize RSC payload.
  const productIds = new Set(result.data.order.lines.map((l) => l.productId));
  const menuItems: OrderMenuLookupItem[] = storeResult.ok
    ? storeResult.data.menu
        .filter((item) => productIds.has(item.id))
        .map((item) => ({
          id: item.id,
          name: item.name,
          category: item.category,
          imageUrl: item.imageUrl,
          rate: item.rate,
          available: item.available,
          unit: item.unit,
        }))
    : [];

  const initialTracking =
    trackingResult.ok &&
    trackingResult.data.tracking &&
    typeof trackingResult.data.tracking === "object"
      ? (trackingResult.data.tracking as Parameters<typeof OrderTrackingClient>[0]["initialTracking"])
      : null;

  return (
    <OrderTrackingClient
      initialOrder={result.data.order}
      initialRedacted={result.data.redacted ?? true}
      initialTracking={initialTracking}
      menuItems={menuItems}
    />
  );
}
