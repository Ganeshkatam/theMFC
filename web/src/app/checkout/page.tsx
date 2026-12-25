import type { Metadata } from "next";
import { getBranches } from "@/features/branches/queries";
import { CheckoutClient } from "@/features/checkout/CheckoutClient";

export const metadata: Metadata = {
  title: "Checkout",
  description: "Complete your pickup or local delivery order with Manikanta Food Court.",
};

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ table?: string; branch?: string }>;
}) {
  const [branches, sp] = await Promise.all([getBranches(), searchParams]);
  const initialTable = sp?.table?.trim() || "";
  const initialBranchId = sp?.branch?.trim() || "";

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-10">
      <header className="mb-8 border-b border-border-warm pb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-saffron">
          Checkout
        </p>
        <h1 className="mt-1 font-serif text-4xl font-semibold text-charcoal">
          Continue to Checkout
        </h1>
      </header>

      <CheckoutClient
        branches={branches}
        initialBranchId={initialBranchId}
        initialTable={initialTable}
      />
    </div>
  );
}
