"use client";

import { KitchenBoard } from "@/features/kitchen/KitchenBoard";

export default function KitchenAllPage() {
  return (
    <KitchenBoard
      mode="kds"
      defaultFilter="ALL"
      hideInlineFilters
      title="All Kitchen Tickets"
      subtitle="Full live queue across Queued, In Preparation, and Ready stations."
    />
  );
}
