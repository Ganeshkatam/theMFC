import type { Metadata } from "next";
import { readStore } from "@/lib/store";
import { MenuExplorer } from "@/components/MenuExplorer";

export const metadata: Metadata = {
  title: "Digital Menu",
  description:
    "Browse the complete Manikanta Food Court & Sri Manikanta Sweets & Bakery menu ledger with verified reference rates and WhatsApp takeaway ordering.",
};

export default async function MenuPage() {
  const store = await readStore();

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-10">
      <header className="mb-8 border-b border-espresso/10 pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-maroon">
          Digital Menu Ledger
        </p>
        <h1 className="mt-1 font-serif text-4xl font-semibold text-espresso sm:text-5xl">
          Sweets, Bakery &amp; Family Dining
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-cocoa">
          All published IndiaMART reference rates are shown verbatim; items marked &ldquo;In-store rate&rdquo; are confirmed directly at our counters without guessed aggregator markups.
        </p>
      </header>

      <MenuExplorer categories={store.categories} items={store.menu} />
    </div>
  );
}
