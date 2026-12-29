import { z } from "zod";

export const FloorTypeSchema = z.enum(["ground", "first"]);
export const DietaryTypeSchema = z.enum(["veg", "non-veg"]);
export const MenuCategoryIdSchema = z.enum([
  "biryani",
  "curries",
  "roti-naans",
  "kababs",
  "starters",
  "fried-chicken",
  "noodles",
  "fried-rice",
  "burgers",
]);
export const RateSourceSchema = z.enum([
  "indiamart-ref",
  "in-store-confirmed",
  "unlisted",
]);

export const FulfillmentTypeSchema = z.enum(["pickup", "delivery", "dine_in"]);
export const PaymentMethodSchema = z.enum(["cod", "pay_at_counter"]);
export const PaymentStatusSchema = z.enum([
  "unpaid",
  "pending",
  "paid",
  "refunded",
  "failed",
]);

export const MenuItemVariantSchema = z.object({
  id: z.number().optional(),
  label: z.string(),
  shortLabel: z.string(),
  multiplier: z.number(),
  overrideRate: z.number().nullable().optional(),
  effectiveRate: z.number().nullable().optional(),
  available: z.boolean().optional(),
  priceSource: z.string().optional(),
});

export const ProductOfferSchema = z.object({
  offerId: z.string(),
  title: z.string(),
  discountType: z.enum(["percentage", "fixed_amount"]),
  discountValue: z.number(),
  originalPrice: z.number(),
  sellingPrice: z.number(),
  discountInr: z.number(),
  offerLabel: z.string(),
  endsAt: z.string().optional(),
});

export const PublicOfferSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().nullable().optional(),
  badgeLabel: z.string(),
  couponCode: z.string().nullable().optional(),
  discountType: z.enum(["percentage", "fixed_amount"]),
  discountValue: z.number(),
  scope: z.enum(["product", "category", "cart"]),
  minOrderInr: z.number(),
  maxDiscountInr: z.number().nullable().optional(),
  customerEligibility: z.enum(["all", "authenticated", "new_customer"]),
  showBanner: z.boolean(),
  startsAt: z.string().nullable().optional(),
  endsAt: z.string().nullable().optional(),
  productIds: z.array(z.string()).optional(),
  categoryIds: z.array(z.string()).optional(),
});

export const MenuItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: MenuCategoryIdSchema,
  floor: FloorTypeSchema,
  dietary: DietaryTypeSchema,
  rate: z.number().nullable(),
  globalRate: z.number().nullable().optional(),
  unit: z.string(),
  rateLabel: z.string().optional(),
  rateSource: RateSourceSchema,
  priceSource: z.string().optional(),
  available: z.boolean(),
  globalAvailable: z.boolean().optional(),
  visible: z.boolean().optional(),
  featured: z.boolean().optional(),
  isChefCombo: z.boolean().optional(),
  comboSortOrder: z.number().optional(),
  description: z.string().optional(),
  note: z.string().optional(),
  imageUrl: z.string().optional(),
  variants: z.array(MenuItemVariantSchema).optional(),
  activeOffer: ProductOfferSchema.optional(),
  updatedAt: z.string().optional(),
});

export const MenuCategorySchema = z.object({
  id: MenuCategoryIdSchema,
  label: z.string(),
  floor: FloorTypeSchema,
  subtitle: z.string(),
  sortOrder: z.number().optional(),
  imageUrl: z.string().optional(),
  isSpotlight: z.boolean().optional(),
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
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  imageUrl: z.string().optional(),
  note: z.string().optional(),
  active: z.boolean().optional(),
  codEnabled: z.boolean().optional(),
  deliveryRadiusKm: z.number().nullable().optional(),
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
  foundedDate: z.string().nullable().optional(),
  foundedYear: z.number().nullable().optional(),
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

export const FulfillmentRulesSchema = z.object({
  maxDeliveryRadiusKm: z.number().finite().positive().optional(),
  maxPickupRadiusKm: z.number().finite().positive().optional(),
  maxCodRadiusKm: z.number().finite().positive().optional(),
});

export const StoreDataSchema = z.object({
  branchId: z.string().optional(),
  brand: BrandInfoSchema,
  floorShowcase: FloorShowcaseSchema,
  fulfillmentRules: FulfillmentRulesSchema.optional(),
  categories: z.array(MenuCategorySchema),
  branches: z.array(BranchSchema),
  menu: z.array(MenuItemSchema),
  offers: z.array(PublicOfferSchema).optional(),
  updatedAt: z.string(),
});

export const GalleryCategoryGroupSchema = z.enum([
  "food",
  "dining",
  "kitchen",
  "general",
]);

export const GalleryImageSchema = z.object({
  id: z.string(),
  imageUrl: z.string(),
  altText: z.string(),
  caption: z.string().nullable().optional(),
  categoryGroup: GalleryCategoryGroupSchema.default("general"),
  sortOrder: z.number().default(0),
  updatedAt: z.string().nullable().optional(),
});

export const GalleryResponseSchema = z.object({
  images: z.array(GalleryImageSchema),
});

export const OrderLineSchema = z.object({
  productId: z.string(),
  name: z.string(),
  quantity: z.number(),
  unitRate: z.number().nullable(),
  unit: z.string(),
  rateLabel: z.string(),
  lineSubtotal: z.number().nullable(),
  variantId: z.number().nullable().optional(),
  packMultiplier: z.number().optional(),
  priceSource: z.string().nullable().optional(),
});

export const OrderQuoteSchema = z.object({
  valid: z.boolean(),
  branchId: z.string().optional(),
  branchName: z.string().optional(),
  fulfillment: FulfillmentTypeSchema,
  cod: z
    .object({
      available: z.boolean(),
      maxRadiusKm: z.number().nullable().optional(),
      distanceKm: z.number().nullable().optional(),
      reason: z.string().nullable().optional(),
    })
    .optional(),
  lines: z.array(OrderLineSchema),
  unavailableItems: z.array(z.string()),
  unavailableReasons: z
    .array(
      z.object({
        productId: z.string(),
        name: z.string(),
        code: z.string(),
        message: z.string(),
      })
    )
    .optional(),
  knownSubtotal: z.number(),
  originalSubtotalInr: z.number().optional(),
  discountAmountInr: z.number().optional(),
  payableTotalInr: z.number().optional(),
  appliedOffer: PublicOfferSchema.nullable().optional(),
  offerError: z
    .object({
      code: z.string(),
      error: z.string(),
    })
    .nullable()
    .optional(),
  hasUnlistedRates: z.boolean(),
});

export const OrderSchema = z.object({
  id: z.string(),
  branchId: z.string().optional(),
  branchName: z.string().optional(),
  branchPhone: z.string().optional(),
  fulfillment: FulfillmentTypeSchema,
  paymentMethod: PaymentMethodSchema.optional(),
  paymentStatus: PaymentStatusSchema.optional(),
  paidAt: z.string().nullable().optional(),
  paymentCollectedAmountInr: z.number().nullable().optional(),
  dineInSessionId: z.string().nullable().optional(),
  customerName: z.string().optional(),
  customerPhone: z.string().optional(),
  deliveryAddress: z.string().optional(),
  instructions: z.string().optional(),
  rejectionReason: z.string().nullable().optional(),
  lines: z.array(OrderLineSchema),
  knownSubtotal: z.number(),
  offerId: z.string().optional(),
  couponCode: z.string().optional(),
  discountAmountInr: z.number().optional(),
  originalSubtotalInr: z.number().optional(),
  payableTotalInr: z.number().optional(),
  hasUnlistedRates: z.boolean(),
  status: z.string(),
  customerMessage: z.string(),
  events: z.array(
    z.object({
      status: z.string(),
      fromStatus: z.string().optional(),
      message: z.string(),
      reason: z.string().optional(),
      timestamp: z.string(),
    })
  ),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type FulfillmentType = z.infer<typeof FulfillmentTypeSchema>;
export type PaymentMethod = z.infer<typeof PaymentMethodSchema>;
export type PaymentStatus = z.infer<typeof PaymentStatusSchema>;
export type OrderQuote = z.infer<typeof OrderQuoteSchema>;
export type OrderRecord = z.infer<typeof OrderSchema>;

