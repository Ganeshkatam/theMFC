import React from "react";
import { readGallerySafe, readStore } from "@/lib/store";
import { getPublicApiBase } from "@/lib/env";
import type { PublicReviewsPayload, ReviewsFetchResult } from "@/lib/reviewsCore";
import { HeroSection } from "@/components/home/HeroSection";
import { RestaurantCategoriesSection } from "@/components/home/RestaurantCategoriesSection";
import { ActiveOffersBanner } from "@/components/home/ActiveOffersBanner";
import { MenuLedgerSection } from "@/components/home/MenuLedgerSection";
import { ChefCombosSection } from "@/components/home/ChefCombosSection";
import { FoodGallerySection } from "@/components/home/FoodGallerySection";
import { WhyMfcSection } from "@/components/home/WhyMfcSection";
import { HeritageSection } from "@/components/home/HeritageSection";
import { CustomerReviewsSection } from "@/components/home/CustomerReviewsSection";
import { BranchesSwitcherSection } from "@/components/home/BranchesSwitcherSection";
import { FinalCtaSection } from "@/components/home/FinalCtaSection";

async function fetchPublicReviews(): Promise<ReviewsFetchResult> {
  try {
    const res = await fetch(`${getPublicApiBase()}/reviews?limit=12`, {
      next: { revalidate: 30 },
    });
    if (!res.ok) {
      return { ok: false, error: "We couldn't load customer reviews right now." };
    }
    const data = (await res.json()) as PublicReviewsPayload;
    return { ok: true, data };
  } catch {
    return { ok: false, error: "We couldn't load customer reviews right now." };
  }
}

export default async function HomePage() {
  const [store, reviewsResult, galleryResult] = await Promise.all([
    readStore(),
    fetchPublicReviews(),
    readGallerySafe(5),
  ]);
  const flagship = store.branches[0];

  return (
    <>
      {/* 1. Hero Section */}
      <HeroSection brand={store.brand} flagship={flagship} />
      {/* 2. Quick Ordering & Restaurant Categories (no branch selector) */}
      <RestaurantCategoriesSection categories={store.categories} />
      {/* 3. Popular This Week */}
      <MenuLedgerSection categories={store.categories} items={store.menu} />
      {/* 4. Offers & Promotions (between Popular This Week & Chef's Recommendations) */}
      <ActiveOffersBanner
        offers={store.offers}
        menuItems={store.menu}
        categories={store.categories}
      />
      {/* 5. Chef's Recommendations & Meal Combos */}
      <ChefCombosSection items={store.menu} categories={store.categories} />
      {/* 6. Food Gallery */}
      <FoodGallerySection
        images={galleryResult.images}
        error={galleryResult.ok ? null : galleryResult.error}
      />
      {/* 7. Why Choose MFC & Dining Experience */}
      <WhyMfcSection />
      {/* 8. Our Heritage */}
      <HeritageSection brand={store.brand} />
      {/* 9. Customer Reviews (Real Verified Feedback Only) */}
      <CustomerReviewsSection initialResult={reviewsResult} />
      {/* 10. Our Branches */}
      <BranchesSwitcherSection branches={store.branches} />
      {/* 11. Final Ordering CTA */}
      <FinalCtaSection brand={store.brand} flagship={flagship} />
    </>
  );
}
