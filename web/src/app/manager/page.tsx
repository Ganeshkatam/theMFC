import type { Metadata } from "next";
import { ManagerDashboard } from "@/components/ManagerDashboard";

export const metadata: Metadata = {
  title: "MFC Admin Portal",
  robots: { index: false, follow: false },
};

export default function ManagerPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <ManagerDashboard />
    </div>
  );
}

