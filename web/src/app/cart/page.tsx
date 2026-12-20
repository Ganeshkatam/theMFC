import type { Metadata } from "next";
import { getBranches } from "@/features/branches/queries";
import { CartPageClient } from "@/features/cart/CartPageClient";

export const metadata: Metadata = {
  title: "Your Cart",
  description:
    "Review your items, choose delivery or pickup, and proceed to checkout.",
};

export default async function CartPage() {
  const branches = await getBranches();

  return (
    <section className="min-h-[75vh] bg-[#FDF7F0]">
      <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
        <header className="mb-7">
          <h1 className="font-serif text-3xl font-bold tracking-tight text-[#2A1810] sm:text-4xl">
            Your Cart
          </h1>
          <p className="mt-1.5 text-sm text-[#6B5A50] sm:text-base">
            Review your items, choose how to get them, and place your order.
          </p>
        </header>

        <CartPageClient branches={branches} />
      </div>
    </section>
  );
}
