import type { Metadata } from "next";
import { LegalPolicyView } from "@/components/policies/LegalPolicyView";

export const metadata: Metadata = {
  title: "Terms and Conditions",
  description:
    "Terms governing website usage, customer accounts, online ordering, delivery, pickup, dine-in, and reservations at Manikanta Food Court (MFC).",
};

export default function TermsAndConditionsPage() {
  return (
    <LegalPolicyView
      slug="terms-and-conditions"
      fallbackEyebrow="Legal"
      fallbackTitle="Terms and Conditions"
      fallbackDescription="Website usage, account responsibilities, ordering, and general service terms for Manikanta Food Court."
    />
  );
}
