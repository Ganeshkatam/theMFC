import type { Branch } from "./types";

const DEFAULT_PRIMARY_BRANCH_ID = "thagarapuvalasa";

/**
 * Resolves the primary/flagship branch from active DB-backed branch rows without
 * assuming arbitrary array order. Returns null when no active branch exists.
 * Matches optional NEXT_PUBLIC_PRIMARY_BRANCH_ID first, then the canonical
 * backend primary ID ("thagarapuvalasa"), then the first active branch.
 */
export function resolvePrimaryBranch<
  T extends Partial<Branch> & { id: string; active?: boolean },
>(
  branches: ReadonlyArray<T> | null | undefined,
  configuredPrimaryId: string | undefined = process.env.NEXT_PUBLIC_PRIMARY_BRANCH_ID
): T | null {
  if (!Array.isArray(branches) || branches.length === 0) return null;

  const activeBranches = branches.filter((b) => b.active !== false);
  if (activeBranches.length === 0) return null;

  const preferredId = configuredPrimaryId?.trim().toLowerCase();
  if (preferredId) {
    const match = activeBranches.find(
      (b) =>
        b.id.toLowerCase() === preferredId ||
        (typeof b.slug === "string" && b.slug.toLowerCase() === preferredId)
    );
    if (match) return match;
  }

  const canonical = activeBranches.find(
    (b) =>
      b.id.toLowerCase() === DEFAULT_PRIMARY_BRANCH_ID ||
      (typeof b.slug === "string" && b.slug.toLowerCase() === DEFAULT_PRIMARY_BRANCH_ID)
  );
  return canonical ?? activeBranches[0] ?? null;
}

/**
 * Serializes JSON-LD safely for inline <script type="application/ld+json">
 * by escaping "<" so DB-sourced strings can never close the script tag.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
