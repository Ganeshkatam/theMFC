import type { Metadata } from "next";
import { LegalPolicyView } from "@/components/policies/LegalPolicyView";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How Manikanta Food Court (MFC) collects, uses, stores, retains, and protects customer personal information.",
};

export default function PrivacyPolicyPage() {
  return (
    <LegalPolicyView
      slug="privacy-policy"
      fallbackEyebrow="Legal & Privacy"
      fallbackTitle="Privacy Policy"
      fallbackDescription="How Manikanta Food Court collects, uses, stores, and protects personal information."
    />
  );
}
