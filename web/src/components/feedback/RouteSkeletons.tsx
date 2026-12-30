import React from "react";

function SkeletonBlock({
  className = "",
}: {
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`mfc-shimmer rounded-xl ${className}`}
    />
  );
}

function SkeletonShell({
  label,
  bgClass = "bg-[#FFF9F3]",
  children,
}: {
  label: string;
  bgClass?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      aria-label={label}
      className={`min-h-[75vh] w-full ${bgClass}`}
    >
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

/** Matches the homepage hero layout, categories bento, and popular dishes rail using a neutral light skeleton (no dark hero color background). */
export function HomePageSkeleton() {
  return (
    <SkeletonShell label="Loading Manikanta Food Court" bgClass="bg-[#FFF9F3]">
      {/* 1. Neutral Light Hero Skeleton */}
      <section
        aria-hidden="true"
        className="relative flex min-h-[100svh] w-full flex-col justify-center overflow-hidden border-b border-[#EFE3D7] bg-[#FFF9F3] pt-[78px]"
      >
        <div className="relative z-10 grid w-full flex-1 grid-cols-1 items-center gap-8 px-4 pb-16 pt-6 sm:px-8 sm:pb-20 sm:pt-10 lg:grid-cols-12 lg:gap-6 lg:px-12 xl:px-16">
          {/* Left editorial stack */}
          <div className="lg:col-span-5">
            <SkeletonBlock className="h-[3px] w-16 rounded-full" />
            <div className="mt-5 space-y-3">
              <SkeletonBlock className="h-10 w-[62%] rounded-2xl sm:h-12 xl:h-14" />
              <SkeletonBlock className="h-10 w-[88%] rounded-2xl sm:h-12 xl:h-14" />
            </div>
            <div className="mt-5 space-y-2.5">
              <SkeletonBlock className="h-4 w-[90%] rounded-full" />
              <SkeletonBlock className="h-4 w-[66%] rounded-full" />
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-3 sm:mt-8">
              <SkeletonBlock className="h-12 w-40 rounded-full sm:w-44" />
              <SkeletonBlock className="h-12 w-36 rounded-full border border-[#EFE3D7] sm:w-40" />
            </div>

            <div className="mt-8 grid max-w-lg grid-cols-3 divide-x divide-[#EFE3D7] sm:mt-11">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex flex-col items-center gap-2 px-3">
                  <SkeletonBlock className="h-7 w-7 rounded-full" />
                  <SkeletonBlock className="h-3 w-16 rounded-full" />
                  <SkeletonBlock className="h-2.5 w-12 rounded-full" />
                </div>
              ))}
            </div>
          </div>

          {/* Right platter composition placeholder */}
          <div className="relative flex items-center justify-center lg:col-span-7">
            <div className="relative flex aspect-[4/3] w-full max-w-[600px] items-center justify-center">
              <SkeletonBlock className="h-[72%] w-[72%] rounded-full border border-[#EFE3D7]" />
              <SkeletonBlock className="absolute bottom-8 left-4 hidden h-[28%] w-[28%] rounded-full border border-[#EFE3D7] sm:block" />
              <SkeletonBlock className="absolute right-6 top-8 hidden h-[26%] w-[26%] rounded-full border border-[#EFE3D7] sm:block" />
            </div>
          </div>
        </div>
      </section>

      {/* 2. Categories Bento Skeleton */}
      <section aria-hidden="true" className="mx-auto w-full max-w-[1440px] px-5 py-12 sm:px-8 lg:px-12 xl:px-16">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)]">
          <div className="space-y-4">
            <SkeletonBlock className="h-3.5 w-32 rounded-full" />
            <div className="space-y-2.5">
              <SkeletonBlock className="h-9 w-56" />
              <SkeletonBlock className="h-9 w-48" />
            </div>
            <SkeletonBlock className="h-4 w-full max-w-xs rounded-full" />
            <SkeletonBlock className="h-4 w-4/5 max-w-xs rounded-full" />
            <SkeletonBlock className="mt-3 h-12 w-40 rounded-full" />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-[235px_minmax(0,1fr)]">
            <SkeletonBlock className="h-[196px] rounded-3xl sm:h-[224px] md:h-[360px]" />
            <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <SkeletonBlock
                  key={i}
                  className="h-[136px] rounded-2xl sm:h-[164px] md:h-[172px]"
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 3. Popular This Week Rail Skeleton */}
      <section aria-hidden="true" className="mx-auto w-full max-w-[1440px] px-5 pb-16 pt-2 sm:px-8 lg:px-12 xl:px-16">
        <div className="mb-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-7 w-1.5 rounded-full bg-[#EA580C]/45" />
            <SkeletonBlock className="h-8 w-52" />
          </div>
          <SkeletonBlock className="h-5 w-20 rounded-full" />
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 lg:gap-4">
          {[0, 1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className={`rounded-2xl border border-[#EFE3D7] bg-white p-2.5 ${
                i >= 2 ? "hidden sm:block" : ""
              } ${i >= 3 ? "sm:hidden lg:block" : ""}`}
            >
              <SkeletonBlock className="aspect-[4/3] w-full rounded-xl" />
              <SkeletonBlock className="mt-3 h-4 w-3/4" />
              <div className="mt-3 flex items-center justify-between">
                <SkeletonBlock className="h-4 w-12" />
                <SkeletonBlock className="h-8 w-16 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </section>
    </SkeletonShell>
  );
}

/** Fallback in-flow skeleton used by root app/loading.tsx and AppShell storefront Suspense. */
export function StorefrontPageSkeleton() {
  return (
    <SkeletonShell label="Loading page">
      <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6 lg:px-12 lg:py-10">
        <div className="space-y-3">
          <SkeletonBlock className="h-4 w-28 rounded-full" />
          <SkeletonBlock className="h-10 w-64 max-w-[80%]" />
          <SkeletonBlock className="h-4 w-96 max-w-full" />
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="rounded-2xl border border-[#EFE3D7] bg-white p-4 shadow-[0_4px_14px_rgba(36,19,9,0.03)]"
            >
              <SkeletonBlock className="aspect-[4/3] w-full rounded-xl" />
              <SkeletonBlock className="mt-3.5 h-5 w-3/4" />
              <SkeletonBlock className="mt-2 h-3.5 w-1/2" />
              <div className="mt-4 flex items-center justify-between">
                <SkeletonBlock className="h-5 w-16" />
                <SkeletonBlock className="h-9 w-24 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </SkeletonShell>
  );
}

/** Matches /menu, /menu/[category], /food-court, and /search. */
export function MenuPageSkeleton() {
  return (
    <SkeletonShell label="Loading menu" bgClass="bg-white">
      <div className="h-[156px] w-full bg-[#2B1208] sm:h-[190px] md:h-[265px] lg:h-[305px]">
        <div className="mx-auto flex h-full max-w-[1440px] flex-col justify-center gap-3 px-4 sm:px-6 md:px-8 lg:px-12">
          <div className="h-9 w-48 rounded-2xl bg-white/15 sm:h-12 sm:w-64" />
          <div className="h-4 w-80 max-w-full rounded-full bg-white/12" />
          <div className="mt-1 hidden gap-4 sm:flex">
            <div className="h-4 w-28 rounded-full bg-white/12" />
            <div className="h-4 w-32 rounded-full bg-white/12" />
            <div className="h-4 w-24 rounded-full bg-white/12" />
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-6 sm:py-8 lg:px-12">
        {/* Active offers strip skeleton */}
        <div className="no-scrollbar flex gap-3 overflow-hidden">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-[116px] w-[280px] shrink-0 rounded-2xl border border-[#E4E4E7] bg-[#FAFAFA] p-3.5 lg:flex-1"
            >
              <SkeletonBlock className="h-5 w-20 rounded-full" />
              <SkeletonBlock className="mt-3 h-4 w-40" />
              <SkeletonBlock className="mt-5 h-6 w-24 rounded-lg" />
            </div>
          ))}
        </div>

        {/* Category pills above search + filter pills (matches MenuExplorer) */}
        <div className="no-scrollbar flex gap-2.5 overflow-hidden pb-1">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <SkeletonBlock key={i} className="h-[42px] w-28 shrink-0 rounded-full" />
          ))}
        </div>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <SkeletonBlock className="h-11 w-full rounded-full lg:max-w-[400px]" />
          <div className="flex flex-wrap gap-2">
            <SkeletonBlock className="h-[42px] w-24 rounded-full" />
            <SkeletonBlock className="h-[42px] w-28 rounded-full" />
            <SkeletonBlock className="h-[42px] w-32 rounded-full" />
            <SkeletonBlock className="h-[42px] w-20 rounded-full" />
          </div>
        </div>

        {/* Dish cards (matches 2 / 3 / 5 column MenuExplorer grid) */}
        <div className="grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-3 lg:grid-cols-5">
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
            <div
              key={i}
              className="rounded-[16px] border border-[#E4E4E7] bg-white p-1.5 sm:rounded-[20px] sm:p-2.5"
            >
              <SkeletonBlock className="aspect-[4/3] w-full rounded-[12px] sm:rounded-[14px]" />
              <SkeletonBlock className="mt-2.5 h-4 w-3/4" />
              <SkeletonBlock className="mt-1.5 h-3 w-full" />
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <SkeletonBlock className="h-5 w-14" />
                <SkeletonBlock className="h-[30px] w-16 rounded-full sm:h-[34px]" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </SkeletonShell>
  );
}

/** Matches /orders master-detail desktop and mobile list layouts. */
export function OrdersPageSkeleton() {
  return (
    <SkeletonShell label="Loading your orders">
      {/* Mobile header */}
      <div className="flex items-center justify-between border-b border-[#EFE3D7] px-4 py-3 md:hidden">
        <div className="flex items-center gap-2.5">
          <SkeletonBlock className="h-9 w-9 rounded-full" />
          <SkeletonBlock className="h-6 w-28" />
        </div>
        <SkeletonBlock className="h-9 w-9 rounded-full" />
      </div>

      {/* Desktop hero */}
      <div className="hidden h-[205px] w-full bg-[#9A3312] md:block lg:h-[235px]">
        <div className="mx-auto flex h-full max-w-[1440px] flex-col justify-center gap-3 px-6 lg:px-10">
          <div className="h-10 w-52 rounded-2xl bg-white/18" />
          <div className="h-4 w-80 max-w-full rounded-full bg-white/14" />
        </div>
      </div>

      <div className="mx-auto max-w-[1440px] px-4 pt-5 pb-16 sm:px-6 lg:px-10 lg:pt-7">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-2 overflow-hidden">
            {[0, 1, 2, 3].map((i) => (
              <SkeletonBlock key={i} className="h-9 w-24 shrink-0 rounded-full" />
            ))}
          </div>
          <SkeletonBlock className="h-10 w-full rounded-full sm:w-64" />
        </div>

        <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(340px,410px)_1fr]">
          <div className="space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="flex items-center gap-3.5 rounded-2xl border border-[#EFE3D7] bg-white p-3.5 sm:p-4"
              >
                <SkeletonBlock className="h-14 w-14 shrink-0 rounded-xl" />
                <div className="flex-1 space-y-2">
                  <div className="flex justify-between gap-2">
                    <SkeletonBlock className="h-4 w-28" />
                    <SkeletonBlock className="h-4 w-12" />
                  </div>
                  <div className="flex justify-between gap-2">
                    <SkeletonBlock className="h-3 w-24" />
                    <SkeletonBlock className="h-5 w-20 rounded-full" />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden rounded-3xl border border-[#EFE3D7] bg-white p-6 lg:block">
            <div className="flex items-center justify-between border-b border-[#F3E9DE] pb-4">
              <div className="flex items-center gap-3">
                <SkeletonBlock className="h-11 w-11 rounded-2xl" />
                <div className="space-y-2">
                  <SkeletonBlock className="h-6 w-48" />
                  <SkeletonBlock className="h-3.5 w-36" />
                </div>
              </div>
              <SkeletonBlock className="h-7 w-24 rounded-full" />
            </div>
            <div className="mt-6 flex items-center justify-between gap-3">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="flex flex-1 flex-col items-center gap-2">
                  <SkeletonBlock className="h-8 w-8 rounded-full" />
                  <SkeletonBlock className="h-3 w-16" />
                </div>
              ))}
            </div>
            <SkeletonBlock className="mt-6 h-16 w-full rounded-2xl" />
            <div className="mt-6 space-y-3 border-t border-[#F3E9DE] pt-5">
              {[0, 1].map((i) => (
                <div key={i} className="flex items-center gap-3">
                  <SkeletonBlock className="h-12 w-12 rounded-xl" />
                  <SkeletonBlock className="h-4 flex-1" />
                  <SkeletonBlock className="h-4 w-14" />
                </div>
              ))}
            </div>
            <SkeletonBlock className="mt-6 h-12 w-full rounded-xl" />
            <div className="mt-6 grid grid-cols-2 gap-3">
              <SkeletonBlock className="h-12 rounded-2xl" />
              <SkeletonBlock className="h-12 rounded-2xl" />
            </div>
          </div>
        </div>
      </div>
    </SkeletonShell>
  );
}

/** Matches /orders/[orderId]. */
export function OrderTrackingSkeleton() {
  return (
    <SkeletonShell label="Loading order tracking">
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="rounded-[16px] border border-[#EFE3D7] bg-white p-6 shadow-xs sm:p-8">
          <div className="flex items-center justify-between border-b border-[#F3E9DE] pb-5">
            <div className="space-y-2">
              <SkeletonBlock className="h-3 w-28" />
              <SkeletonBlock className="h-8 w-44" />
            </div>
            <SkeletonBlock className="h-8 w-28 rounded-full" />
          </div>
          <SkeletonBlock className="mt-5 h-24 w-full rounded-xl" />
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <SkeletonBlock className="h-20 rounded-xl" />
            <SkeletonBlock className="h-20 rounded-xl" />
          </div>
          <div className="mt-6 space-y-3">
            <SkeletonBlock className="h-5 w-24" />
            <SkeletonBlock className="h-10 w-full" />
            <SkeletonBlock className="h-10 w-full" />
          </div>
        </div>
      </div>
    </SkeletonShell>
  );
}

/** Matches /reservations hero + overlapping Book a Table form + side cards. */
export function ReservationsPageSkeleton() {
  return (
    <SkeletonShell label="Loading table reservations">
      <div className="h-[190px] w-full bg-[#78270a] md:h-[240px] lg:h-[265px]">
        <div className="mx-auto flex h-full max-w-[1440px] flex-col justify-center gap-3 px-5 pb-8 sm:px-8 lg:px-12">
          <div className="h-11 w-64 max-w-[80%] rounded-2xl bg-white/18" />
          <div className="h-4 w-80 max-w-full rounded-full bg-white/14" />
        </div>
      </div>

      <div className="relative z-10 mx-auto -mt-8 max-w-[1440px] px-4 pb-16 sm:-mt-10 sm:px-6 lg:px-12">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.65fr)_minmax(300px,1fr)]">
          <div className="rounded-3xl border border-[#EFE3D7] bg-white p-5 shadow-[0_12px_34px_rgba(36,19,9,0.06)] sm:p-8">
            <div className="flex items-center gap-3.5 pb-6">
              <SkeletonBlock className="h-12 w-12 rounded-2xl" />
              <div className="space-y-2">
                <SkeletonBlock className="h-7 w-40" />
                <SkeletonBlock className="h-3.5 w-56" />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="space-y-2">
                  <SkeletonBlock className="h-3.5 w-24" />
                  <SkeletonBlock className="h-12 w-full rounded-xl" />
                </div>
              ))}
            </div>
            <SkeletonBlock className="mt-5 h-24 w-full rounded-xl" />
            <SkeletonBlock className="mt-6 h-12 w-full rounded-2xl" />
          </div>

          <div className="space-y-5">
            <div className="rounded-3xl border border-[#F3DFCA] bg-[#FCE9D8] p-6">
              <div className="flex items-center gap-4">
                <SkeletonBlock className="h-20 w-20 rounded-2xl bg-[#F4D9C0]" />
                <SkeletonBlock className="h-7 w-32 bg-[#F4D9C0]" />
              </div>
              <div className="mt-5 space-y-2.5">
                <SkeletonBlock className="h-4 w-full bg-[#F4D9C0]" />
                <SkeletonBlock className="h-4 w-5/6 bg-[#F4D9C0]" />
                <SkeletonBlock className="h-4 w-4/5 bg-[#F4D9C0]" />
              </div>
            </div>
            <div className="rounded-3xl border border-[#EFE3D7] bg-white p-6">
              <SkeletonBlock className="h-6 w-48" />
              <div className="mt-4 space-y-2.5">
                <SkeletonBlock className="h-3.5 w-full" />
                <SkeletonBlock className="h-3.5 w-11/12" />
                <SkeletonBlock className="h-3.5 w-3/4" />
              </div>
              <SkeletonBlock className="mt-5 h-10 w-full rounded-2xl" />
            </div>
          </div>
        </div>
      </div>
    </SkeletonShell>
  );
}

/** Matches /account hero banner, dashboard KPI tiles, and two-column panels. */
export function AccountPageSkeleton() {
  return (
    <SkeletonShell label="Loading your account" bgClass="bg-[#FCF6EA]">
      <div className="h-36 w-full bg-[linear-gradient(105deg,#3A1608_0%,#6B290B_55%,#A24112_100%)] sm:h-44" />
      <div className="mx-auto max-w-[1280px] space-y-5 px-4 py-8 sm:px-6 lg:px-10">
        <SkeletonBlock className="h-24 rounded-2xl" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          {[0, 1, 2, 3].map((i) => (
            <SkeletonBlock key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-12">
          <SkeletonBlock className="h-52 rounded-2xl lg:col-span-7" />
          <SkeletonBlock className="h-52 rounded-2xl lg:col-span-5" />
        </div>
      </div>
    </SkeletonShell>
  );
}

/** Matches /branches and /branches/[slug]. */
export function BranchesPageSkeleton() {
  return (
    <SkeletonShell label="Loading branches">
      <div className="mx-auto max-w-[1440px] space-y-8 px-4 py-8 sm:px-6 lg:px-12 lg:py-10">
        <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr_0.9fr] lg:items-center">
          <div className="space-y-3">
            <SkeletonBlock className="h-4 w-24 rounded-full" />
            <SkeletonBlock className="h-11 w-64 max-w-[85%]" />
            <SkeletonBlock className="h-4 w-72 max-w-full" />
            <div className="flex gap-3 pt-2">
              <SkeletonBlock className="h-11 w-32 rounded-full" />
              <SkeletonBlock className="h-11 w-28 rounded-full" />
            </div>
          </div>
          <SkeletonBlock className="h-44 rounded-3xl" />
          <SkeletonBlock className="h-44 rounded-3xl" />
        </div>
        <SkeletonBlock className="h-16 w-full rounded-2xl" />
        <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr]">
          <div className="space-y-4">
            <SkeletonBlock className="h-48 rounded-3xl" />
            <SkeletonBlock className="h-48 rounded-3xl" />
          </div>
          <SkeletonBlock className="h-80 rounded-3xl" />
        </div>
      </div>
    </SkeletonShell>
  );
}

/** Matches /offers. */
export function OffersPageSkeleton() {
  return (
    <SkeletonShell label="Loading offers">
      <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6 lg:px-12 lg:py-10">
        <div className="space-y-3">
          <SkeletonBlock className="h-4 w-24 rounded-full" />
          <SkeletonBlock className="h-10 w-56" />
          <SkeletonBlock className="h-4 w-80 max-w-full" />
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="rounded-3xl border border-[#EFE3D7] bg-white p-5 space-y-3"
            >
              <SkeletonBlock className="h-6 w-24 rounded-full" />
              <SkeletonBlock className="h-6 w-3/4" />
              <SkeletonBlock className="h-4 w-full" />
              <SkeletonBlock className="h-10 w-36 rounded-xl" />
            </div>
          ))}
        </div>
      </div>
    </SkeletonShell>
  );
}

/** Matches /gallery. */
export function GalleryPageSkeleton() {
  return (
    <SkeletonShell label="Loading gallery">
      <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6 lg:px-12 lg:py-10">
        <div className="space-y-3">
          <SkeletonBlock className="h-4 w-24 rounded-full" />
          <SkeletonBlock className="h-10 w-52" />
          <SkeletonBlock className="h-4 w-72 max-w-full" />
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <SkeletonBlock key={i} className="aspect-[4/3] w-full rounded-2xl" />
          ))}
        </div>
      </div>
    </SkeletonShell>
  );
}

/** Matches /cart and /checkout. */
export function CartCheckoutSkeleton() {
  return (
    <SkeletonShell label="Loading checkout">
      <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-8 sm:px-6 lg:px-10">
        <SkeletonBlock className="h-9 w-48" />
        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="flex items-center gap-4 rounded-2xl border border-[#EFE3D7] bg-white p-4"
              >
                <SkeletonBlock className="h-16 w-16 rounded-xl" />
                <div className="flex-1 space-y-2">
                  <SkeletonBlock className="h-4 w-1/2" />
                  <SkeletonBlock className="h-3.5 w-1/3" />
                </div>
                <SkeletonBlock className="h-9 w-24 rounded-full" />
              </div>
            ))}
          </div>
          <div className="rounded-3xl border border-[#EFE3D7] bg-white p-6 space-y-4">
            <SkeletonBlock className="h-6 w-36" />
            <SkeletonBlock className="h-4 w-full" />
            <SkeletonBlock className="h-4 w-5/6" />
            <SkeletonBlock className="h-12 w-full rounded-xl" />
            <SkeletonBlock className="h-12 w-full rounded-2xl" />
          </div>
        </div>
      </div>
    </SkeletonShell>
  );
}

/** Matches /contact, /faq, /our-legacy, and legal policy pages. */
export function ContentPageSkeleton() {
  return (
    <SkeletonShell label="Loading page content">
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6 lg:py-14">
        <div className="space-y-3 border-b border-[#EFE3D7] pb-6">
          <SkeletonBlock className="h-4 w-28 rounded-full" />
          <SkeletonBlock className="h-10 w-72 max-w-[85%]" />
          <SkeletonBlock className="h-4 w-96 max-w-full" />
        </div>
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="rounded-2xl border border-[#EFE3D7] bg-white p-6 space-y-3"
          >
            <SkeletonBlock className="h-6 w-48" />
            <SkeletonBlock className="h-4 w-full" />
            <SkeletonBlock className="h-4 w-11/12" />
            <SkeletonBlock className="h-4 w-4/5" />
          </div>
        ))}
      </div>
    </SkeletonShell>
  );
}
