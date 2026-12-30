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
    <div className="min-h-[80vh] bg-[#FDF7F0]">
      {/* Accessible page title on mobile where hero is intentionally hidden */}
      <h1 className="sr-only md:hidden">Our Menu</h1>

      {/* Full-Bleed Dark Hero Banner (tablet/desktop only) */}
      <section className="relative hidden overflow-hidden bg-[#210D04] text-white md:block">
        <Image
          src="/images/menu-hero-bg.webp"
          alt="Steaming Hyderabadi chicken dum biryani in a copper handi with whole spices"
          fill
          priority
          sizes="(max-width: 767px) 0vw, 100vw"
          className="pointer-events-none select-none object-cover object-right"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(26,10,4,0.82)_0%,rgba(26,10,4,0.52)_42%,rgba(26,10,4,0.08)_72%,rgba(26,10,4,0)_100%)]"
        />

        <div className="relative z-10 mx-auto flex min-h-[280px] max-w-[1440px] items-center px-8 pb-16 pt-12 lg:min-h-[330px] lg:px-12 lg:pb-20 lg:pt-14">
          <div className="max-w-xl">
            <h1 className="font-serif text-[clamp(2.5rem,1.4rem+2.8vw,3.85rem)] font-bold leading-[1.06] tracking-[-0.02em] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.35)]">
              Our <span className="text-[#F58B3F]">Menu</span>
            </h1>
            <p className="mt-2.5 max-w-md text-[15.5px] leading-relaxed text-[#F5E6D6] sm:text-[16.5px]">
              Explore a wide range of freshly prepared restaurant favourites at MFC.
            </p>

            <ul className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 text-[13px] font-medium text-[#FAF0E6] sm:text-[13.5px]">
              {MENU_HIGHLIGHTS.map(({ label, Icon }, idx) => (
                <li
                  key={label}
                  className={`inline-flex items-center gap-2 ${
                    idx > 0 ? "sm:border-l sm:border-white/25 sm:pl-5" : ""
                  }`}
                >
                  <Icon
                    className="h-4 w-4 shrink-0 text-[#F58B3F]"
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
          viewBox="0 0 1440 58"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 bottom-0 block h-[40px] w-full lg:h-[52px]"
        >
          <path
            d="M0,12 C420,56 1020,56 1440,6 L1440,58 L0,58 Z"
            fill="#C85012"
          />
          <path
            d="M0,26 C440,62 1000,62 1440,20 L1440,58 L0,58 Z"
            fill="#FDF7F0"
          />
        </svg>
      </section>

      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 lg:px-12">
        <MenuExplorer
          categories={categories}
          items={allItems}
          initialState={queryState}
          initialInvalidCategory={invalidCategory}
        />
      </div>
    </div>
  );
}
