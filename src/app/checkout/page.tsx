import type { Metadata } from "next";
import { getBranches } from "@/features/branches/queries";
import { CheckoutClient } from "@/features/checkout/CheckoutClient";

export const metadata: Metadata = {
  title: "Checkout",
  description: "Complete your pickup or local delivery order with Manikanta Food Court.",
};

export default async function CheckoutPage() {
  const branches = await getBranches();

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6 lg:px-8">
      <header className="mb-8 border-b border-border-warm pb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-maroon">
          Checkout
        </p>
        <h1 className="mt-1 font-serif text-4xl font-semibold text-charcoal">
          Continue to Checkout
        </h1>
      </header>

      <CheckoutClient branches={branches} />
    </div>
  );
}
