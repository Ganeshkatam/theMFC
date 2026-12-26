/**
 * Pure presentation helpers for the authenticated Customer Account experience.
 * Zero hardcoded sample customer data, ratings, or points.
 */

export interface AccountOrderLine {
  name?: string;
  quantity?: number;
}

export interface AccountOrderLike {
  id: string;
  status: string;
  fulfillment: string;
  createdAt: string;
  knownSubtotal: number;
  payableTotalInr?: number;
  lines?: AccountOrderLine[];
}

export interface AccountReservationLike {
  id: string;
  status: string;
  reservationStart: string;
  reservationEnd: string;
  guestCount: number;
  branchId: string;
}

export interface StatusPillStyle {
  label: string;
  className: string;
}

const BRANCH_LABELS: Record<string, string> = {
  thagarapuvalasa: "Thagarapuvalasa Branch",
  sangivalasa: "Sangivalasa Branch",
};

export type OrderFilterKey = "all" | "ongoing" | "delivered" | "cancelled";

export const ORDER_FILTER_OPTIONS: { key: OrderFilterKey; label: string }[] = [
  { key: "all", label: "All Orders" },
  { key: "ongoing", label: "Ongoing" },
  { key: "delivered", label: "Delivered" },
  { key: "cancelled", label: "Cancelled" },
];

const DELIVERED_ORDER_STATUSES = new Set(["DELIVERED", "COMPLETED", "HANDED_OVER"]);
const CANCELLED_ORDER_STATUSES = new Set(["CANCELLED", "REJECTED"]);

export function getFirstName(name?: string | null): string {
  const first = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)[0];
  return first || "";
}

export function getOrderFilterGroup(
  status?: string | null
): Exclude<OrderFilterKey, "all"> {
  const s = String(status || "").trim().toUpperCase();
  if (DELIVERED_ORDER_STATUSES.has(s)) return "delivered";
  if (CANCELLED_ORDER_STATUSES.has(s)) return "cancelled";
  return "ongoing";
}

export function isOrderDeliveredStatus(status?: string | null): boolean {
  return DELIVERED_ORDER_STATUSES.has(String(status || "").trim().toUpperCase());
}

export function filterOrdersByKey<T extends Pick<AccountOrderLike, "status">>(
  orders: T[],
  filter: OrderFilterKey
): T[] {
  if (!Array.isArray(orders) || filter === "all") return Array.isArray(orders) ? orders : [];
  return orders.filter((order) => getOrderFilterGroup(order.status) === filter);
}

export function getAccountInitials(name?: string | null): string {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "MC";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function formatAccountBranch(branchId?: string | null): string {
  const key = String(branchId || "").trim().toLowerCase();
  if (!key) return "MFC Branch";
  if (BRANCH_LABELS[key]) return BRANCH_LABELS[key];
  return `${key.charAt(0).toUpperCase()}${key.slice(1).replaceAll("-", " ")} Branch`;
}

export function summarizeOrderLines(lines?: AccountOrderLine[] | null): string {
  if (!Array.isArray(lines) || lines.length === 0) return "Order items";
  const names = lines
    .map((l) => String(l?.name || "").trim())
    .filter(Boolean);
  if (names.length === 0) return `${lines.length} item${lines.length === 1 ? "" : "s"}`;
  if (names.length <= 2) return names.join(", ");
  return `${names[0]}, ${names[1]} +${names.length - 2} more`;
}

export function formatOrderStatusPill(status?: string | null): StatusPillStyle {
  const s = String(status || "").trim().toUpperCase();
  switch (s) {
    case "DELIVERED":
      return { label: "Delivered", className: "bg-[#E7F5EC] text-[#166534]" };
    case "COMPLETED":
      return { label: "Completed", className: "bg-[#E7F5EC] text-[#166534]" };
    case "HANDED_OVER":
      return { label: "Picked Up", className: "bg-[#E7F5EC] text-[#166534]" };
    case "ACCEPTED":
      return { label: "Confirmed", className: "bg-[#EBF3FF] text-[#1D4ED8]" };
    case "PREPARING":
    case "IN_PREPARATION":
      return { label: "Preparing", className: "bg-[#FEF3C7] text-[#92400E]" };
    case "READY":
      return { label: "Ready", className: "bg-[#ECFDF5] text-[#047857]" };
    case "SUBMITTED":
    case "PENDING":
      return { label: "Pending", className: "bg-[#FFF3E3] text-[#9A3412]" };
    case "REJECTED":
      return { label: "Rejected", className: "bg-[#FEE2E2] text-[#991B1B]" };
    case "CANCELLED":
      return { label: "Cancelled", className: "bg-[#FEE2E2] text-[#991B1B]" };
    default: {
      const clean = s ? s.charAt(0) + s.slice(1).toLowerCase().replaceAll("_", " ") : "Unknown";
      return { label: clean, className: "bg-[#F4F1EE] text-[#4E433A]" };
    }
  }
}

export function formatReservationStatusPill(status?: string | null): StatusPillStyle {
  const s = String(status || "").trim().toUpperCase();
  switch (s) {
    case "CONFIRMED":
      return { label: "Confirmed", className: "bg-[#E7F5EC] text-[#166534]" };
    case "CHECKED_IN":
      return { label: "Checked In", className: "bg-[#EBF3FF] text-[#1D4ED8]" };
    case "COMPLETED":
      return { label: "Completed", className: "bg-[#E7F5EC] text-[#166534]" };
    case "PENDING":
      return { label: "Pending", className: "bg-[#FFF3E3] text-[#9A3412]" };
    case "REJECTED":
      return { label: "Rejected", className: "bg-[#FEE2E2] text-[#991B1B]" };
    case "CANCELLED":
      return { label: "Cancelled", className: "bg-[#FEE2E2] text-[#991B1B]" };
    case "NO_SHOW":
      return { label: "No Show", className: "bg-[#FEE2E2] text-[#991B1B]" };
    default: {
      const clean = s ? s.charAt(0) + s.slice(1).toLowerCase().replaceAll("_", " ") : "Unknown";
      return { label: clean, className: "bg-[#F4F1EE] text-[#4E433A]" };
    }
  }
}

export function formatAccountDateTime(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatAccountDate(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatAccountTime(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
  });
}

const ACTIVE_RESERVATION_STATUSES = new Set(["PENDING", "CONFIRMED", "CHECKED_IN"]);

/**
 * Selects the nearest upcoming active reservation strictly from real API data.
 */
export function selectUpcomingReservation<T extends AccountReservationLike>(
  reservations: T[],
  nowMs = Date.now()
): T | null {
  if (!Array.isArray(reservations) || reservations.length === 0) return null;
  const upcoming = reservations
    .filter((r) => {
      if (!ACTIVE_RESERVATION_STATUSES.has(String(r.status || "").toUpperCase())) {
        return false;
      }
      const endMs = new Date(r.reservationEnd || r.reservationStart).getTime();
      return Number.isFinite(endMs) && endMs >= nowMs;
    })
    .sort(
      (a, b) =>
        new Date(a.reservationStart).getTime() - new Date(b.reservationStart).getTime()
    );
  return upcoming[0] ?? null;
}

export function canCancelReservation(status?: string | null): boolean {
  const s = String(status || "").trim().toUpperCase();
  return s === "PENDING" || s === "CONFIRMED";
}

export function formatPaymentMethodLabel(method?: string): string {
  if (method === "cod") return "COD";
  if (method === "pay_at_counter") return "Pay at Counter";
  return "";
}

export function formatPaymentStatusLabel(status?: string): string {
  if (!status) return "";
  return status.charAt(0).toUpperCase() + status.slice(1);
}
