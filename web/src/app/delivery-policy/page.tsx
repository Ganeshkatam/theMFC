import type { Metadata } from "next";
import { LegalPolicyView } from "@/components/policies/LegalPolicyView";

export const metadata: Metadata = {
  title: "Delivery Policy",
  description:
    "Delivery coverage across Thagarapuvalasa and Sangivalasa, estimated delivery times, charges, and fulfilment conditions for Manikanta Food Court (MFC).",
};

export default function DeliveryPolicyPage() {
  return (
    <LegalPolicyView
      slug="delivery-policy"
      fallbackEyebrow="Orders & Policies"
      fallbackTitle="Delivery Policy"
      fallbackDescription="Delivery coverage, estimated arrival times, charges, and fulfilment conditions for MFC restaurant orders."
    />
  );
}
