import type { Metadata } from "next";
import Image from "next/image";
import { Leaf, UtensilsCrossed, Zap } from "lucide-react";
import { readStore } from "@/lib/store";
import { MenuExplorer } from "@/components/MenuExplorer";

export const metadata: Metadata = {
  title: "Our Menu",
  description:
    "Explore Manikanta Food Court biryanis, curries, roti & naans, kababs, starters, fried chicken, noodles, fried rice, and burgers.",
};

const MENU_HIGHLIGHTS = [
  { label: "Freshly Prepared", Icon: UtensilsCrossed },
  { label: "Quality Ingredients", Icon: Leaf },
  { label: "Fast Service", Icon: Zap },
] as const;

export default async function MenuPage() {
  const store = await readStore();

  return (
    <div className="min-h-[80vh] bg-[#FDF7F0]">
      {/* Accessible page title on mobile where hero is intentionally hidden */}
      <h1 className="sr-only md:hidden">Our Menu</h1>

      {/* Full-Bleed Dark Espresso-Terracotta Hero with Curved Bottom Wave (tablet/desktop only) */}
      <section className="relative hidden overflow-hidden bg-[linear-gradient(105deg,#210D04_0%,#421706_52%,#6B270A_100%)] text-white md:block">
        <div className="relative z-10 mx-auto grid max-w-[1440px] grid-cols-1 items-center gap-6 px-5 pb-14 pt-10 sm:px-8 sm:pb-16 sm:pt-12 md:grid-cols-12 lg:px-12 lg:pb-[76px] lg:pt-14">
          <div className="md:col-span-7 lg:col-span-7">
            <h1 className="font-serif text-[clamp(2.4rem,1.4rem+2.8vw,3.75rem)] font-bold leading-[1.06] tracking-[-0.02em] text-white">
              Our <span className="text-[#F58B3F]">Menu</span>
            </h1>
            <p className="mt-2.5 max-w-lg text-[15px] leading-relaxed text-[#F3E2D2] sm:text-[16.5px]">
              Explore a wide range of freshly prepared restaurant favourites at MFC.
            </p>

            {/* 3 Highlight Badges */}
            <ul className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 text-[13px] font-medium text-[#FAF0E6] sm:text-[13.5px]">
              {MENU_HIGHLIGHTS.map(({ label, Icon }, idx) => (
                <li
                  key={label}
                  className={`inline-flex items-center gap-2 ${
                    idx > 0 ? "sm:border-l sm:border-white/20 sm:pl-5" : ""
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

          <div className="hidden justify-end md:col-span-5 md:flex lg:col-span-5">
            <Image
              src="/images/auth/verify-biryani.webp"
              alt="Steaming Hyderabadi chicken dum biryani in a copper handi"
              width={480}
              height={321}
              priority
              sizes="(max-width: 767px) 0vw, 370px"
              className="h-auto w-full max-w-[300px] object-contain drop-shadow-[0_18px_32px_rgba(0,0,0,0.55)] lg:max-w-[370px]"
            />
          </div>
        </div>

        {/* Crisp Curved Burnt-Orange Wave Transition into Cream Canvas */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 58"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 bottom-0 block h-[34px] w-full sm:h-[46px] lg:h-[54px]"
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
        <MenuExplorer categories={store.categories} items={store.menu} />
      </div>
    </div>
  );
}
