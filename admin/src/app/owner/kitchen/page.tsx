import { KitchenBoard } from "@/features/kitchen/KitchenBoard";

export default function OwnerKitchenPage() {
  return (
    <KitchenBoard
      mode="owner"
      defaultFilter="ALL"
      title="Kitchen Operations"
      subtitle="Cross-branch live kitchen ticket queue and preparation monitor."
    />
  );
}
