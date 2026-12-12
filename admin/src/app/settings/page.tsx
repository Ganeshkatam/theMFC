import React, { Suspense } from "react";
import { SettingsView } from "@/components/views/SettingsView";
import { DashboardSkeleton } from "@/components/ui/SurfaceCard";

export default function SettingsPage() {
  return (
    <Suspense fallback={<DashboardSkeleton lines={6} />}>
      <SettingsView />
    </Suspense>
  );
}
