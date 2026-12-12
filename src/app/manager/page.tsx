import type { Metadata } from "next";
import { readStore } from "@/lib/store";
import { ManagerDashboard } from "@/components/ManagerDashboard";

export const metadata: Metadata = {
  title: "Manager Rate & Stock View",
  robots: { index: false, follow: false },
};

export default async function ManagerPage() {
  const store = await readStore();

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="mb-8 border-b border-espresso/10 pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-maroon">
          Internal Counter Tool
        </p>
        <h1 className="mt-1 font-serif text-4xl font-semibold text-espresso">
          Manager Rate &amp; Availability View
        </h1>
        <p className="mt-2 text-sm text-cocoa">
          Update live item availability, enter confirmed in-store rates from the printed menu card, and mark branch hours as verified.
        </p>
      </header>

      <ManagerDashboard
        initialMenu={store.menu}
        categories={store.categories}
        initialBranches={store.branches}
      />
    </div>
  );
}
