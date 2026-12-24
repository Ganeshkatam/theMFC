import React from "react";
import { readStore } from "@/lib/store";
import { getPublicApiBase } from "@/lib/env";
import { HeroSection } from "@/components/home/HeroSection";
import { RestaurantCategoriesSection } from "@/components/home/RestaurantCategoriesSection";
import { SignatureSpecialtiesSection } from "@/components/home/SignatureSpecialtiesSection";
import { MenuLedgerSection } from "@/components/home/MenuLedgerSection";
import { ChefCombosSection } from "@/components/home/ChefCombosSection";
import { FoodGallerySection } from "@/components/home/FoodGallerySection";
import { FoodExperienceSection } from "@/components/home/FoodExperienceSection";
import { HeritageSection } from "@/components/home/HeritageSection";
import {
  BranchesSwitcherSection,
  type PublicReviewsPayload,
} from "@/components/home/BranchesSwitcherSection";
import { FinalCtaSection } from "@/components/home/FinalCtaSection";

async function fetchPublicReviews(): Promise<PublicReviewsPayload | null> {
  try {
    const res = await fetch(`${getPublicApiBase()}/reviews?limit=6`, {
      next: { revalidate: 30 },
    });
    if (!res.ok) return null;
    return (await res.json()) as PublicReviewsPayload;
  } catch {
    return null;
  }
}

export default async function HomePage() {
  const [store, reviewsData] = await Promise.all([
    readStore(),
    fetchPublicReviews(),
  ]);
  const flagship = store.branches[0];

  return (
    <>
      {/* 1. Hero Section */}
      <HeroSection brand={store.brand} flagship={flagship} />
      {/* 2. Quick Ordering & Restaurant Categories (no branch selector) */}
      <RestaurantCategoriesSection categories={store.categories} />
      {/* 3. Signature Specialties */}
      <SignatureSpecialtiesSection
        items={store.menu}
        categories={store.categories}
        config={store.signatureSpecialties}
      />
      {/* 4. Popular This Week */}
      <MenuLedgerSection categories={store.categories} items={store.menu} />
      {/* 5. Chef's Recommendations & Meal Combos */}
      <ChefCombosSection items={store.menu} />
      {/* 6. Food Gallery */}
      <FoodGallerySection />
      {/* 7. Why Choose MFC & Dining Experience */}
      <FoodExperienceSection />
      {/* 8. Our Heritage */}
      <HeritageSection brand={store.brand} />
      {/* 9. Customer Testimonials (Real Verified Reviews) & Our Branches */}
      <BranchesSwitcherSection branches={store.branches} reviewsData={reviewsData} />
      {/* 10. Final Ordering CTA */}
      <FinalCtaSection brand={store.brand} flagship={flagship} />
    </>
  );
}
