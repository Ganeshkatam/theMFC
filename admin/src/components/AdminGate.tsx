"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { AdminProvider } from "@/components/AdminProvider";
import { AdminShell } from "@/components/AdminShell";

const INDEPENDENT_WORKSPACE_PREFIXES = [
  "/owner",
  "/manager",
  "/operations",
  "/kitchen",
  "/access-pending",
];

function isIndependentWorkspacePath(pathname: string): boolean {
  return INDEPENDENT_WORKSPACE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function AdminGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  if (pathname === "/accept-invite") {
    return <main className="min-h-screen bg-page px-4 text-ink">{children}</main>;
  }

  if (isIndependentWorkspacePath(pathname)) {
    return <AdminProvider>{children}</AdminProvider>;
  }

  return (
    <AdminProvider>
      <AdminShell>{children}</AdminShell>
    </AdminProvider>
  );
}
