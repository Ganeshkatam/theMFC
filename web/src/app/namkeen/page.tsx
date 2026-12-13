import type { Metadata } from "next";
import { getCategoryPageData } from "@/features/catalog/queries";
import { MenuExplorer } from "@/components/MenuExplorer";

export const metadata: Metadata = {
  title: "Namkeen & Savories",
  description:
    "Traditional savories with published IndiaMART reference rates — Mini Bhakarwadi, Butter Murukku, Janthikalu, and Masala Boondi.",
};

export default async function NamkeenPage() {
  const { category, categories, items } = await getCategoryPageData("namkeen");

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="mb-8 border-b border-border-warm pb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-maroon">
          Ground Floor · Savories
        </p>
        <h1 className="mt-1 font-serif text-4xl font-semibold text-charcoal sm:text-5xl">
          {category?.label ?? "Namkeen & Savories"}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-grey">
          {category?.subtitle}
        </p>
      </header>

      <MenuExplorer
        categories={categories}
        items={items}
        defaultCategory="namkeen"
      />
    </div>
  );
}
