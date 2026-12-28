import { KitchenBoard } from "@/features/kitchen/KitchenBoard";

export default function ManagerKitchenMonitorPage() {
  return (
    <KitchenBoard
      mode="monitor"
      defaultFilter="ALL"
      title="Kitchen Monitor"
      subtitle="Read-only live view of branch kitchen tickets. Transitions are restricted to Kitchen Staff."
    />
  );
}
