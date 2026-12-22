"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { AdminProvider } from "@/components/AdminProvider";
import { AdminShell } from "@/components/AdminShell";

export function AdminGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/accept-invite") {
    return <main className="min-h-screen bg-page px-4 text-ink">{children}</main>;
  }
  return (
    <AdminProvider>
      <AdminShell>{children}</AdminShell>
    </AdminProvider>
  );
}
