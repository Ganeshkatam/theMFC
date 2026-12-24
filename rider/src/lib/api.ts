export const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "https://api.mfc.grkone.in"
).replace(/\/+$/, "");

const RIDER_TOKEN_KEY = "mfc_rider_token";

export function getRiderToken(): string {
  try {
    return window.localStorage.getItem(RIDER_TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function setRiderToken(token: string | null) {
  try {
    if (token) window.localStorage.setItem(RIDER_TOKEN_KEY, token);
    else window.localStorage.removeItem(RIDER_TOKEN_KEY);
  } catch {}
}

export interface RiderProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: "active" | "suspended" | "revoked";
  available: boolean;
}

export interface RiderDeliveryLine {
  productId: string;
  name: string;
  quantity: number;
  unit: string;
  lineSubtotal: number | null;
}

export type PaymentMethod = "cod" | "pay_at_counter";
export type PaymentStatus = "unpaid" | "pending" | "paid" | "refunded" | "failed";

export function formatPaymentMethod(method?: string | null): string {
  if (method === "cod") return "COD";
  if (method === "pay_at_counter") return "Pay at Counter";
  return "COD";
}

export function formatPaymentStatus(status?: string | null): string {
  if (!status) return "Unpaid";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export interface RiderDelivery {
  id: string;
  orderId: string;
  branchId: string;
  status: "UNASSIGNED" | "ASSIGNED" | "ACCEPTED" | "PICKED_UP" | "DELIVERED";
  currentRiderId?: string | null;
  isVerified?: boolean;
  deliveryAddress: string | null;
  customerName: string | null;
  customerPhone: string | null;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  paidAt?: string | null;
  paymentCollectedAmountInr?: number | null;
  knownSubtotal: number | null;
  hasUnlistedRates?: boolean;
  instructions?: string | null;
  lines?: RiderDeliveryLine[];
  acceptedAt?: string | null;
  pickedUpAt?: string | null;
  deliveredAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export async function riderFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const token = typeof window !== "undefined" ? getRiderToken() : "";
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    credentials: "include",
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}
