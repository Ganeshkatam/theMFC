import type { Metadata } from "next";
import { readStore } from "@/lib/store";
import { MenuExplorer } from "@/components/MenuExplorer";
import { CateringCakesBand } from "@/components/home/CateringCakesBand";

export const metadata: Metadata = {
  title: "Sweets, Namkeen & Custom Cakes",
  description:
    "Traditional Andhra sweets, namkeen, Rose Milk, Rose Cake, Plum Cake, and custom birthday cakes from Sri Manikanta Sweets & Bakery.",
};

export default async function BakeryPage() {
  const store = await readStore();

  return (
    <>
      <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-10">
        <header className="mb-8 border-b border-espresso/10 pb-6">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-maroon">
            Ground Floor · Since 1996
          </p>
          <h1 className="mt-1 font-serif text-4xl font-semibold text-espresso sm:text-5xl">
            Sri Manikanta Sweets &amp; Bakery
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-cocoa">
            Traditional Andhra sweets, savories, and bakery items prepared at our Thagarapuvalasa manufacturing unit near Shivalayam Temple.
          </p>
        </header>

        <MenuExplorer
          categories={store.categories}
          items={store.menu}
          defaultFloor="ground"
        />
      </div>

      <CateringCakesBand branches={store.branches} />
    </>
  );
}
