import type { Metadata } from "next";
import { getCatalogData } from "@/features/catalog/queries";
import { MenuExplorer } from "@/components/MenuExplorer";

export const metadata: Metadata = {
  title: "Food Court",
  description:
    "First-floor family dining at Manikanta Food Court — Biryani buckets, North Indian curries, Tandoori, Mughlai, Indo-Chinese, chaat, and quick bites.",
};

export default async function FoodCourtPage() {
  const { categories, items } = await getCatalogData();

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="mb-8 border-b border-border-warm pb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-maroon">
          First Floor · Family Dining
        </p>
        <h1 className="mt-1 font-serif text-4xl font-semibold text-charcoal sm:text-5xl">
          MFC Food Court
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-grey">
          Biryani (single &amp; family buckets), Tandoori &amp; Mughlai, North Indian curries, Indo-Chinese, chaat, and beverages.
        </p>
      </header>

      <MenuExplorer
        categories={categories}
        items={items}
        defaultFloor="first"
      />
    </div>
  );
}
