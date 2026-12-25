"use client";

import React from "react";
import Link from "next/link";
import { MapPin, Phone, ShoppingBag, UtensilsCrossed } from "lucide-react";
import { useCart } from "./CartContext";

export function MobileStickyBar({ primaryPhone }: { primaryPhone: string }) {
  const { uniqueProductCount, openCart } = useCart();
  const telHref = `tel:${primaryPhone.replace(/\s+/g, "")}`;

  return (
    <nav
      aria-label="Quick mobile actions"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-turmeric/30 bg-espresso/95 px-2 py-2 text-ivory backdrop-blur-sm lg:hidden"
    >
      <div className="mx-auto grid max-w-md grid-cols-4 gap-1">
        <Link
          href="/menu"
          className="flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[11px] font-medium text-ivory/90 hover:bg-ivory/10"
        >
          <UtensilsCrossed className="h-4 w-4 text-turmeric-soft" />
          <span>Menu</span>
        </Link>

        <button
          type="button"
          onClick={openCart}
          className="relative flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[11px] font-medium text-ivory/90 hover:bg-ivory/10"
        >
          <ShoppingBag className="h-4 w-4 text-turmeric-soft" />
          <span>Cart ({uniqueProductCount})</span>
        </button>

        <a
          href={telHref}
          className="flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[11px] font-medium text-ivory/90 hover:bg-ivory/10"
        >
          <Phone className="h-4 w-4 text-turmeric-soft" />
          <span>Call</span>
        </a>

        <Link
          href="/branches"
          className="flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[11px] font-medium text-ivory/90 hover:bg-ivory/10"
        >
          <MapPin className="h-4 w-4 text-turmeric-soft" />
          <span>Directions</span>
        </Link>
      </div>
    </nav>
  );
}
