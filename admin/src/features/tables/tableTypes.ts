import type { AuthUser } from "@/lib/api";

export type TablesSectionId =
  | "tables"
  | "reservations"
  | "sessions"
  | "layout"
  | "settings";

export type DiningTableVisualStatus =
  | "available"
  | "occupied"
  | "reserved"
  | "out_of_service";

export interface DiningTable {
  id: string;
  branchId: string;
  tableCode: string;
  label: string;
  capacity: number;
  section?: string;
  floorOrder?: number;
  posX?: number | null;
  posY?: number | null;
  available: boolean;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface DineInSession {
  id: string;
  branchId: string;
  tableId: string;
  customerId?: string | null;
  guestCount: number;
  status: "OPEN" | "CLOSED";
  notes?: string | null;
  openedAt?: string;
  closedAt?: string | null;
}

export interface DineInSessionOrder {
  id: string;
  status: string;
  knownSubtotal: number;
  hasUnlistedRates: boolean;
  createdAt: string;
}

export interface DineInSessionDetail extends DineInSession {
  orders: DineInSessionOrder[];
}

export interface AdminReservation {
  id: string;
  branchId: string;
  referenceCode: string;
  source?: "customer" | "staff";
  customerId?: string | null;
  customerName?: string;
  guestName?: string;
  guestPhone?: string;
  customerEmail?: string;
  tableId: string | null;
  tableCode?: string;
  tableLabel?: string;
  tableCapacity?: number;
  dineInSessionId: string | null;
  guestCount: number;
  reservationStart: string;
  reservationEnd: string;
  status: string;
  notes: string | null;
  decisionReason: string | null;
  cancellationReason?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface ReservationAuditLog {
  id: string;
  reservationId: string;
  branchId: string;
  actorType: string;
  actorId: string | null;
  actorLabel: string | null;
  action: string;
  previousStatus: string | null;
  newStatus: string;
  reason: string | null;
  createdAt: string;
}

export const TABLE_STATUS_META: Record<
  DiningTableVisualStatus,
  {
    label: string;
    tileClass: string;
    iconClass: string;
    pillClass: string;
    dotClass: string;
  }
> = {
  available: {
    label: "Available",
    tileClass: "border-[#CBE7D4] bg-[#F1F9F3] hover:border-[#8AD1A3]",
    iconClass: "text-[#1F7A44]",
    pillClass: "bg-[#E2F3E7] text-[#14663B]",
    dotClass: "bg-[#1F7A44]",
  },
  occupied: {
    label: "Occupied",
    tileClass: "border-[#F4C4C9] bg-[#FEF2F3] hover:border-[#E58A94]",
    iconClass: "text-[#B42332]",
    pillClass: "bg-[#FADCE0] text-[#991B1B]",
    dotClass: "bg-[#B42332]",
  },
  reserved: {
    label: "Reserved",
    tileClass: "border-[#DACDF6] bg-[#F6F2FE] hover:border-[#B69AEF]",
    iconClass: "text-[#6D28D9]",
    pillClass: "bg-[#EAE2FC] text-[#5B21B6]",
    dotClass: "bg-[#7C3AED]",
  },
  out_of_service: {
    label: "Out of Service",
    tileClass: "border-[#DDD8D2] bg-[#F3F1EE] hover:border-[#BEB7AF]",
    iconClass: "text-[#6B7280]",
    pillClass: "bg-[#E6E3DF] text-[#4B5563]",
    dotClass: "bg-[#6B7280]",
  },
};

export function reservationStatusBadgeClass(status: string): string {
  switch (status) {
    case "CONFIRMED":
      return "bg-[#EAF6EE] text-[#14663B]";
    case "PENDING":
      return "bg-[#FDF3E7] text-[#9E5705]";
    case "CHECKED_IN":
      return "bg-[#F5F3FF] text-[#5B21B6]";
    case "COMPLETED":
      return "bg-subtle text-ink";
    case "REJECTED":
    case "NO_SHOW":
      return "bg-[#FCECED] text-[#991B1B]";
    case "CANCELLED":
      return "bg-[#F3F1EE] text-[#6B7280]";
    default:
      return "bg-subtle text-ink";
  }
}

export function formatReservationStatusLabel(status: string): string {
  return status
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function isSameLocalDay(iso: string, nowMs: number = Date.now()): boolean {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date(nowMs);
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export function formatTimeShort(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function formatSessionDuration(
  openedAt?: string | null,
  closedAt?: string | null,
  nowMs: number = Date.now()
): string {
  if (!openedAt) return "—";
  const startMs = new Date(openedAt).getTime();
  if (Number.isNaN(startMs)) return "—";
  const endMs = closedAt ? new Date(closedAt).getTime() : nowMs;
  if (Number.isNaN(endMs)) return "—";
  const totalMin = Math.max(0, Math.floor((endMs - startMs) / 60_000));
  if (totalMin < 60) return `${totalMin} min`;
  const hrs = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  return mins === 0 ? `${hrs}h` : `${hrs}h ${mins}m`;
}

export function getTodaysReservations(
  reservations: AdminReservation[],
  nowMs: number = Date.now()
): AdminReservation[] {
  return reservations
    .filter((r) => isSameLocalDay(r.reservationStart, nowMs))
    .filter((r) => r.status !== "CANCELLED" && r.status !== "REJECTED")
    .sort(
      (a, b) =>
        new Date(a.reservationStart).getTime() - new Date(b.reservationStart).getTime()
    );
}

export interface DerivedTableState {
  table: DiningTable;
  status: DiningTableVisualStatus;
  activeSession: DineInSession | null;
  upcomingReservation: AdminReservation | null;
}

/**
 * Derive authoritative visual table status strictly from live DB state:
 * 1. Inactive or unavailable -> out_of_service
 * 2. Active OPEN dine-in session -> occupied
 * 3. Upcoming PENDING/CONFIRMED reservation for today -> reserved
 * 4. Otherwise -> available
 */
export function deriveTableStates(
  tables: DiningTable[],
  openSessions: DineInSession[],
  reservations: AdminReservation[],
  nowMs: number = Date.now()
): DerivedTableState[] {
  const openByKey = new Map<string, DineInSession>();
  for (const s of openSessions) {
    if (s.status === "OPEN") {
      openByKey.set(`${s.branchId}:${s.tableId}`, s);
    }
  }

  const upcomingByKey = new Map<string, AdminReservation>();
  const activeResv = reservations
    .filter(
      (r) =>
        r.tableId &&
        (r.status === "PENDING" || r.status === "CONFIRMED") &&
        isSameLocalDay(r.reservationStart, nowMs) &&
        new Date(r.reservationEnd).getTime() >= nowMs
    )
    .sort(
      (a, b) =>
        new Date(a.reservationStart).getTime() - new Date(b.reservationStart).getTime()
    );

  for (const r of activeResv) {
    const key = `${r.branchId}:${r.tableId}`;
    if (!upcomingByKey.has(key)) {
      upcomingByKey.set(key, r);
    }
  }

  return tables.map((table) => {
    const key = `${table.branchId}:${table.id}`;
    const activeSession = openByKey.get(key) ?? null;
    const upcomingReservation = upcomingByKey.get(key) ?? null;

    let status: DiningTableVisualStatus = "available";
    if (!table.active || !table.available) {
      status = "out_of_service";
    } else if (activeSession) {
      status = "occupied";
    } else if (upcomingReservation) {
      status = "reserved";
    }

    return { table, status, activeSession, upcomingReservation };
  });
}

export function resolveTablesPermissions(user: AuthUser): {
  canManageTables: boolean;
  canManageReservations: boolean;
  canManageSessions: boolean;
} {
  if (user.role === "owner") {
    return {
      canManageTables: true,
      canManageReservations: true,
      canManageSessions: true,
    };
  }
  const activeRoles = new Set(
    (user.memberships || []).filter((m) => m.status === "active").map((m) => m.role)
  );
  const canManage =
    user.role === "branch_manager" ||
    user.role === "manager" ||
    activeRoles.has("branch_manager");
  return {
    canManageTables: canManage,
    canManageReservations: canManage,
    canManageSessions: canManage,
  };
}
