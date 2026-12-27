import type { Metadata } from "next";
import { LegalPolicyView } from "@/components/policies/LegalPolicyView";

export const metadata: Metadata = {
  title: "Cookie Policy",
  description:
    "How the Manikanta Food Court (MFC) website uses essential cookies and similar browser storage technologies.",
};

export default function CookiePolicyPage() {
  return (
    <LegalPolicyView
      slug="cookie-policy"
      fallbackEyebrow="Legal & Privacy"
      fallbackTitle="Cookie Policy"
      fallbackDescription="How Manikanta Food Court uses essential cookies and browser storage."
    />
  );
}
