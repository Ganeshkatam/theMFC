import type { Metadata } from "next";
import { readStore } from "@/lib/store";
import { MenuExplorer } from "@/components/MenuExplorer";

export const metadata: Metadata = {
  title: "QR Table View",
  description:
    "Fast, mobile-first QR table menu for Manikanta Food Court (MFC) dine-in guests.",
};

export default async function QrTablePage({
  searchParams,
}: {
  searchParams: Promise<{ table?: string; branch?: string }>;
}) {
  const params = await searchParams;
  const store = await readStore();

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <header className="mb-6 rounded-2xl border border-turmeric/40 bg-parchment p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.16em] text-maroon">
            MFC QR Table Menu
          </span>
          {params.table && (
            <span className="rounded-full bg-maroon px-3 py-0.5 text-xs font-semibold text-ivory">
              Table {params.table}
            </span>
          )}
        </div>
        <h1 className="mt-1 font-serif text-3xl font-semibold text-espresso">
          Welcome to Manikanta Food Court
        </h1>
        <p className="mt-1 text-xs text-cocoa">
          Scan &amp; browse our first-floor dining categories or ground-floor sweets &amp; bakery. Tap + Add to build a quick takeaway list for home.
        </p>
      </header>

      <MenuExplorer
        categories={store.categories}
        items={store.menu}
        compact
      />
    </div>
  );
}
