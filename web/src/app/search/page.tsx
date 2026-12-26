import type { Metadata } from "next";
import { Search } from "lucide-react";
import { searchCatalogItems } from "@/features/catalog/queries";
import { MenuExplorer } from "@/components/MenuExplorer";
import { EmptyState } from "@/components/feedback/EmptyState";

export const metadata: Metadata = {
  title: "Search Menu",
  description: "Search biryanis, curries, kababs, starters, noodles, and burgers at MFC.",
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q = "" } = await searchParams;
  const { query, categories, items } = await searchCatalogItems(q);

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-10">
      <header className="mb-8 border-b border-border-warm pb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-saffron">
          Search
        </p>
        <h1 className="mt-1 font-serif text-4xl font-semibold text-charcoal">
          Explore Our Menu
        </h1>

        <form action="/search" method="GET" className="mt-5 flex max-w-lg gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-grey" />
            <input
              type="search"
              name="q"
              defaultValue={query}
              placeholder="Search biryani, curries, kababs, noodles, burgers..."
              aria-label="Search menu"
              className="h-[44px] w-full rounded-[10px] border border-border-warm bg-surface pl-10 pr-4 text-sm text-charcoal focus:outline-2 focus:outline-saffron"
            />
          </div>
          <button
            type="submit"
            className="min-h-[44px] rounded-[10px] bg-saffron px-5 text-sm font-semibold text-cream hover:bg-saffron-deep"
          >
            Search
          </button>
        </form>
      </header>

      {items.length === 0 ? (
        <EmptyState
          variant="results"
          title="No Results Found"
          description="We couldn't find any dishes matching your search. Try a different dish or category."
          actionLabel="Search Menu"
          actionHref="/menu"
          actionVariant="outline"
        />
      ) : (
        <MenuExplorer categories={categories} items={items} />
      )}
    </div>
  );
}
