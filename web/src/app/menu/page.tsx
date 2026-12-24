import type { Metadata } from "next";
import { readStore } from "@/lib/store";
import { MenuExplorer } from "@/components/MenuExplorer";

export const metadata: Metadata = {
  title: "Our Menu",
  description:
    "Explore Manikanta Food Court biryanis, curries, roti & naans, kababs, starters, fried chicken, noodles, fried rice, burgers, mocktails, milkshakes, and beverages.",
};

export default async function MenuPage() {
  const store = await readStore();

  return (
    <div className="min-h-[80vh] bg-[#FDF7F0]">
      {/* Editorial Hero Banner */}
      <section className="relative flex min-h-[200px] items-center overflow-hidden border-b border-[#EFE3D7] bg-[#F7ECE0] sm:min-h-[235px]">
        <img
          src="/images/menu-banner.webp"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[75%_52%]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#FDF7F0] via-[#FDF7F0]/88 to-transparent sm:via-[#FDF7F0]/65 sm:to-transparent"
        />

        <div className="relative z-10 mx-auto w-full max-w-[1440px] px-4 py-10 sm:px-6 sm:py-12 lg:px-10">
          <h1 className="font-serif text-4xl font-bold tracking-tight text-[#2A1810] sm:text-5xl lg:text-[54px]">
            Our <span className="text-[#D95B16]">Menu</span>
          </h1>
          <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-[#4B3A32] sm:text-base">
            Biryanis, curries, tandoori grills, starters, noodles, burgers, and
            chilled drinks — prepared fresh for dine-in, pickup, and delivery.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
        <MenuExplorer categories={store.categories} items={store.menu} />
      </div>
    </div>
  );
}
