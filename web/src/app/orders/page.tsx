import type { Metadata } from "next";
import { OrdersClient } from "./OrdersClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your Orders",
  description: "View and track your Manikanta Food Court orders.",
};

export default function OrdersPage() {
  return <OrdersClient />;
}
