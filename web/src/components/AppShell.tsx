"use client";

import React, { Suspense } from "react";
import { usePathname } from "next/navigation";
import { MotionConfig } from "framer-motion";
import { CartProvider } from "./CartContext";
import { CustomerAuthProvider } from "./CustomerAuthContext";
import { LocationProvider } from "./LocationContext";
import { LocationPickerModal } from "./LocationPickerModal";
import { SiteHeader } from "./SiteHeader";
import { CartDrawer } from "./CartDrawer";
import { CookieBanner } from "./CookieBanner";
import { DeploymentNotifier } from "./DeploymentNotifier";
import { QueryProvider } from "./QueryProvider";
import { CataloguePatchProvider } from "./CataloguePatchContext";
import { StoreSyncPoller } from "./StoreSyncPoller";
import { MobileStickyBar } from "./MobileStickyBar";
import { PageSkeleton } from "./feedback/PageSkeleton";
import { StorefrontPageSkeleton } from "./feedback/RouteSkeletons";
import { RouteTransitionLoader } from "./feedback/RouteTransitionLoader";
import { ToastProvider } from "./feedback/ToastProvider";
import { AuthRouteShell } from "./auth/AuthRouteShell";
import type { MegaMenuItem } from "./MenuMegaDropdown";
import type { Branch, BrandInfo, MenuCategory } from "@/lib/types";

const AUTH_ROUTES = ["/login", "/register", "/verify-email", "/reset-password"] as const;

export function AppShell({
  brand,
  branches,
  categories = [],
  menuItems = [],
  storeUpdatedAt = "",
  isAdminSurface = false,
  children,
  footer,
}: {
  brand: BrandInfo;
  branches: Branch[];
  categories?: MenuCategory[];
  menuItems?: MegaMenuItem[];
  storeUpdatedAt?: string;
  isAdminSurface?: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const pathname = usePathname() || "";
  const isAuthRoute = AUTH_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );
  const flagshipPhone = branches[0]?.primaryPhone ?? "";

  if (isAdminSurface) {
    return (
      <MotionConfig reducedMotion="user">
        <ToastProvider positionClassName="bottom-6 left-4 right-4 sm:bottom-6 sm:left-auto sm:right-6 sm:w-full sm:max-w-sm">
        <CartProvider>
          <div className="flex min-h-screen flex-col bg-cream">
            <header className="border-b border-gold/25 bg-saffron text-cream">
              <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between px-4 sm:px-6 lg:px-8">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-gold/60 bg-saffron-deep font-serif text-sm font-bold text-gold">
                    MFC
                  </span>
                  <div>
                    <span className="font-serif text-lg font-bold text-cream">
                      MFC Admin
                    </span>
                    <span className="ml-2 text-xs text-gold/90">
                      Operations
                    </span>
                  </div>
                </div>
                <span className="text-xs font-medium text-cream/80">
                  {brand.shortName}
                </span>
              </div>
            </header>
            <main className="flex-1">{children}</main>
          </div>
        </CartProvider>
        </ToastProvider>
      </MotionConfig>
    );
  }

  if (isAuthRoute) {
    return (
      <MotionConfig reducedMotion="user">
        <ToastProvider positionClassName="bottom-6 left-4 right-4 sm:bottom-6 sm:left-auto sm:right-6 sm:w-full sm:max-w-sm">
        <CustomerAuthProvider>
          <div className="flex min-h-screen flex-col bg-[#FCF6EA] lg:h-dvh lg:overflow-hidden">
            <Suspense fallback={null}>
              <RouteTransitionLoader variant="auth" />
            </Suspense>
            <Suspense fallback={<PageSkeleton variant="auth" label="Loading your account screen..." />}>
              <AuthRouteShell>{children}</AuthRouteShell>
            </Suspense>
          </div>
        </CustomerAuthProvider>
        </ToastProvider>
      </MotionConfig>
    );
  }

  return (
    <QueryProvider>
      <CataloguePatchProvider>
      <MotionConfig reducedMotion="user">
        <ToastProvider>
        <CustomerAuthProvider>
        <LocationProvider>
          <CartProvider>
            <div className="flex min-h-screen flex-col">
              <SiteHeader
                brand={brand}
                branches={branches}
                categories={categories}
                menuItems={menuItems}
              />
              <Suspense fallback={null}>
                <RouteTransitionLoader />
              </Suspense>
              <main className="min-h-[75vh] flex-1">
                <Suspense fallback={<StorefrontPageSkeleton />}>{children}</Suspense>
              </main>
              {footer}
              <CartDrawer branches={branches} />
              <LocationPickerModal branches={branches} />
              <CookieBanner />
              <DeploymentNotifier />
              <StoreSyncPoller initialUpdatedAt={storeUpdatedAt} />
              <MobileStickyBar primaryPhone={flagshipPhone} />
            </div>
          </CartProvider>
        </LocationProvider>
        </CustomerAuthProvider>
        </ToastProvider>
      </MotionConfig>
      </CataloguePatchProvider>
    </QueryProvider>
  );
}
