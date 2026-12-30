import React from "react";
import { readStore } from "@/lib/store";
import { resolvePrimaryBranch } from "@/lib/branchSelection";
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

export default async function HomePage() {
  // Tiered homepage loading: only core store data blocks SSR.
  // Below-the-fold Gallery and Reviews load on demand with expiry-checked TTL caches.
  const store = await readStore();
  const primaryBranch = resolvePrimaryBranch(store.branches);

  return (
    <>
      {!primaryBranch && (
        <div
          role="status"
          className="border-b border-[#F3D7B6] bg-[#FFF4E6] px-4 py-3 text-center text-xs font-semibold text-[#9A3412] sm:text-sm"
        >
          No branches are currently active. You can browse our menu; ordering resumes once a branch opens.
        </div>
      )}
      {/* 1. Hero Section */}
      <HeroSection brand={store.brand} flagship={primaryBranch} />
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
      {/* 6. Food Gallery (on-demand + 10 min TTL cache) */}
      <FoodGallerySection deferred />
      {/* 7. Why Choose MFC & Dining Experience */}
      <WhyMfcSection />
      {/* 8. Our Heritage */}
      <HeritageSection brand={store.brand} />
      {/* 9. Customer Reviews (on-demand + 5 min TTL cache) */}
      <CustomerReviewsSection deferred />
      {/* 10. Our Branches */}
      <BranchesSwitcherSection branches={store.branches} />
    </>
  );
}
