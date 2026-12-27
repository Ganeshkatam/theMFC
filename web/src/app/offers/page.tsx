import React from "react";
import type { Metadata } from "next";
import { getPublicApiBase } from "@/lib/env";
import { readStoreSafe } from "@/lib/store";
import type { PublicOffer } from "@/lib/types";
import {
  OffersPageClient,
  type OffersFetchResult,
} from "@/components/offers/OffersPageClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Offers & Promotions",
  description:
    "Explore active deals, combos, and limited-time promotions at Manikanta Food Court.",
};

async function fetchPublicOffers(): Promise<OffersFetchResult> {
  try {
    const res = await fetch(`${getPublicApiBase()}/offers`, {
      next: { revalidate: 30 },
    });
    if (!res.ok) {
      return { ok: false, error: "We couldn't load active offers right now." };
    }
    const data = (await res.json()) as { offers?: PublicOffer[] };
    return {
      ok: true,
      offers: Array.isArray(data.offers) ? data.offers : [],
    };
  } catch {
    return { ok: false, error: "We couldn't load active offers right now." };
  }
}

export default async function OffersPage() {
  const [offersResult, storeResult] = await Promise.all([
    fetchPublicOffers(),
    readStoreSafe(),
  ]);

  const categories = storeResult.ok
    ? storeResult.data.categories.map((c) => ({
        id: c.id,
        label: c.label,
        imageUrl: c.imageUrl,
      }))
    : [];

  const menuItems = storeResult.ok
    ? storeResult.data.menu.map((m) => ({
        id: m.id,
        category: m.category,
        imageUrl: m.imageUrl,
      }))
    : [];

  return (
    <OffersPageClient
      initialResult={offersResult}
      categories={categories}
      menuItems={menuItems}
    />
  );
}
