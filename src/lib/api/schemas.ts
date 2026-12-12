import { z } from "zod";

export const FloorTypeSchema = z.enum(["ground", "first"]);
export const DietaryTypeSchema = z.enum(["veg", "non-veg"]);
export const MenuCategoryIdSchema = z.enum([
  "sweets",
  "namkeen",
  "bakery",
  "biryani-meals",
  "chinese-tandoor",
  "fast-food-beverages",
]);
export const RateSourceSchema = z.enum([
  "indiamart-ref",
  "in-store-confirmed",
  "unlisted",
]);

export const MenuItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: MenuCategoryIdSchema,
  floor: FloorTypeSchema,
  dietary: DietaryTypeSchema,
  rate: z.number().nullable(),
  unit: z.string(),
  rateLabel: z.string().optional(),
  rateSource: RateSourceSchema,
  available: z.boolean(),
  featured: z.boolean().optional(),
  note: z.string().optional(),
});

export const MenuCategorySchema = z.object({
  id: MenuCategoryIdSchema,
  label: z.string(),
  floor: FloorTypeSchema,
  subtitle: z.string(),
});

export const BranchSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  shortName: z.string(),
  badge: z.string(),
  address: z.string(),
  pin: z.string(),
  primaryPhone: z.string(),
  whatsappPhone: z.string(),
  secondaryPhones: z.array(
    z.object({ label: z.string(), number: z.string() })
  ),
  hoursSummary: z.string(),
  hoursDetail: z.string(),
  isHoursVerified: z.boolean(),
  openHour: z.number(),
  openMinute: z.number(),
  closeHour: z.number(),
  closeMinute: z.number(),
  floors: z.array(z.string()),
  ratingsSummary: z.string(),
  googleMapsQuery: z.string(),
  note: z.string().optional(),
  liveStatus: z
    .object({
      isOpen: z.boolean(),
      label: z.string(),
    })
    .optional(),
});

export const BrandInfoSchema = z.object({
  name: z.string(),
  shortName: z.string(),
  headerSubtitle: z.string(),
  legalName: z.string(),
  gstin: z.string(),
  fssai: z.string(),
  foundedDate: z.string(),
  foundedYear: z.number(),
  founders: z.array(z.string()),
  representative: z.object({
    name: z.string(),
    phone: z.string(),
    role: z.string(),
  }),
  email: z.string(),
  originStory: z.string(),
  heritagePillars: z.array(z.string()),
  reputationHighlights: z.array(z.string()),
  socials: z.object({
    youtube: z.string(),
    instagram: z.string(),
    facebook: z.string(),
    indiamart: z.string(),
  }),
});

export const FloorShowcaseCardSchema = z.object({
  badge: z.string(),
  title: z.string(),
  hours: z.string(),
  description: z.string(),
  tags: z.array(z.string()),
});

export const FloorShowcaseSchema = z.object({
  ground: FloorShowcaseCardSchema,
  first: FloorShowcaseCardSchema,
});

export const StoreDataSchema = z.object({
  brand: BrandInfoSchema,
  floorShowcase: FloorShowcaseSchema,
  categories: z.array(MenuCategorySchema),
  branches: z.array(BranchSchema),
  menu: z.array(MenuItemSchema),
  updatedAt: z.string(),
});
