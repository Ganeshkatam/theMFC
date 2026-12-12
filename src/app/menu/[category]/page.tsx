import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCategoryPageData } from "@/features/catalog/queries";
import { MenuExplorer } from "@/components/MenuExplorer";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ category: string }>;
}): Promise<Metadata> {
  const { category: slug } = await params;
  const { category } = await getCategoryPageData(slug);
  if (!category) return { title: "Menu Category" };
  return {
    title: category.label,
    description: category.subtitle,
  };
}

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  const { category: slug } = await params;
  const { category, categories, items } = await getCategoryPageData(slug);

  if (!category) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="mb-8 border-b border-border-warm pb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-maroon">
          {category.floor === "ground"
            ? "Ground Floor · Sweets & Bakery"
            : "First Floor · Food Court"}
        </p>
        <h1 className="mt-1 font-serif text-4xl font-semibold text-charcoal sm:text-5xl">
          {category.label}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-grey">{category.subtitle}</p>
      </header>

      <MenuExplorer
        categories={categories}
        items={items}
        defaultCategory={category.id}
      />
    </div>
  );
}
