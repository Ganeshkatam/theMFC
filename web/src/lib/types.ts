export type FloorType = "ground" | "first";

export type DietaryType = "veg" | "non-veg";

export type MenuCategoryId =
  | "sweets"
  | "namkeen"
  | "bakery"
  | "cakes"
  | "pastries"
  | "biryani"
  | "curries"
  | "roti-naans"
  | "kababs"
  | "starters"
  | "fried-chicken"
  | "noodles"
  | "fried-rice"
  | "burgers"
  | "mocktails"
  | "milkshakes"
  | "beverages";

export type RateSource = "indiamart-ref" | "in-store-confirmed" | "unlisted";

export type FulfillmentType = "pickup" | "delivery" | "dine_in";
export type PaymentMethod = "cod" | "pay_at_counter";
export type PaymentStatus = "unpaid" | "pending" | "paid" | "refunded" | "failed";

export interface MenuItemVariant {
  id?: number;
  label: string;
  shortLabel: string;
  multiplier: number;
  overrideRate?: number | null;
  effectiveRate?: number | null;
  available?: boolean;
  priceSource?: string;
}

export interface MenuItem {
  id: string;
  name: string;
  category: MenuCategoryId;
  floor: FloorType;
  dietary: DietaryType;
  rate: number | null;
  globalRate?: number | null;
  unit: string;
  rateLabel?: string;
  rateSource: RateSource;
  priceSource?: string;
  available: boolean;
  globalAvailable?: boolean;
  visible?: boolean;
  featured?: boolean;
  description?: string;
  note?: string;
  imageUrl?: string;
  variants?: MenuItemVariant[];
}

export interface MenuCategory {
  id: MenuCategoryId;
  label: string;
  floor: FloorType;
  subtitle: string;
}

export interface Branch {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  badge: string;
  address: string;
  pin: string;
  primaryPhone: string;
  whatsappPhone: string;
  secondaryPhones: { label: string; number: string }[];
  hoursSummary: string;
  hoursDetail: string;
  isHoursVerified: boolean;
  openHour: number;
  openMinute: number;
  closeHour: number;
  closeMinute: number;
  floors: string[];
  ratingsSummary: string;
  googleMapsQuery: string;
  latitude?: number;
  longitude?: number;
  imageUrl?: string;
  note?: string;
  active?: boolean;
  codEnabled?: boolean;
  deliveryRadiusKm?: number | null;
  liveStatus?: {
    isOpen: boolean;
    label: string;
  };
}

export interface BrandInfo {
  name: string;
  shortName: string;
  headerSubtitle: string;
  legalName: string;
  gstin: string;
  fssai: string;
  foundedDate: string;
  foundedYear: number;
  founders: string[];
  representative: {
    name: string;
    phone: string;
    role: string;
  };
  email: string;
  originStory: string;
  heritagePillars: string[];
  reputationHighlights: string[];
  socials: {
    youtube: string;
    instagram: string;
    facebook: string;
  };
}

export interface FloorShowcase {
  ground: {
    badge: string;
    title: string;
    hours: string;
    description: string;
    tags: string[];
  };
  first: {
    badge: string;
    title: string;
    hours: string;
    description: string;
    tags: string[];
  };
}

export interface SignaturePromoPricing {
  promoRate: number;
  originalRate: number | null;
  label: string | null;
  active: boolean;
}

export interface SignatureSpecialtiesConfig {
  visible: boolean;
  featuredItemId: string | null;
  specialtyItemIds: string[];
  promotionalPricing: Record<string, SignaturePromoPricing>;
}

export interface StoreData {
  brand: BrandInfo;
  floorShowcase: FloorShowcase;
  signatureSpecialties?: SignatureSpecialtiesConfig;
  categories: MenuCategory[];
  branches: Branch[];
  menu: MenuItem[];
  updatedAt: string;
}
