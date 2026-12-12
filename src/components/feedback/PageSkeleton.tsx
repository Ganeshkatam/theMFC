import React from "react";

export function PageSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading content"
      className="mx-auto min-h-[75vh] max-w-[1440px] px-4 py-12 sm:px-6 lg:px-10"
    >
      <div className="space-y-8">
        {/* Hero / Header Skeleton */}
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className="h-6 w-44 animate-pulse rounded-full bg-gray-200" />
            <div className="h-12 w-full max-w-xl animate-pulse rounded-[12px] bg-gray-200" />
            <div className="h-5 w-full max-w-md animate-pulse rounded-[8px] bg-gray-100" />
            <div className="flex gap-3 pt-2">
              <div className="h-11 w-36 animate-pulse rounded-[10px] bg-gray-200" />
              <div className="h-11 w-36 animate-pulse rounded-[10px] bg-gray-100" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:col-span-5">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-[14px] border border-border-warm bg-gray-50"
              />
            ))}
          </div>
        </div>

        <p className="text-xs font-medium text-grey">Loading your menu…</p>

        {/* Menu Grid Skeleton */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-36 animate-pulse rounded-[14px] border border-border-warm bg-gray-50 p-4"
            >
              <div className="h-4 w-24 rounded bg-gray-200" />
              <div className="mt-3 h-5 w-40 rounded bg-gray-200" />
              <div className="mt-6 flex justify-between">
                <div className="h-4 w-20 rounded bg-gray-200" />
                <div className="h-8 w-24 rounded-[8px] bg-gray-200" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
