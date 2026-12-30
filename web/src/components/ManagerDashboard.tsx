"use client";

import React from "react";
import Link from "next/link";
import { Shield } from "lucide-react";

export function ManagerDashboard() {
  const rawAdminUrl = process.env.NEXT_PUBLIC_ADMIN_URL?.trim() || "";
  const adminUrl =
    rawAdminUrl ||
    (process.env.NODE_ENV !== "production" ? "http://localhost:3001" : "");

  return (
    <div className="mx-auto max-w-md rounded-[16px] border border-border-warm bg-white p-8 text-center shadow-xs">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-[10px] bg-saffron text-white">
        <Shield className="h-6 w-6" />
      </div>
      <h2 className="font-serif text-2xl font-bold text-charcoal">
        MFC Admin Portal
      </h2>
      <p className="mt-2 text-sm text-grey">
        Store operations, order management, staff access, and audit logs are hosted on the dedicated MFC Admin portal with session-based authentication.
      </p>
      {adminUrl ? (
        <a
          href={adminUrl}
          className="mt-6 inline-flex min-h-[44px] w-full items-center justify-center rounded-[10px] bg-saffron px-5 py-2.5 text-sm font-semibold text-white hover:bg-saffron-deep"
        >
          Open MFC Admin
        </a>
      ) : (
        <p className="mt-6 rounded-[10px] border border-border-warm bg-[#FFF9F3] px-4 py-3 text-xs font-medium text-[#6E5C50]">
          Admin portal URL is not configured in this environment.
        </p>
      )}
      <Link
        href="/"
        className="mt-3 block text-xs font-medium text-grey hover:text-saffron"
      >
        Back to Storefront
      </Link>
    </div>
  );
}
