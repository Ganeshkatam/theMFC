import React from "react";
import { readStore } from "@/lib/store";
import { HeroSection } from "@/components/home/HeroSection";
import { RestaurantCategoriesSection } from "@/components/home/RestaurantCategoriesSection";
import { MenuLedgerSection } from "@/components/home/MenuLedgerSection";
import { FoodExperienceSection } from "@/components/home/FoodExperienceSection";
import { HeritageSection } from "@/components/home/HeritageSection";
import { BranchesSwitcherSection } from "@/components/home/BranchesSwitcherSection";

export default async function HomePage() {
  const store = await readStore();
  const flagship = store.branches[0];

  return (
    <>
      <HeroSection brand={store.brand} flagship={flagship} />
      <RestaurantCategoriesSection categories={store.categories} />
      <MenuLedgerSection categories={store.categories} items={store.menu} />
      <FoodExperienceSection />
      <HeritageSection brand={store.brand} />
      <BranchesSwitcherSection branches={store.branches} />
    </>
  );
}
