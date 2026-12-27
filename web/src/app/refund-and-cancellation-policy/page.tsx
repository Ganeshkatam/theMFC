import type { Metadata } from "next";
import { LegalPolicyView } from "@/components/policies/LegalPolicyView";

export const metadata: Metadata = {
  title: "Refund and Cancellation Policy",
  description:
    "How order cancellations, refunds, failed payments, and order issues are handled at Manikanta Food Court (MFC).",
};

export default function RefundAndCancellationPolicyPage() {
  return (
    <LegalPolicyView
      slug="refund-and-cancellation-policy"
      fallbackEyebrow="Orders & Policies"
      fallbackTitle="Refund and Cancellation Policy"
      fallbackDescription="How order cancellations, refunds, failed payments, and incorrect or missing item reports are handled."
    />
  );
}
