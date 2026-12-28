"use client";

import { KitchenBoard } from "@/features/kitchen/KitchenBoard";

export default function KitchenPreparingPage() {
  return (
    <KitchenBoard
      mode="kds"
      defaultFilter="IN_PREPARATION"
      lockFilter
      title="Preparing Now"
      subtitle="Tickets actively on the line. Mark Ready when plating is complete."
    />
  );
}
