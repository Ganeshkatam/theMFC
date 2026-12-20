import type { Metadata } from "next";
import { readStore } from "@/lib/store";
import { MenuExplorer } from "@/components/MenuExplorer";

export const metadata: Metadata = {
  title: "Our Menu",
  description:
    "Explore Sri Manikanta Sweets, bakery delights, biryanis, curries, kababs, noodles, fried rice, mocktails, and more.",
};

export default async function MenuPage() {
  const store = await readStore();

  return (
    <div className="min-h-[80vh] bg-[#FDF7F0]">
      {/* Editorial Hero Banner */}
      <section className="relative overflow-hidden border-b border-[#EFE3D7] bg-[#F7ECE0]">
        <img
          src="/images/gulab-jamun.webp"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-1/2 object-cover object-center opacity-90 sm:block"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#FDF7F0] via-[#FDF7F0]/95 to-transparent"
        />

        <div className="relative z-10 mx-auto max-w-[1440px] px-4 py-10 sm:px-6 sm:py-12 lg:px-10">
          <h1 className="font-serif text-4xl font-bold tracking-tight text-[#2A1810] sm:text-5xl lg:text-[54px]">
            Our <span className="text-[#D95B16]">Menu</span>
          </h1>
          <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-[#4B3A32] sm:text-base">
            Sweets, bakery delights, biryani, snacks and full meals — crafted with
            tradition and fresh ingredients.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
        <MenuExplorer categories={store.categories} items={store.menu} />
      </div>
    </div>
  );
}
