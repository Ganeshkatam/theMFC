import type { AuthUser, GenderValue, PaymentMethod, PaymentStatus } from "@/lib/api";

export type DeliverySectionId =
  | "overview"
  | "live"
  | "riders"
  | "assignments"
  | "settings";

export type DeliveryStatus =
  | "UNASSIGNED"
  | "ASSIGNED"
  | "ACCEPTED"
  | "PICKED_UP"
  | "DELIVERED"
  | "CANCELLED";

export type QueueFilterValue =
  | "live"
  | "UNASSIGNED"
  | "ASSIGNED"
  | "ACCEPTED"
  | "PICKED_UP"
  | "DELIVERED"
  | "CANCELLED"
  | "all";

export type RiderStatus = "active" | "suspended" | "revoked";

export type RiderPresenceState =
  | "OFFLINE"
  | "ONLINE_AVAILABLE"
  | "ONLINE_BUSY"
  | "CONNECTION_LOST"
  | "LOCATION_STALE"
  | "INACTIVE";

export interface RiderPresence {
  state: RiderPresenceState;
  label: string;
  connected: boolean;
  availableForAssignment: boolean;
  hasActiveDelivery: boolean;
  activeDeliveryCount: number;
  lastHeartbeatAt: string | null;
  heartbeatAgeSec: number | null;
  lastLocationAt: string | null;
  locationAgeSec: number | null;
  locationFresh: boolean;
  lastActivityAt: string | null;
  appState?: "foreground" | "background" | null;
}

export interface RiderRecord {
  id: string;
  riderCode?: string | null;
  branchId: string;
  name: string;
  email: string;
  phone: string;
  gender?: GenderValue | null;
  avatarUrl?: string | null;
  status: RiderStatus;
  available?: boolean;
  membershipStatus?: string;
  presence?: RiderPresence;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface QueueOrderLine {
  productId: string;
  name: string;
  quantity: number;
  unit: string;
  lineSubtotal: number | null;
}

export interface DeliveryRecord {
  id: string;
  orderId: string;
  branchId: string;
  status: DeliveryStatus | string;
  currentRiderId: string | null;
  riderName: string | null;
  riderPhone: string | null;
  isVerified?: boolean;
  acceptedAt?: string | null;
  pickedUpAt?: string | null;
  deliveredAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  customerName: string | null;
  customerPhone: string | null;
  deliveryAddress: string | null;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  knownSubtotal: number | null;
  hasUnlistedRates: boolean;
  instructions: string | null;
  lines: QueueOrderLine[];
}

export interface DeliveryEventRecord {
  id: string;
  deliveryId: string;
  orderId: string;
  branchId: string;
  actorType: string;
  actorId: string | null;
  actorEmail: string;
  action: string;
  fromStatus: string | null;
  toStatus: string;
  riderId: string | null;
  reason: string | null;
  createdAt: string;
}

export interface DeliveryMetrics {
  activeDeliveries: number;
  queuedOrders: number;
  totalRiders: number;
  onlineRiders: number;
  offlineRiders: number;
  inactiveRiders: number;
}

export function isActiveDelivery(status: string): boolean {
  return status === "ASSIGNED" || status === "ACCEPTED" || status === "PICKED_UP";
}

export function isQueuedDelivery(status: string): boolean {
  return status === "UNASSIGNED";
}

export function isLiveDelivery(status: string): boolean {
  return isQueuedDelivery(status) || isActiveDelivery(status);
}

export function canAssignOrReassign(status: string): boolean {
  return status === "UNASSIGNED" || status === "ASSIGNED" || status === "ACCEPTED";
}

export function isRiderOnline(
  rider: Pick<RiderRecord, "status" | "available" | "presence">
): boolean {
  if (rider.presence) {
    return rider.status === "active" && rider.presence.connected;
  }
  return rider.status === "active" && rider.available === true;
}

export function formatAgeSeconds(sec?: number | null): string {
  if (sec === null || sec === undefined || !Number.isFinite(sec)) return "—";
  if (sec < 5) return "Just now";
  if (sec < 60) return `${Math.floor(sec)}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}

export function computeDeliveryMetrics(
  deliveries: Pick<DeliveryRecord, "status">[],
  riders: Pick<RiderRecord, "id" | "status" | "available">[]
): DeliveryMetrics {
  let activeDeliveries = 0;
  let queuedOrders = 0;
  for (const d of deliveries) {
    if (isActiveDelivery(d.status)) activeDeliveries += 1;
    else if (isQueuedDelivery(d.status)) queuedOrders += 1;
  }

  // Deduplicate by rider ID across branches when aggregating owner-wide counts
  const uniqueRiders = new Map<string, Pick<RiderRecord, "id" | "status" | "available">>();
  for (const r of riders) {
    const prev = uniqueRiders.get(r.id);
    if (!prev || (isRiderOnline(r) && !isRiderOnline(prev))) {
      uniqueRiders.set(r.id, r);
    }
  }

  let onlineRiders = 0;
  let offlineRiders = 0;
  let inactiveRiders = 0;
  for (const r of uniqueRiders.values()) {
    if (r.status !== "active") {
      inactiveRiders += 1;
      offlineRiders += 1;
    } else if (r.available === true) {
      onlineRiders += 1;
    } else {
      offlineRiders += 1;
    }
  }

  return {
    activeDeliveries,
    queuedOrders,
    totalRiders: uniqueRiders.size,
    onlineRiders,
    offlineRiders,
    inactiveRiders,
  };
}

export function countAssignedActiveDeliveries(
  deliveries: Pick<DeliveryRecord, "branchId" | "currentRiderId" | "status">[]
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const d of deliveries) {
    if (!d.currentRiderId || !isActiveDelivery(d.status)) continue;
    const key = `${d.branchId}:${d.currentRiderId}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return counts;
}

export function filterDeliveries(
  deliveries: DeliveryRecord[],
  filter: QueueFilterValue
): DeliveryRecord[] {
  if (filter === "all") return deliveries;
  if (filter === "live") return deliveries.filter((d) => isLiveDelivery(d.status));
  return deliveries.filter((d) => d.status === filter);
}

export function formatDeliveryStatus(status: string): string {
  return status.replaceAll("_", " ");
}

export function deliveryStatusBadgeClass(status: string): string {
  switch (status) {
    case "UNASSIGNED":
      return "bg-[#EFF6FF] text-[#1D4ED8]";
    case "ASSIGNED":
      return "bg-[#FDF3E7] text-[#9E5705]";
    case "ACCEPTED":
      return "bg-[#F5F3FF] text-[#6D28D9]";
    case "PICKED_UP":
      return "bg-brand-soft text-brand";
    case "DELIVERED":
      return "bg-[#EAF6EE] text-success";
    case "CANCELLED":
      return "bg-[#FCECED] text-[#991B1B]";
    default:
      return "bg-subtle text-ink";
  }
}

export function formatRelativeTimestamp(iso?: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function getRiderInitials(name: string): string {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "R";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function resolveDeliveryPermissions(user: AuthUser): {
  canManageRiders: boolean;
  canAssignDeliveries: boolean;
  canManageDeliverySettings: boolean;
} {
  if (user.role === "owner") {
    return {
      canManageRiders: true,
      canAssignDeliveries: true,
      canManageDeliverySettings: true,
    };
  }
  const activeRoles = new Set(
    (user.memberships || []).filter((m) => m.status === "active").map((m) => m.role)
  );
  if (
    user.role === "branch_manager" ||
    user.role === "manager" ||
    activeRoles.has("branch_manager")
  ) {
    return {
      canManageRiders: true,
      canAssignDeliveries: true,
      canManageDeliverySettings: true,
    };
  }
  return {
    canManageRiders: false,
    canAssignDeliveries: false,
    canManageDeliverySettings: false,
  };
}
