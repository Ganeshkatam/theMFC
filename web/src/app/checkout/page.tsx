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
    <div className="min-h-[82vh] bg-[#FDF7F0]">
      <div className="mx-auto max-w-[1320px] px-4 py-6 sm:px-6 sm:py-9 lg:px-10">
        <CheckoutClient
          branches={branches}
          initialBranchId={initialBranchId}
          initialTable={initialTable}
        />
      </div>
    </div>
  );
}
