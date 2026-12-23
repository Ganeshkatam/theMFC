export interface DineInTableResolution {
  branchId: string;
  branchSlug: string;
  branchName: string;
  tableId: string;
  tableCode: string;
  label: string;
  active: boolean;
  available: boolean;
  activeSession: {
    id: string;
    status: "OPEN";
  } | null;
}

export type DineInEligibility =
  | { ok: true; sessionId: string; tableId: string; branchId: string }
  | { ok: false; code: string; error: string };

/**
 * Single canonical frontend predicate mirroring backend `canPlaceDineInOrder`.
 * Requires active === true, available === true, and an OPEN session.
 */
export function canPlaceDineInOrder(
  table: DineInTableResolution | null
): DineInEligibility {
  if (!table) {
    return {
      ok: false,
      code: "TABLE_NOT_FOUND",
      error: "This dining table could not be verified. Please ask staff for assistance.",
    };
  }
  if (table.active !== true) {
    return {
      ok: false,
      code: "TABLE_INACTIVE",
      error: `Table ${table.tableCode} is inactive and cannot accept dine-in orders.`,
    };
  }
  if (table.available !== true) {
    return {
      ok: false,
      code: "TABLE_UNAVAILABLE",
      error: `Table ${table.tableCode} is currently unavailable for dine-in orders.`,
    };
  }
  if (!table.activeSession || table.activeSession.status !== "OPEN") {
    return {
      ok: false,
      code: "SESSION_CLOSED",
      error: `No open dine-in session for Table ${table.tableCode}. Please ask staff to open your table session before ordering.`,
    };
  }
  return {
    ok: true,
    sessionId: table.activeSession.id,
    tableId: table.tableId,
    branchId: table.branchId,
  };
}
