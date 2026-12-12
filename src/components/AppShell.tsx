"use client";

import React from "react";
import { MotionConfig } from "framer-motion";
import { CartProvider } from "./CartContext";
import { SiteHeader } from "./SiteHeader";
import { CartDrawer } from "./CartDrawer";
import { MobileStickyBar } from "./MobileStickyBar";
import type { Branch, BrandInfo } from "@/lib/types";

export function AppShell({
  brand,
  branches,
  children,
  footer,
}: {
  brand: BrandInfo;
  branches: Branch[];
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  const flagshipPhone = branches[0]?.primaryPhone ?? "";

  return (
    <MotionConfig reducedMotion="user">
      <CartProvider>
        <div className="flex min-h-screen flex-col">
          <SiteHeader brand={brand} />
          <main className="flex-1">{children}</main>
          {footer}
          <CartDrawer branches={branches} />
          <MobileStickyBar primaryPhone={flagshipPhone} />
        </div>
      </CartProvider>
    </MotionConfig>
  );
}
