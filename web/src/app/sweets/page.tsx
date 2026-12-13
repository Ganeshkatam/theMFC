import type { Metadata } from "next";
import { getCategoryPageData } from "@/features/catalog/queries";
import { MenuExplorer } from "@/components/MenuExplorer";

export const metadata: Metadata = {
  title: "Sweets",
  description:
    "Traditional Andhra sweets crafted at our Thagarapuvalasa factory near Shivalayam Temple — Dry Fruit Pootharekulu, Madugula Halwa, Dry Fruit Laddu, Kovas, and Festive Boxes.",
};

export default async function SweetsPage() {
  const { category, categories, items } = await getCategoryPageData("sweets");

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="mb-8 border-b border-border-warm pb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-maroon">
          Ground Floor · Since 1996
        </p>
        <h1 className="mt-1 font-serif text-4xl font-semibold text-charcoal sm:text-5xl">
          {category?.label ?? "Traditional Sweets"}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-grey">
          {category?.subtitle}
        </p>
      </header>

      <MenuExplorer
        categories={categories}
        items={items}
        defaultCategory="sweets"
      />
    </div>
  );
}
