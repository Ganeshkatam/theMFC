import React from "react";
import { readStore } from "@/lib/store";
import { HeroSection } from "@/components/home/HeroSection";
import { TwoFloorSection } from "@/components/home/TwoFloorSection";
import { MenuLedgerSection } from "@/components/home/MenuLedgerSection";
import { FoodExperienceSection } from "@/components/home/FoodExperienceSection";
import { CateringCakesBand } from "@/components/home/CateringCakesBand";
import { CustomCakesSection } from "@/components/home/CustomCakesSection";
import { HeritageSection } from "@/components/home/HeritageSection";
import { BranchesSwitcherSection } from "@/components/home/BranchesSwitcherSection";

export default async function HomePage() {
  const store = await readStore();
  const flagship = store.branches[0];

  return (
    <>
      <HeroSection brand={store.brand} flagship={flagship} />
      <TwoFloorSection
        floorShowcase={store.floorShowcase}
        categories={store.categories}
      />
      <MenuLedgerSection categories={store.categories} items={store.menu} />
      <FoodExperienceSection />
      <CateringCakesBand branches={store.branches} />
      <CustomCakesSection branches={store.branches} />
      <HeritageSection brand={store.brand} />
      <BranchesSwitcherSection branches={store.branches} />
    </>
  );
}
