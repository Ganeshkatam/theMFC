import type { Metadata } from "next";
import Image from "next/image";
import { Leaf, UtensilsCrossed, Zap } from "lucide-react";
import { readStoreSafe } from "@/lib/store";
import { MenuExplorer } from "@/components/MenuExplorer";
import { ServiceUnavailableView } from "@/components/feedback/ServiceUnavailableView";
import { parseMenuQuery } from "@/lib/menuQuery";
import {
  filterV1RestaurantCategories,
  filterV1RestaurantMenu,
  isV1RestaurantCategory,
} from "@/lib/v1Scope";

export const metadata: Metadata = {
  title: "Our Menu",
  description:
    "Explore Manikanta Food Court freshly prepared restaurant menu across biryanis, curries, roti & naans, kababs, starters, fried chicken, noodles, fried rice, burgers, and more.",
  alternates: {
    canonical: "/menu",
  },
  openGraph: {
    title: "Our Menu | Manikanta Food Court",
    description:
      "Explore freshly prepared biryanis, curries, roti & naans, kababs, starters, fried chicken, noodles, fried rice, and burgers at MFC.",
    url: "/menu",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Our Menu | Manikanta Food Court",
    description:
      "Explore freshly prepared restaurant favourites at Manikanta Food Court.",
  },
};

const MENU_HIGHLIGHTS = [
  { label: "Freshly Prepared", Icon: UtensilsCrossed },
  { label: "Quality Ingredients", Icon: Leaf },
  { label: "Fast Service", Icon: Zap },
] as const;

export default async function MenuPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const rawParams = await searchParams;
  const queryState = parseMenuQuery(rawParams);
  const storeResult = await readStoreSafe();
  if (!storeResult.ok) {
    return <ServiceUnavailableView />;
  }
  const store = storeResult.data;
  const categories = filterV1RestaurantCategories(store.categories);
  const allItems = filterV1RestaurantMenu(store.menu);
  const activeCatSet = new Set(categories.map((c) => c.id));

  const invalidCategory =
    queryState.category !== "all" &&
    (!isV1RestaurantCategory(queryState.category) || !activeCatSet.has(queryState.category));

  return (
    <div className="min-h-[80vh] bg-white pb-28 lg:pb-16">
      {/* Compact Dark Hero Banner (mobile + tablet + desktop) */}
      <section className="relative overflow-hidden bg-[#1D0C05] text-white">
        <Image
          src="/images/menu-hero-bg.webp"
          alt="Steaming Hyderabadi chicken dum biryani in a copper handi with whole spices"
          fill
          priority
          sizes="100vw"
          className="pointer-events-none select-none object-cover object-right opacity-85 md:opacity-100"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(24,10,4,0.92)_0%,rgba(24,10,4,0.72)_48%,rgba(24,10,4,0.28)_100%)] md:bg-[linear-gradient(90deg,rgba(26,10,4,0.86)_0%,rgba(26,10,4,0.54)_42%,rgba(26,10,4,0.1)_72%,rgba(26,10,4,0)_100%)]"
        />

        <div className="relative z-10 mx-auto flex min-h-[156px] max-w-[1440px] items-center px-4 pb-8 pt-6 sm:min-h-[190px] sm:px-6 md:min-h-[265px] md:px-8 md:pb-14 md:pt-10 lg:min-h-[305px] lg:px-12 lg:pb-18 lg:pt-12">
          <div className="max-w-xl">
            <h1 className="font-serif text-[clamp(2rem,1.4rem+2.2vw,3.75rem)] font-bold leading-[1.06] tracking-[-0.02em] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.35)]">
              Our <span className="text-[#FB923C]">Menu</span>
            </h1>
            <p className="mt-1.5 max-w-md text-[13.5px] leading-relaxed text-[#F5E6D6] sm:mt-2.5 sm:text-[15.5px] lg:text-[16.5px]">
              Freshly prepared biryanis, charcoal kababs, curries, buckets &amp; more — straight from MFC kitchens.
            </p>

            <ul className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11.5px] font-medium text-[#FAF0E6] sm:mt-5 sm:gap-x-5 sm:text-[13px] lg:text-[13.5px]">
              {MENU_HIGHLIGHTS.map(({ label, Icon }, idx) => (
                <li
                  key={label}
                  className={`inline-flex items-center gap-1.5 sm:gap-2 ${
                    idx > 0 ? "sm:border-l sm:border-white/25 sm:pl-5" : ""
                  }`}
                >
                  <Icon
                    className="h-3.5 w-3.5 shrink-0 text-[#FB923C] sm:h-4 sm:w-4"
                    strokeWidth={1.85}
                    aria-hidden="true"
                  />
                  <span>{label}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <svg
          aria-hidden="true"
          viewBox="0 0 1440 48"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 bottom-0 block h-[20px] w-full sm:h-[30px] md:h-[40px] lg:h-[46px]"
        >
          <path
            d="M0,10 C420,46 1020,46 1440,6 L1440,48 L0,48 Z"
            fill="#EA580C"
          />
          <path
            d="M0,22 C440,52 1000,52 1440,18 L1440,48 L0,48 Z"
            fill="#FFFFFF"
          />
        </svg>
      </section>

      <div className="mx-auto max-w-[1440px] px-4 pt-5 sm:px-6 sm:pt-7 lg:px-12">
        <MenuExplorer
          categories={categories}
          items={allItems}
          offers={store.offers ?? []}
          initialState={queryState}
          initialInvalidCategory={invalidCategory}
        />
      </div>
    </div>
  );
}
