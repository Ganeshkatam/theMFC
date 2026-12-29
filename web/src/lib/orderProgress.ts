export type OrderStatusFilter = "all" | "ongoing" | "delivered" | "cancelled";

export interface OrderLineItem {
  productId: string;
  variantId?: number | null;
  name: string;
  unit?: string | null;
  quantity: number;
  unitRate?: number | null;
  lineSubtotal?: number | null;
  rateLabel?: string | null;
  packMultiplier?: number | null;
}

export interface CustomerOrderSummary {
  id: string;
  branchName?: string;
  fulfillment: string;
  paymentMethod?: string;
  paymentStatus?: string;
  paidAt?: string | null;
  couponCode?: string | null;
  discountAmountInr?: number;
  originalSubtotalInr?: number;
  payableTotalInr?: number;
  knownSubtotal: number;
  hasUnlistedRates?: boolean;
  status: string;
  customerMessage?: string;
  rejectionReason?: string | null;
  deliveryAddress?: string | null;
  instructions?: string | null;
  lines?: OrderLineItem[];
  createdAt: string;
}

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface RiderLiveLocation extends GeoPoint {
  heading?: number | null;
  accuracyM?: number | null;
  updatedAt?: string | null;
}

export interface OrderTrackingSnapshot {
  status?: string;
  overallStatus?: string;
  completedAt?: string | null;
  rejectionReason?: string | null;
  branchLocation?: (GeoPoint & { name?: string | null }) | null;
  kitchen: { status: string; ready: boolean; updatedAt: string | null } | null;
  pickup: { status: string; ready: boolean; handedOverAt: string | null } | null;
  delivery: {
    status: string;
    pickedUpAt: string | null;
    deliveredAt: string | null;
    isVerified: boolean;
    rider?: { assigned?: boolean; firstName?: string | null };
    destination?: GeoPoint | null;
    riderLocation?: RiderLiveLocation | null;
  } | null;
  timeline: { status: string; message: string; timestamp: string }[];
}

export interface OrderProgressStep {
  key: string;
  label: string;
  timestamp: string | null;
  state: "completed" | "current" | "upcoming" | "cancelled";
}

export interface OrderCalloutInfo {
  title: string;
  subtitle: string;
  icon: "placed" | "preparing" | "ready" | "rider" | "delivered" | "cancelled";
  actionLabel: string;
}

export const DELIVERED_STATUSES = new Set([
  "COMPLETED",
  "DELIVERED",
  "HANDED_OVER",
]);

export const CANCELLED_STATUSES = new Set(["REJECTED", "CANCELLED"]);

export const ORDER_POLL_FAST_MS = 8_000;
export const ORDER_POLL_NORMAL_MS = 12_000;
export const ORDER_POLL_MAX_BACKOFF_MS = 45_000;

export function resolveOrderPollDelayMs({
  status,
  tracking,
  errorCount = 0,
}: {
  status?: string | null;
  tracking?: OrderTrackingSnapshot | null;
  errorCount?: number;
}): number | null {
  if (isTerminalStatus(status, tracking)) {
    return null;
  }
  const code = getDisplayStatusCode({ status: status ?? "" }, tracking);
  const base =
    code === "OUT_FOR_DELIVERY" ||
    code === "PICKED_UP" ||
    code === "PREPARING" ||
    code === "IN_PROGRESS"
      ? ORDER_POLL_FAST_MS
      : ORDER_POLL_NORMAL_MS;
  const safeErrors = Math.max(0, Math.floor(errorCount));
  if (safeErrors === 0) return base;
  return Math.min(
    ORDER_POLL_MAX_BACKOFF_MS,
    base * 2 ** Math.min(safeErrors, 3)
  );
}

export function formatLastUpdatedLabel(
  updatedAtMs: number | null,
  nowMs: number = Date.now()
): string {
  if (!updatedAtMs || !Number.isFinite(updatedAtMs)) return "";
  const diffSec = Math.max(0, Math.floor((nowMs - updatedAtMs) / 1000));
  if (diffSec < 5) return "Just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  return formatShortTime(new Date(updatedAtMs).toISOString()) ?? "";
}

export function isTerminalStatus(
  status?: string | null,
  tracking?: OrderTrackingSnapshot | null
): boolean {
  const s = (tracking?.overallStatus || status || "").toUpperCase();
  if (DELIVERED_STATUSES.has(s) || CANCELLED_STATUSES.has(s)) return true;
  if (tracking?.completedAt) return true;
  if (tracking?.delivery?.status?.toUpperCase() === "DELIVERED") return true;
  if (tracking?.pickup?.handedOverAt) return true;
  return false;
}

export function getOrderFilterGroup(
  status: string,
  tracking?: OrderTrackingSnapshot | null
): Exclude<OrderStatusFilter, "all"> {
  const s = (tracking?.overallStatus || status || "").toUpperCase();
  if (
    DELIVERED_STATUSES.has(s) ||
    tracking?.delivery?.status?.toUpperCase() === "DELIVERED" ||
    Boolean(tracking?.pickup?.handedOverAt)
  ) {
    return "delivered";
  }
  if (CANCELLED_STATUSES.has(s)) return "cancelled";
  return "ongoing";
}

export function getDisplayStatusCode(
  order: Pick<CustomerOrderSummary, "status">,
  tracking?: OrderTrackingSnapshot | null
): string {
  const deliveryStatus = tracking?.delivery?.status?.toUpperCase();
  const pickupStatus = tracking?.pickup?.status?.toUpperCase();
  const kitchenStatus = tracking?.kitchen?.status?.toUpperCase();
  const base = (tracking?.overallStatus || order.status || "").toUpperCase();

  if (CANCELLED_STATUSES.has(base)) return base;
  if (DELIVERED_STATUSES.has(base)) return base;
  if (deliveryStatus === "DELIVERED") return "DELIVERED";
  if (deliveryStatus === "PICKED_UP" || deliveryStatus === "OUT_FOR_DELIVERY") {
    return "OUT_FOR_DELIVERY";
  }
  if (tracking?.pickup?.handedOverAt || pickupStatus === "HANDED_OVER") {
    return "HANDED_OVER";
  }
  if (tracking?.pickup?.ready || pickupStatus === "READY" || pickupStatus === "READY_FOR_PICKUP") {
    return "READY_FOR_PICKUP";
  }
  if (kitchenStatus === "PREPARING" || kitchenStatus === "IN_PROGRESS") {
    return "PREPARING";
  }
  if (kitchenStatus === "READY") {
    return "READY";
  }
  return base || "PLACED";
}

export function formatFriendlyStatusLabel(code: string): string {
  const s = code.toUpperCase();
  switch (s) {
    case "PLACED":
    case "SUBMITTED":
    case "PENDING":
    case "NEW":
      return "Order Placed";
    case "ACCEPTED":
    case "CONFIRMED":
      return "Confirmed";
    case "PREPARING":
    case "IN_PROGRESS":
      return "Preparing";
    case "READY":
    case "READY_FOR_PICKUP":
      return "Ready for Pickup";
    case "PICKED_UP":
    case "OUT_FOR_DELIVERY":
      return "On the Way";
    case "DELIVERED":
    case "HANDED_OVER":
    case "COMPLETED":
      return "Delivered";
    case "REJECTED":
      return "Rejected";
    case "CANCELLED":
      return "Cancelled";
    default:
      return s
        .replaceAll("_", " ")
        .toLowerCase()
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
}

export function formatFriendlyFulfillmentLabel(
  code: string,
  fulfillment?: string
): string {
  const s = code.toUpperCase();
  if ((s === "COMPLETED" || s === "HANDED_OVER") && fulfillment === "pickup") {
    return "Picked Up";
  }
  if (s === "COMPLETED" && fulfillment === "dine_in") {
    return "Completed";
  }
  return formatFriendlyStatusLabel(s);
}

export function getStatusPillTone(code: string): "ongoing" | "delivered" | "cancelled" {
  const s = code.toUpperCase();
  if (CANCELLED_STATUSES.has(s)) return "cancelled";
  if (DELIVERED_STATUSES.has(s)) return "delivered";
  return "ongoing";
}

export function formatOrderDisplayId(id: string): string {
  const trimmed = id.trim();
  if (!trimmed) return "";
  return trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
}

export function formatFulfillmentLabel(mode: string): string {
  if (mode === "dine_in") return "Dine-In";
  if (mode === "pickup") return "Pickup";
  if (mode === "delivery") return "Delivery";
  return formatFriendlyStatusLabel(mode);
}

export function formatPaymentMethodLabel(method?: string): string {
  if (!method) return "";
  if (method === "cod") return "Cash on Delivery";
  if (method === "pay_at_counter") return "Pay at Counter";
  if (method === "online") return "Online";
  return method
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function formatPaymentStatusLabel(status?: string): string {
  if (!status) return "";
  return status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
}

export function formatOrderDateTime(iso?: string | null): string {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  return new Date(ms).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
}

export function formatShortTime(iso?: string | null): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
}

function findTimelineTimestamp(
  timeline: OrderTrackingSnapshot["timeline"] | undefined,
  patterns: RegExp[]
): string | null {
  if (!timeline || timeline.length === 0) return null;
  for (const event of timeline) {
    const haystack = `${event.status} ${event.message}`;
    if (patterns.some((rx) => rx.test(haystack))) {
      return event.timestamp || null;
    }
  }
  return null;
}

export function buildOrderProgressSteps(
  order: CustomerOrderSummary,
  tracking?: OrderTrackingSnapshot | null
): OrderProgressStep[] {
  const code = getDisplayStatusCode(order, tracking);
  const timeline = tracking?.timeline;
  const placedAt = formatShortTime(order.createdAt);
  const confirmedAt = formatShortTime(
    findTimelineTimestamp(timeline, [/accept/i, /confirm/i])
  );
  const preparingAt = formatShortTime(
    findTimelineTimestamp(timeline, [/prepar/i, /kitchen/i]) ??
      (tracking?.kitchen?.status &&
      /prepar|ready/i.test(tracking.kitchen.status)
        ? tracking.kitchen.updatedAt
        : null)
  );

  if (CANCELLED_STATUSES.has(code)) {
    const cancelledAt = formatShortTime(
      findTimelineTimestamp(timeline, [/cancel/i, /reject/i]) ??
        tracking?.completedAt ??
        null
    );
    return [
      {
        key: "placed",
        label: "Order Placed",
        timestamp: placedAt,
        state: "completed",
      },
      {
        key: "cancelled",
        label: code === "REJECTED" ? "Rejected" : "Cancelled",
        timestamp: cancelledAt,
        state: "cancelled",
      },
    ];
  }

  const isDelivery = order.fulfillment === "delivery";
  const isPickup = order.fulfillment === "pickup";

  const fourthLabel = isDelivery
    ? "On the Way"
    : isPickup
      ? "Ready"
      : "Served";
  const fifthLabel = isDelivery
    ? "Delivered"
    : isPickup
      ? "Picked Up"
      : "Completed";

  const fourthAt = isDelivery
    ? formatShortTime(
        tracking?.delivery?.pickedUpAt ??
          findTimelineTimestamp(timeline, [/picked.?up/i, /out.?for.?delivery/i, /on.?the.?way/i])
      )
    : formatShortTime(
        findTimelineTimestamp(timeline, [/ready/i, /serv/i]) ??
          (tracking?.kitchen?.ready ? tracking.kitchen.updatedAt : null)
      );

  const fifthAt = isDelivery
    ? formatShortTime(
        tracking?.delivery?.deliveredAt ??
          tracking?.completedAt ??
          findTimelineTimestamp(timeline, [/deliver/i, /complet/i])
      )
    : isPickup
      ? formatShortTime(
          tracking?.pickup?.handedOverAt ??
            tracking?.completedAt ??
            findTimelineTimestamp(timeline, [/hand.*over/i, /picked.?up/i, /complet/i])
        )
      : formatShortTime(
          tracking?.completedAt ??
            findTimelineTimestamp(timeline, [/complet/i, /hand.*over/i])
        );

  let activeIndex = 0;
  if (DELIVERED_STATUSES.has(code)) {
    activeIndex = 5; // all 5 completed
  } else if (code === "OUT_FOR_DELIVERY" || code === "PICKED_UP" || code === "READY_FOR_PICKUP") {
    activeIndex = 3;
  } else if (code === "PREPARING" || code === "IN_PROGRESS" || code === "READY") {
    activeIndex = 2;
  } else if (code === "ACCEPTED" || code === "CONFIRMED") {
    activeIndex = 1;
  } else {
    activeIndex = 0;
  }

  const raw: { key: string; label: string; timestamp: string | null }[] = [
    { key: "placed", label: "Order Placed", timestamp: placedAt },
    { key: "confirmed", label: "Confirmed", timestamp: confirmedAt },
    { key: "preparing", label: "Preparing", timestamp: preparingAt },
    { key: "stage4", label: fourthLabel, timestamp: fourthAt },
    { key: "stage5", label: fifthLabel, timestamp: fifthAt },
  ];

  return raw.map((step, idx) => ({
    ...step,
    state:
      idx < activeIndex
        ? "completed"
        : idx === activeIndex
          ? "current"
          : "upcoming",
  }));
}

export function buildOrderCallout(
  order: CustomerOrderSummary,
  tracking?: OrderTrackingSnapshot | null
): OrderCalloutInfo {
  const code = getDisplayStatusCode(order, tracking);
  const riderName = tracking?.delivery?.rider?.firstName?.trim();

  if (CANCELLED_STATUSES.has(code)) {
    return {
      title: code === "REJECTED" ? "This order could not be accepted" : "This order was cancelled",
      subtitle:
        order.rejectionReason ||
        tracking?.rejectionReason ||
        "Contact support if you need help with this order.",
      icon: "cancelled",
      actionLabel: "Order Details",
    };
  }

  if (DELIVERED_STATUSES.has(code)) {
    return {
      title:
        order.fulfillment === "pickup"
          ? "Order picked up"
          : order.fulfillment === "dine_in"
            ? "Order completed"
            : "Order delivered",
      subtitle: "Hope you enjoyed your meal! Share a verified review anytime.",
      icon: "delivered",
      actionLabel: "View & Review",
    };
  }

  if (code === "OUT_FOR_DELIVERY" || code === "PICKED_UP") {
    return {
      title: "Your order is on the way!",
      subtitle: riderName
        ? `Partner ${riderName} is heading to your location.`
        : "Our delivery partner is heading to your location.",
      icon: "rider",
      actionLabel: "Live Tracking",
    };
  }

  if (code === "READY_FOR_PICKUP" || code === "READY") {
    return {
      title: "Your order is ready for pickup!",
      subtitle: "Visit the counter with your verification code to collect your meal.",
      icon: "ready",
      actionLabel: "View Code",
    };
  }

  if (code === "PREPARING" || code === "IN_PROGRESS") {
    return {
      title: "Your food is being prepared",
      subtitle: "Our kitchen is cooking your order fresh right now.",
      icon: "preparing",
      actionLabel: "Live Tracking",
    };
  }

  if (code === "ACCEPTED" || code === "CONFIRMED") {
    return {
      title: "Your order is confirmed",
      subtitle: "Open live tracking to check updates and view your handover code.",
      icon: "preparing",
      actionLabel: "Live Tracking",
    };
  }

  return {
    title: "Order placed",
    subtitle: "We received your order and will confirm it shortly.",
    icon: "placed",
    actionLabel: "Live Tracking",
  };
}
