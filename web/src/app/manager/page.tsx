import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ManagerDashboard } from "@/components/ManagerDashboard";

export const metadata: Metadata = {
  title: "MFC Admin Portal",
  robots: { index: false, follow: false },
};

function resolveConfiguredAdminUrl(): string | null {
  const raw = process.env.NEXT_PUBLIC_ADMIN_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export default function ManagerPage() {
  const configuredAdminUrl = resolveConfiguredAdminUrl();
  if (configuredAdminUrl) {
    redirect(configuredAdminUrl);
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <ManagerDashboard />
    </div>
  );
}
