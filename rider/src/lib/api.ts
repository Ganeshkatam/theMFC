export const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"
).replace(/\/+$/, "");

export interface RiderProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: "active" | "suspended" | "revoked";
  available: boolean;
}

export interface RiderDelivery {
  id: string;
  orderId: string;
  branchId: string;
  status: "UNASSIGNED" | "ASSIGNED" | "ACCEPTED" | "PICKED_UP" | "DELIVERED";
  deliveryAddress?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  knownSubtotal?: number;
  updatedAt?: string;
}

export async function riderFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: "include",
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}
