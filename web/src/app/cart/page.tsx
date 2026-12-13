import type { Metadata } from "next";
import { getBranches } from "@/features/branches/queries";
import { CartPageClient } from "@/features/cart/CartPageClient";

export const metadata: Metadata = {
  title: "Cart",
  description: "Review your selected MFC items and send your pickup inquiry.",
};

export default async function CartPage() {
  const branches = await getBranches();

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-10">
      <header className="mb-8 border-b border-border-warm pb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-maroon">
          Pickup &amp; Order
        </p>
        <h1 className="mt-1 font-serif text-4xl font-semibold text-charcoal">
          Your Cart
        </h1>
      </header>

      <CartPageClient branches={branches} />
    </div>
  );
}
