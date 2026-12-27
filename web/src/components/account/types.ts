export type GenderValue = "male" | "female" | "other" | "prefer_not_to_say";
export type AddressTag = "Home" | "Work" | "Other";
export type PreferredFulfillment = "delivery" | "pickup" | "dine_in";
export type ParticipatingBranchId = "thagarapuvalasa" | "sangivalasa";

export interface SavedAddress {
  id: string;
  tag: AddressTag;
  recipientName?: string;
  contactNumber?: string;
  doorNo: string;
  addressLine2?: string;
  street: string;
  locality?: string;
  city?: string;
  state?: string;
  pin: string;
  deliveryInstructions?: string;
  isDefault: boolean;
}

export interface AddressInput {
  tag: AddressTag;
  recipientName: string | null;
  contactNumber: string | null;
  doorNo: string;
  addressLine2: string | null;
  street: string;
  locality: string | null;
  city: string | null;
  state: string | null;
  pin: string;
  deliveryInstructions: string | null;
  isDefault: boolean;
}

export interface CustomerPreferences {
  preferredFulfillment: PreferredFulfillment;
  preferredBranchId: ParticipatingBranchId | null;
  updatedAt?: string | null;
}

export interface NotificationPrefs {
  emailEnabled: boolean;
  inAppEnabled: boolean;
  pushEnabled: boolean;
  orderUpdatesEnabled: boolean;
  reservationUpdatesEnabled: boolean;
  promotionalOffersEnabled: boolean;
}

export interface CustomerSession {
  id: string;
  userAgent: string;
  createdAt: string;
  current: boolean;
}

export const GENDER_LABELS: Record<GenderValue, string> = {
  male: "Male",
  female: "Female",
  other: "Other",
  prefer_not_to_say: "Prefer not to say",
};

export const PARTICIPATING_BRANCH_OPTIONS: {
  value: "" | ParticipatingBranchId;
  label: string;
  description?: string;
}[] = [
  { value: "", label: "No preference", description: "Choose each time you order" },
  {
    value: "thagarapuvalasa",
    label: "Thagarapuvalasa",
    description: "Dine-in, pickup & delivery",
  },
  {
    value: "sangivalasa",
    label: "Sangivalasa",
    description: "Dine-in, pickup & delivery",
  },
];

export function formatIndianPhoneDisplay(phone?: string | null): string {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    const local = digits.slice(2);
    return `+91 ${local.slice(0, 5)} ${local.slice(5)}`;
  }
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return phone;
}

export function formatDobDisplay(iso?: string | null): string {
  if (!iso) return "";
  const match = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return "";
  const d = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatAddressSummary(a: SavedAddress): string {
  const parts = [
    a.doorNo,
    a.addressLine2,
    a.street,
    a.locality,
    a.city,
    a.state,
  ]
    .map((p) => String(p || "").trim())
    .filter(Boolean);
  const base = parts.join(", ");
  return a.pin ? `${base} – ${a.pin}` : base;
}
