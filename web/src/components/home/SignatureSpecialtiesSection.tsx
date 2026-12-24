import React from "react";
import Link from "next/link";
import { ArrowRight, Flame } from "lucide-react";
import type { MenuItem } from "@/lib/types";
import { filterV1RestaurantMenu } from "@/lib/v1Scope";
import { getMenuItemImage } from "@/lib/images";
import { formatMenuItemRate } from "@/lib/format";

const SIGNATURE_ORDER = [
  "biryani-hyd-spl-chicken-dum-biryani",
  "kababs-tandoori-chicken-full",
  "curries-butter-chicken-curry",
  "starters-sizzler-chicken",
];

export function SignatureSpecialtiesSection({ items }: { items: MenuItem[] }) {
  const safe = filterV1RestaurantMenu(items);
  const byId = new Map(safe.map((i) => [i.id, i]));
  const picked: MenuItem[] = [];

  for (const id of SIGNATURE_ORDER) {
    const found = byId.get(id);
    if (found) picked.push(found);
  }
  if (picked.length < 4) {
    for (const item of safe) {
      if (item.featured && !picked.some((p) => p.id === item.id)) {
        picked.push(item);
        if (picked.length >= 4) break;
      }
    }
  }
  if (picked.length === 0) return null;

  return (
    <section
      id="signatures"
      aria-label="Signature Specialties"
      className="bg-[#FDF7F0] py-14 sm:py-16 lg:py-20"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2.5">
              <Flame className="h-4 w-4 text-[#D95B16]" aria-hidden="true" />
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D95B16] sm:text-xs">
                House Classics
              </span>
            </div>
            <h2 className="mt-2 font-serif text-3xl font-bold tracking-tight text-[#2A1810] sm:text-4xl">
              Signature Specialties
            </h2>
            <p className="mt-2 max-w-xl text-sm text-[#4B3A32] sm:text-[15px]">
              The recipes our kitchen is known for — slow-cooked dum biryanis, charcoal-grilled tandoori specials, and rich curries.
            </p>
          </div>
          <Link
            href="/menu"
            className="inline-flex items-center gap-2 text-sm font-bold text-[#D95B16] hover:text-[#BF4B0E]"
          >
            Explore All Dishes
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {picked.map((item) => (
            <Link
              key={item.id}
              href={`/menu/${item.category}?q=${encodeURIComponent(item.name)}`}
              className="group flex flex-col overflow-hidden rounded-2xl border border-[#EFE3D7] bg-[#FFFBF7] shadow-[0_8px_24px_rgba(42,24,16,0.05)] transition hover:-translate-y-0.5 hover:border-[#D95B16]/50"
            >
              <div className="relative aspect-[4/3] overflow-hidden bg-[#F6ECE2]">
                <img
                  src={getMenuItemImage(item)}
                  alt={item.name}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <span
                  className={`absolute right-3 top-3 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wide ${
                    item.dietary === "veg"
                      ? "bg-emerald-50 text-emerald-800"
                      : "bg-[#4A0E14] text-white"
                  }`}
                >
                  {item.dietary === "veg" ? "Veg" : "Non-Veg"}
                </span>
              </div>
              <div className="flex flex-1 flex-col justify-between p-4">
                <h3 className="font-serif text-lg font-bold leading-snug text-[#2A1810]">
                  {item.name}
                </h3>
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-base font-extrabold text-[#4A0E14] tabular-nums">
                    {formatMenuItemRate(item)}
                  </span>
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#FBE7D6] text-[#D95B16] transition-colors group-hover:bg-[#D95B16] group-hover:text-white">
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
