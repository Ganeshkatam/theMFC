"use client";

import { KitchenBoard } from "@/features/kitchen/KitchenBoard";

export default function KitchenReadyPage() {
  return (
    <KitchenBoard
      mode="kds"
      defaultFilter="READY"
      lockFilter
      title="Ready for Handover"
      subtitle="Completed dishes awaiting pickup, table service, or dispatch."
    />
  );
}
