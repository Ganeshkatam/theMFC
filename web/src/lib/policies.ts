import { z } from "zod";
import { apiFetch } from "@/lib/api/client";
import type { Branch, BrandInfo } from "@/lib/types";

export const LEGAL_POLICY_SLUGS = [
  "privacy-policy",
  "terms-and-conditions",
  "refund-and-cancellation-policy",
  "delivery-policy",
  "cookie-policy",
] as const;

export type LegalPolicySlug = (typeof LEGAL_POLICY_SLUGS)[number];

export const LegalPolicyBulletSchema = z.object({
  label: z.string().optional(),
  text: z.string(),
});

export const LegalPolicyTableSchema = z.object({
  headers: z.array(z.string()),
  rows: z.array(z.array(z.string())),
});

export const LegalPolicySectionSchema = z.object({
  id: z.string(),
  heading: z.string(),
  paragraphs: z.array(z.string()).optional(),
  bullets: z.array(LegalPolicyBulletSchema).optional(),
  table: LegalPolicyTableSchema.optional(),
});

export const LegalPolicySchema = z.object({
  slug: z.enum(LEGAL_POLICY_SLUGS),
  title: z.string(),
  eyebrow: z.string(),
  summary: z.string(),
  version: z.string(),
  effectiveDate: z.string(),
  lastUpdated: z.string(),
  sections: z.array(LegalPolicySectionSchema),
  published: z.boolean().optional(),
  updatedAt: z.string().nullable().optional(),
});

export type LegalPolicy = z.infer<typeof LegalPolicySchema>;

const LegalPolicyResponseSchema = z.object({
  policy: LegalPolicySchema,
});

export async function readLegalPolicy(
  slug: LegalPolicySlug
): Promise<LegalPolicy | null> {
  const result = await apiFetch(
    `/policies/${encodeURIComponent(slug)}`,
    LegalPolicyResponseSchema,
    { cache: "no-store" }
  );
  if (!result.ok) return null;
  return result.data.policy;
}

export function formatPolicyDate(isoDate: string): string {
  const parsed = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function resolvePolicyText(
  input: string,
  { brand, flagship }: { brand: BrandInfo; flagship?: Branch }
): string {
  const email = brand.email || "";
  const phone = flagship?.primaryPhone || "";
  const address = flagship
    ? `${flagship.address}${flagship.pin ? ` - ${flagship.pin}` : ""}`
    : "";

  return input
    .replaceAll("{{support_email}}", email || "our official support email")
    .replaceAll("{{support_phone}}", phone || "our official branch phone number")
    .replaceAll(
      "{{business_address}}",
      address || "Thagarapuvalasa & Sangivalasa, Visakhapatnam"
    );
}
