import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { apiFetch } from "@/lib/api/client";
import { OrderSchema } from "@/lib/api/schemas";
import { OrderTrackingClient } from "./OrderTrackingClient";

const OrderResponseSchema = z.object({
  order: OrderSchema,
  redacted: z.boolean().optional(),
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
  const result = await apiFetch(
    `/orders/${encodeURIComponent(orderId)}`,
    OrderResponseSchema
  );

  if (!result.ok) {
    notFound();
  }

  return (
    <OrderTrackingClient
      initialOrder={result.data.order}
      initialRedacted={result.data.redacted ?? true}
    />
  );
}
