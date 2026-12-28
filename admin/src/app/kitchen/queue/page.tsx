"use client";

import { KitchenBoard } from "@/features/kitchen/KitchenBoard";

export default function KitchenQueuePage() {
  return (
    <KitchenBoard
      mode="kds"
      defaultFilter="QUEUED"
      lockFilter
      title="Kitchen Queue"
      subtitle="Newly accepted tickets waiting to start preparation."
    />
  );
}
