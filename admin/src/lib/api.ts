import { sanitizeMediaUrlsDeep } from "@/lib/mediaUrl";

export type DashboardPeriod = "today" | "last_7_days" | "last_30_days" | "custom";

export type OperationalRole =
  | "branch_manager"
  | "kitchen_staff"
  | "order_handover_staff";

export type FulfillmentType = "pickup" | "delivery" | "dine_in";
export type PaymentMethod = "cod" | "pay_at_counter";
export type PaymentStatus = "unpaid" | "pending" | "paid" | "refunded" | "failed";

export function formatPaymentMethod(method?: string | null): string {
  if (method === "cod") return "COD";
  if (method === "pay_at_counter") return "Pay at Counter";
  return "";
}

export function formatPaymentStatus(status?: string | null): string {
  if (!status) return "Unpaid";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export function paymentStatusBadgeClass(status?: string | null): string {
  switch (status) {
    case "paid":
      return "bg-[#EAF6EE] text-[#14663b]";
    case "pending":
      return "bg-[#FDF3E7] text-[#9e5705]";
    case "refunded":
      return "bg-subtle text-ink";
    case "failed":
      return "bg-[#FCECED] text-[#991B1B]";
    default:
      return "bg-subtle text-muted";
  }
}

export interface StaffBranchMembership {
  id: string;
  branchId: string;
  role: OperationalRole;
  status: "active" | "invited" | "suspended" | "revoked";
  extraPermissions?: string[];
}

export type GenderValue = "male" | "female" | "other" | "prefer_not_to_say";

export const GENDER_OPTIONS: { value: "" | GenderValue; label: string }[] = [
  { value: "", label: "Not specified" },
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "other", label: "Other" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
];

export function formatGenderLabel(value?: string | null): string {
  switch (value) {
    case "male":
      return "Male";
    case "female":
      return "Female";
    case "other":
      return "Other";
    case "prefer_not_to_say":
      return "Prefer not to say";
    default:
      return "Not specified";
  }
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: "owner" | "manager" | "branch_manager" | "kitchen_staff" | "order_handover_staff";
  branchId: string | null;
  gender?: GenderValue | null;
  memberships?: StaffBranchMembership[];
}

export interface AdminItemBranchVariantIdentity {
  id: number;
  label: string;
  shortLabel?: string;
  multiplier: number;
  available: boolean;
  branchAvailableOverride?: boolean | null;
  stockQty?: number | null;
  lowStockThreshold?: number;
  effectiveRate: number | null;
  overrideRate: number | null;
}

export interface AdminItemBranchIdentity {
  branchId: string;
  branchName: string;
  visible: boolean;
  available: boolean;
  branchAvailableOverride?: boolean | null;
  stockQty?: number | null;
  lowStockThreshold?: number;
  rate: number | null;
  overrideRate: number | null;
  priceSource: "branch-item-override" | "global-item-rate" | "unlisted";
  variants?: AdminItemBranchVariantIdentity[];
}

export interface BranchInventoryMovement {
  id: string;
  branchId: string;
  menuItemId: string;
  itemName: string;
  variantId: number | null;
  variantLabel: string | null;
  orderId: string | null;
  movementType:
    | "manual_set"
    | "manual_adjust"
    | "order_reserved"
    | "order_restored"
    | "assortment_changed"
    | "availability_changed";
  delta: number | null;
  previousQty: number | null;
  newQty: number | null;
  previousVisible: boolean | null;
  newVisible: boolean | null;
  previousAvailable: boolean | null;
  newAvailable: boolean | null;
  actorEmail: string;
  reason: string | null;
  createdAt: string;
}

export interface MenuItem {
  id: string;
  name: string;
  category: string;
  floor: "ground" | "first";
  dietary: "veg" | "non-veg";
  rate: number | null;
  unit: string;
  available: boolean;
  description?: string;
  imageUrl: string;
  branches?: AdminItemBranchIdentity[];
}

export interface MenuCategory {
  id: string;
  label: string;
  floor?: "ground" | "first";
  subtitle?: string;
  sortOrder?: number;
  imageUrl?: string;
  isSpotlight?: boolean;
  itemCount?: number;
}

export interface Branch {
  id: string;
  name: string;
  shortName: string;
  hoursSummary: string;
  isHoursVerified: boolean;
  imageUrl?: string;
  active?: boolean;
  codEnabled?: boolean;
  deliveryRadiusKm?: number | null;
}

export interface OrderLineRecord {
  productId: string;
  name: string;
  quantity: number;
  unitRate?: number | null;
  unit?: string;
  rateLabel: string;
  lineSubtotal?: number | null;
  variantId?: number | null;
  packMultiplier?: number;
  priceSource?: string | null;
}

export interface OrderRecord {
  id: string;
  branchId: string;
  branchName: string;
  fulfillment: FulfillmentType;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  paidAt?: string | null;
  paymentCollectedAmountInr?: number | null;
  dineInSessionId?: string | null;
  customerName: string;
  customerPhone: string;
  deliveryAddress?: string;
  instructions?: string;
  rejectionReason?: string | null;
  lines: OrderLineRecord[];
  knownSubtotal: number;
  hasUnlistedRates: boolean;
  status: string;
  createdAt: string;
  updatedAt?: string;
}

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: "owner" | "manager";
  branchId: string | null;
  active: boolean;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetId: string | null;
  details: string | null;
}

export interface UserSession {
  id: string;
  createdAt: string;
  expiresAt: string;
  current: boolean;
}

export interface BrandSettings {
  name?: string;
  shortName?: string;
  headerSubtitle?: string;
  legalName?: string;
  gstin?: string;
  fssai?: string;
  email?: string;
}

export interface AnalyticsOverview {
  currency: string;
  timezone: string;
  period: DashboardPeriod;
  startDate: string;
  endDate: string;
  branchScope: string | null;
  knownSubtotal: {
    amountInr: number;
    previousAmountInr: number;
    deltaPercent: number | null;
    unlistedOrderCount: number;
  };
  orders: {
    total: number;
    previousTotal: number;
    deltaPercent: number | null;
    cancelledCount: number;
  };
  activeOrders: number;
  soldOutItems: number;
  totalMenuItems: number;
  generatedAt: string;
}

export interface AnalyticsTrend {
  currency: string;
  timezone: string;
  period: DashboardPeriod;
  startDate: string;
  endDate: string;
  branchScope: string | null;
  granularity: "hour" | "day";
  hasUnlistedRates: boolean;
  series: {
    bucketKey: string;
    label: string;
    currentSubtotalInr: number;
    previousSubtotalInr: number;
    orderCount: number;
  }[];
  generatedAt: string;
}

export interface AnalyticsFulfillment {
  timezone: string;
  period: DashboardPeriod;
  startDate: string;
  endDate: string;
  branchScope: string | null;
  totalOrders: number;
  channels: {
    channel: "pickup" | "delivery" | "other";
    label: string;
    count: number;
    percentage: number;
  }[];
  generatedAt: string;
}

export interface AnalyticsTopProducts {
  currency: string;
  rankingMetric: string;
  items: {
    productId: string;
    name: string;
    unitsSold: number;
    orderCount: number;
    knownSalesInr: number;
    hasUnlistedRates: boolean;
    previousUnitsSold: number;
    deltaPercent: number | null;
  }[];
  generatedAt: string;
}

export interface AnalyticsCategories {
  currency: string;
  items: {
    categoryId: string;
    label: string;
    unitsSold: number;
    knownSalesInr: number;
  }[];
  generatedAt: string;
}

export interface AnalyticsBranches {
  currency: string;
  items: {
    branchId: string;
    branchName: string;
    shortName: string;
    knownSubtotalInr: number;
    previousSubtotalInr: number;
    deltaPercent: number | null;
    orderCount: number;
  }[];
  generatedAt: string;
}

export const API_BASE = (
  process.env.NEXT_PUBLIC_MFC_API_URL || "http://localhost:4000"
).replace(/\/+$/, "");

const TOKEN_KEY = "mfc_admin_token";

export function getStoredToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null, remember = false) {
  try {
    if (token) {
      if (remember) {
        localStorage.setItem(TOKEN_KEY, token);
        sessionStorage.removeItem(TOKEN_KEY);
      } else {
        sessionStorage.setItem(TOKEN_KEY, token);
        localStorage.removeItem(TOKEN_KEY);
      }
    } else {
      sessionStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Ignore storage restriction
  }
}

export function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const token = getStoredToken();
  return {
    ...extra,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

const NON_EXPIRY_AUTH_PATHS = [
  "/auth/login",
  "/auth/logout",
  "/auth/setup-owner",
  "/auth/setup-status",
  "/auth/change-password",
  "/auth/invitations/accept",
  "/auth/me",
];

function shouldTriggerSessionExpiry(path: string): boolean {
  const cleanPath = path.split("?")[0];
  return !NON_EXPIRY_AUTH_PATHS.some((p) => cleanPath === p);
}

const inFlightGets = new Map<string, Promise<unknown>>();

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const method = (init.method || "GET").toUpperCase();
  const canDedupe = method === "GET" && !init.signal && !init.body;
  const dedupeKey = canDedupe ? `${getStoredToken() ? "auth" : "anon"}:${path}` : "";

  if (canDedupe) {
    const existing = inFlightGets.get(dedupeKey);
    if (existing) {
      return existing as Promise<T>;
    }
  }

  const exec = (async (): Promise<T> => {
    const res = await fetch(`${API_BASE}${path}`, {
      ...init,
      credentials: "include",
      cache: "no-store",
      headers: authHeaders((init.headers as Record<string, string>) || {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401 && shouldTriggerSessionExpiry(path)) {
        unauthorizedHandler?.();
      }
      const err = new Error(data.error || `Request failed (${res.status})`) as Error & {
        status?: number;
      };
      err.status = res.status;
      throw err;
    }
    return sanitizeMediaUrlsDeep(data) as T;
  })();

  if (canDedupe) {
    inFlightGets.set(dedupeKey, exec);
    exec.finally(() => {
      if (inFlightGets.get(dedupeKey) === exec) {
        inFlightGets.delete(dedupeKey);
      }
    }).catch(() => {});
  }

  return exec;
}

export function formatDisplayName(name: string): string {
  const cleaned = String(name || "").trim();
  if (!cleaned) return "User";
  return cleaned
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function formatFirstName(name: string): string {
  return formatDisplayName(name).split(" ")[0] || "User";
}

export function getInitials(name: string): string {
  return (
    String(name || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "U"
  );
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function buildAnalyticsQuery(params: {
  period: DashboardPeriod;
  branchId: string | null;
  startDate?: string;
  endDate?: string;
}): string {
  const sp = new URLSearchParams();
  sp.set("period", params.period);
  if (params.branchId) sp.set("branchId", params.branchId);
  if (params.period === "custom" && params.startDate && params.endDate) {
    sp.set("startDate", params.startDate);
    sp.set("endDate", params.endDate);
  }
  return sp.toString();
}
