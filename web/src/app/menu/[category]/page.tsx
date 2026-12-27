import { permanentRedirect } from "next/navigation";
import { buildLegacyCategoryRedirectHref } from "@/lib/menuQuery";

/**
 * Legacy category route redirected permanently to the canonical `/menu?category=<slug>`
 * route, preserving any existing query parameters (`q`, `sort`, `diet`, `offer`, etc.).
 */
export default async function LegacyCategoryRedirectPage({
  params,
  searchParams,
}: {
  params: Promise<{ category: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ category }, extraParams] = await Promise.all([params, searchParams]);
  permanentRedirect(buildLegacyCategoryRedirectHref(category, extraParams));
}
