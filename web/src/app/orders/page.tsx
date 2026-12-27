import type { Metadata } from "next";
import { readStoreSafe } from "@/lib/store";
import { OrdersClient, type OrderMenuLookupItem } from "./OrdersClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My Orders",
  description: "Track your orders, view past orders, and reorder your favourites from Manikanta Food Court.",
};

export default async function OrdersPage() {
  const storeResult = await readStoreSafe();
  const menuItems: OrderMenuLookupItem[] = storeResult.ok
    ? storeResult.data.menu.map((item) => ({
        id: item.id,
        name: item.name,
        category: item.category,
        imageUrl: item.imageUrl,
        rate: item.rate,
        available: item.available,
        unit: item.unit,
      }))
    : [];

  return <OrdersClient menuItems={menuItems} />;
}
