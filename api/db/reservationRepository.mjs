import crypto from "node:crypto";
import { getPool } from "./client.mjs";
import {
  canTransitionReservation,
  validateReservationWindow,
} from "../lib/reservationPolicy.mjs";
import { isV1ParticipatingBranch } from "../lib/v1BranchScope.mjs";

function makeResvError(status, code, message, extra = {}) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  Object.assign(err, extra);
  return err;
}

async function findOverlappingCustomerReservationTx(
  client,
  { customerId, startIso, endIso, excludeReservationId = null }
) {
  if (!customerId) return null;
  const { rows } = await client.query(
    `SELECT r.id, r.reference_code, r.branch_id, b.name AS branch_name,
            r.table_id, r.status, r.reservation_start, r.reservation_end
     FROM table_reservations r
     JOIN branches b ON b.id = r.branch_id
     WHERE r.customer_id = $1
       AND r.status IN ('PENDING', 'CONFIRMED', 'CHECKED_IN')
       AND ($4::text IS NULL OR r.id <> $4)
       AND tstzrange(r.reservation_start, r.reservation_end, '[)')
           && tstzrange($2::timestamptz, $3::timestamptz, '[)')
     ORDER BY r.reservation_start ASC
     LIMIT 1`,
    [customerId, startIso, endIso, excludeReservationId]
  );
  return rows[0] ?? null;
}

function buildExistingReservationConflict(existing) {
  return makeResvError(
    409,
    "RESERVATION_ALREADY_EXISTS",
    `You already have an active reservation (${existing.reference_code}) at ${existing.branch_name} during this time window.`,
    {
      existingReservation: {
        id: existing.id,
        referenceCode: existing.reference_code,
        branchId: existing.branch_id,
        branchName: existing.branch_name,
        status: existing.status,
        reservationStart:
          existing.reservation_start instanceof Date
            ? existing.reservation_start.toISOString()
            : existing.reservation_start,
        reservationEnd:
          existing.reservation_end instanceof Date
            ? existing.reservation_end.toISOString()
            : existing.reservation_end,
      },
    }
  );
}

function generateReferenceCode() {
  return `RESV-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

function mapReservationRow(r) {
  const resolvedName = r.customer_name || r.guest_name || null;
  return {
    id: r.id,
    referenceCode: r.reference_code,
    customerId: r.customer_id ?? null,
    source: r.source || "customer",
    ...(resolvedName ? { customerName: resolvedName } : {}),
    ...(r.guest_name ? { guestName: r.guest_name } : {}),
    ...(r.guest_phone ? { guestPhone: r.guest_phone } : {}),
    ...(r.customer_email ? { customerEmail: r.customer_email } : {}),
    branchId: r.branch_id,
    ...(r.branch_name ? { branchName: r.branch_name } : {}),
    tableId: r.table_id ?? null,
    ...(r.table_code ? { tableCode: r.table_code } : {}),
    ...(r.table_label ? { tableLabel: r.table_label } : {}),
    ...(r.table_capacity !== undefined && r.table_capacity !== null
      ? { tableCapacity: Number(r.table_capacity) }
      : {}),
    dineInSessionId: r.dine_in_session_id ?? null,
    guestCount: Number(r.guest_count),
    reservationStart:
      r.reservation_start instanceof Date
        ? r.reservation_start.toISOString()
        : r.reservation_start,
    reservationEnd:
      r.reservation_end instanceof Date
        ? r.reservation_end.toISOString()
        : r.reservation_end,
    status: r.status,
    notes: r.notes ?? null,
    decisionReason: r.decision_reason ?? null,
    cancellationReason: r.cancellation_reason ?? null,
    decidedBy: r.decided_by ?? null,
    checkedInAt:
      r.checked_in_at instanceof Date ? r.checked_in_at.toISOString() : r.checked_in_at ?? null,
    completedAt:
      r.completed_at instanceof Date ? r.completed_at.toISOString() : r.completed_at ?? null,
    cancelledAt:
      r.cancelled_at instanceof Date ? r.cancelled_at.toISOString() : r.cancelled_at ?? null,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
    updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : r.updated_at,
  };
}

function mapAuditRow(r) {
  return {
    id: r.id,
    reservationId: r.reservation_id,
    branchId: r.branch_id,
    actorType: r.actor_type,
    actorId: r.actor_id,
    actorLabel: r.actor_label,
    action: r.action,
    previousStatus: r.previous_status,
    newStatus: r.new_status,
    reason: r.reason,
    metadata: r.metadata ?? null,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
  };
}

async function appendReservationAuditTx(
  client,
  {
    reservationId,
    branchId,
    actorType,
    actorId = null,
    actorLabel = null,
    action,
    previousStatus = null,
    newStatus,
    reason = null,
    metadata = null,
  }
) {
  const id = `rau_${crypto.randomBytes(8).toString("hex")}`;
  await client.query(
    `INSERT INTO reservation_audit_logs (
      id, reservation_id, branch_id, actor_type, actor_id, actor_label,
      action, previous_status, new_status, reason, metadata
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb)`,
    [
      id,
      reservationId,
      branchId,
      actorType,
      actorId,
      actorLabel ? String(actorLabel).slice(0, 120) : null,
      action,
      previousStatus,
      newStatus,
      reason ? String(reason).trim().slice(0, 500) : null,
      metadata ? JSON.stringify(metadata) : null,
    ]
  );
  return id;
}

const BASE_RESERVATION_SELECT = `
  SELECT r.*,
         b.name AS branch_name,
         t.table_code,
         t.label AS table_label,
         t.capacity AS table_capacity,
         c.name AS customer_name,
         c.email AS customer_email
  FROM table_reservations r
  JOIN branches b ON b.id = r.branch_id
  LEFT JOIN dining_tables t ON t.id = r.table_id AND t.branch_id = r.branch_id
  LEFT JOIN customers c ON c.id = r.customer_id
`;

export async function checkReservationAvailability({
  branchId,
  startIso,
  endIso,
  guestCount,
}) {
  if (!isV1ParticipatingBranch(branchId)) {
    throw makeResvError(409, "BRANCH_EXCLUDED_V1", "This branch is not participating in MFC V1.");
  }
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT t.id, t.table_code, t.label, t.capacity,
            t.section, t.floor_order, t.pos_x, t.pos_y,
            EXISTS (
              SELECT 1
              FROM table_reservations r
              WHERE r.table_id = t.id
                AND r.status IN ('PENDING', 'CONFIRMED', 'CHECKED_IN')
                AND tstzrange(r.reservation_start, r.reservation_end, '[)')
                    && tstzrange($3::timestamptz, $4::timestamptz, '[)')
            ) AS is_reserved
     FROM dining_tables t
     WHERE t.branch_id = $1
       AND t.active = TRUE
     ORDER BY t.floor_order ASC, t.capacity ASC, t.table_code ASC`,
    [branchId, guestCount, startIso, endIso]
  );

  const totalTableCount = rows.length;
  let maxTableCapacity = null;
  const matching = [];
  const openTables = [];
  const sectionSet = new Set();
  let reservedTableCount = 0;

  const allTables = rows.map((t) => {
    const cap = Number(t.capacity);
    const section = String(t.section || "Main Floor").trim() || "Main Floor";
    sectionSet.add(section);
    if (maxTableCapacity === null || cap > maxTableCapacity) maxTableCapacity = cap;

    let status = "available";
    if (cap < guestCount) {
      status = "too_small";
    } else {
      matching.push(t);
      if (t.is_reserved) {
        status = "reserved";
        reservedTableCount += 1;
      } else {
        openTables.push(t);
      }
    }

    return {
      id: t.id,
      tableCode: t.table_code,
      label: t.label,
      capacity: cap,
      section,
      floorOrder: Number(t.floor_order ?? 0),
      posX: t.pos_x === null || t.pos_x === undefined ? null : Number(t.pos_x),
      posY: t.pos_y === null || t.pos_y === undefined ? null : Number(t.pos_y),
      status,
    };
  });

  let statusReason = "AVAILABLE";
  if (totalTableCount === 0) {
    statusReason = "NO_TABLES_CONFIGURED";
  } else if (matching.length === 0) {
    statusReason = "EXCEEDS_MAX_CAPACITY";
  } else if (openTables.length === 0) {
    statusReason = "ALL_TABLES_RESERVED";
  }

  return {
    branchId,
    startIso,
    endIso,
    guestCount,
    available: openTables.length > 0,
    statusReason,
    totalTableCount,
    matchingCapacityCount: matching.length,
    reservedTableCount,
    availableTableCount: openTables.length,
    maxTableCapacity,
    sections: [...sectionSet],
    tables: openTables.map((t) => ({
      id: t.id,
      tableCode: t.table_code,
      label: t.label,
      capacity: Number(t.capacity),
      section: String(t.section || "Main Floor").trim() || "Main Floor",
      floorOrder: Number(t.floor_order ?? 0),
      posX: t.pos_x === null || t.pos_x === undefined ? null : Number(t.pos_x),
      posY: t.pos_y === null || t.pos_y === undefined ? null : Number(t.pos_y),
    })),
    allTables,
  };
}

export async function createCustomerReservation({
  customer,
  branchId,
  tableId = null,
  guestCount,
  startIso,
  endIso,
  notes = null,
}) {
  if (!customer?.id) {
    throw makeResvError(401, "CUSTOMER_AUTH_REQUIRED", "Authentication required.");
  }
  if (!isV1ParticipatingBranch(branchId)) {
    throw makeResvError(409, "BRANCH_EXCLUDED_V1", "This branch is not participating in MFC V1.");
  }

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Serialize concurrent bookings by the same customer even when table_id is NULL
    await client.query("SELECT id FROM customers WHERE id = $1 FOR UPDATE", [customer.id]);

    const branchRes = await client.query(
      "SELECT id, active FROM branches WHERE id = $1 LIMIT 1",
      [branchId]
    );
    if (branchRes.rows.length === 0) {
      throw makeResvError(404, "BRANCH_NOT_FOUND", "Branch not found.");
    }
    if (!branchRes.rows[0].active) {
      throw makeResvError(409, "BRANCH_INACTIVE", "This branch is not currently accepting reservations.");
    }

    const existing = await findOverlappingCustomerReservationTx(client, {
      customerId: customer.id,
      startIso,
      endIso,
    });
    if (existing) {
      throw buildExistingReservationConflict(existing);
    }

    let resolvedTableId = tableId;
    if (resolvedTableId) {
      const tableRes = await client.query(
        `SELECT id, capacity, active
         FROM dining_tables
         WHERE id = $1 AND branch_id = $2
         FOR UPDATE`,
        [resolvedTableId, branchId]
      );
      if (tableRes.rows.length === 0) {
        throw makeResvError(404, "TABLE_NOT_FOUND", "Selected table does not belong to this branch.");
      }
      if (!tableRes.rows[0].active) {
        throw makeResvError(409, "TABLE_INACTIVE", "Selected table is inactive.");
      }
      if (guestCount > Number(tableRes.rows[0].capacity)) {
        throw makeResvError(
          422,
          "CAPACITY_EXCEEDED",
          `Guest count (${guestCount}) exceeds table capacity (${tableRes.rows[0].capacity}).`
        );
      }
    }

    const id = `resv_${crypto.randomBytes(8).toString("hex")}`;
    const refCode = generateReferenceCode();

    const { rows } = await client.query(
      `INSERT INTO table_reservations (
        id, reference_code, customer_id, branch_id, table_id,
        guest_count, reservation_start, reservation_end, status, notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7::timestamptz, $8::timestamptz, 'PENDING', $9)
      RETURNING id`,
      [id, refCode, customer.id, branchId, resolvedTableId, guestCount, startIso, endIso, notes]
    );

    await appendReservationAuditTx(client, {
      reservationId: rows[0].id,
      branchId,
      actorType: "customer",
      actorId: customer.id,
      actorLabel: customer.name || customer.email,
      action: "RESERVATION_CREATED",
      previousStatus: null,
      newStatus: "PENDING",
      reason: notes,
      metadata: { guestCount, tableId: resolvedTableId, startIso, endIso },
    });

    const fullRes = await client.query(`${BASE_RESERVATION_SELECT} WHERE r.id = $1`, [
      rows[0].id,
    ]);
    await client.query("COMMIT");
    return mapReservationRow(fullRes.rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    if (err?.code === "23P01") {
      throw makeResvError(
        409,
        "TABLE_ALREADY_RESERVED",
        "That table is already reserved for the selected time window."
      );
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function createStaffReservation({
  actor,
  branchId,
  guestName,
  guestPhone = null,
  tableId = null,
  guestCount,
  startIso,
  endIso,
  initialStatus = "CONFIRMED",
  notes = null,
}) {
  if (!isV1ParticipatingBranch(branchId)) {
    throw makeResvError(409, "BRANCH_EXCLUDED_V1", "This branch is not participating in MFC V1.");
  }
  const cleanGuestName = String(guestName || "").trim().slice(0, 100);
  if (cleanGuestName.length < 2) {
    throw makeResvError(422, "GUEST_NAME_REQUIRED", "Guest name (at least 2 characters) is required.");
  }
  const cleanGuestPhone = guestPhone ? String(guestPhone).trim().slice(0, 20) : null;
  const status = initialStatus === "PENDING" ? "PENDING" : "CONFIRMED";

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const branchRes = await client.query(
      "SELECT id, active FROM branches WHERE id = $1 LIMIT 1",
      [branchId]
    );
    if (branchRes.rows.length === 0) {
      throw makeResvError(404, "BRANCH_NOT_FOUND", "Branch not found.");
    }
    if (!branchRes.rows[0].active) {
      throw makeResvError(409, "BRANCH_INACTIVE", "This branch is not currently accepting reservations.");
    }

    let resolvedTableId = tableId ? String(tableId).trim() : null;
    if (resolvedTableId) {
      const tableRes = await client.query(
        `SELECT id, capacity, active
         FROM dining_tables
         WHERE id = $1 AND branch_id = $2
         FOR UPDATE`,
        [resolvedTableId, branchId]
      );
      if (tableRes.rows.length === 0) {
        throw makeResvError(404, "TABLE_NOT_FOUND", "Selected table does not belong to this branch.");
      }
      if (!tableRes.rows[0].active) {
        throw makeResvError(409, "TABLE_INACTIVE", "Selected table is inactive.");
      }
      if (guestCount > Number(tableRes.rows[0].capacity)) {
        throw makeResvError(
          422,
          "CAPACITY_EXCEEDED",
          `Guest count (${guestCount}) exceeds table capacity (${tableRes.rows[0].capacity}).`
        );
      }
    }

    const id = `resv_${crypto.randomBytes(8).toString("hex")}`;
    const refCode = generateReferenceCode();
    const cleanNotes = notes ? String(notes).trim().slice(0, 500) : null;

    const { rows } = await client.query(
      `INSERT INTO table_reservations (
        id, reference_code, customer_id, branch_id, table_id,
        guest_count, reservation_start, reservation_end, status, notes,
        guest_name, guest_phone, source, decided_by
      ) VALUES ($1, $2, NULL, $3, $4, $5, $6::timestamptz, $7::timestamptz, $8, $9, $10, $11, 'staff', $12)
      RETURNING id`,
      [
        id,
        refCode,
        branchId,
        resolvedTableId,
        guestCount,
        startIso,
        endIso,
        status,
        cleanNotes,
        cleanGuestName,
        cleanGuestPhone,
        actor?.id ?? null,
      ]
    );

    await appendReservationAuditTx(client, {
      reservationId: rows[0].id,
      branchId,
      actorType: "staff",
      actorId: actor?.id ?? null,
      actorLabel: actor?.email || actor?.name || "staff",
      action: status === "CONFIRMED" ? "RESERVATION_CREATED_CONFIRMED" : "RESERVATION_CREATED",
      previousStatus: null,
      newStatus: status,
      reason: cleanNotes,
      metadata: { source: "staff", guestName: cleanGuestName, guestCount, tableId: resolvedTableId, startIso, endIso },
    });

    const fullRes = await client.query(`${BASE_RESERVATION_SELECT} WHERE r.id = $1`, [
      rows[0].id,
    ]);
    await client.query("COMMIT");
    return mapReservationRow(fullRes.rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    if (err?.code === "23P01") {
      throw makeResvError(
        409,
        "TABLE_ALREADY_RESERVED",
        "That table is already reserved for the selected time window."
      );
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function listCustomerReservations(customerId, limit = 50) {
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 50));
  const pool = getPool();
  const { rows } = await pool.query(
    `${BASE_RESERVATION_SELECT}
     WHERE r.customer_id = $1
     ORDER BY r.reservation_start DESC, r.created_at DESC
     LIMIT $2`,
    [customerId, safeLimit]
  );
  return rows.map(mapReservationRow);
}

export async function getCustomerReservation({ customerId, reservationId }) {
  const pool = getPool();
  const res = await pool.query(
    `${BASE_RESERVATION_SELECT}
     WHERE r.id = $1 AND r.customer_id = $2
     LIMIT 1`,
    [reservationId, customerId]
  );
  if (res.rows.length === 0) return null;
  const auditRes = await pool.query(
    `SELECT * FROM reservation_audit_logs
     WHERE reservation_id = $1
     ORDER BY created_at ASC`,
    [reservationId]
  );
  return {
    ...mapReservationRow(res.rows[0]),
    history: auditRes.rows.map(mapAuditRow),
  };
}

export async function cancelCustomerReservation({ customer, reservationId, reason = null }) {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const curRes = await client.query(
      `SELECT * FROM table_reservations
       WHERE id = $1 AND customer_id = $2
       FOR UPDATE`,
      [reservationId, customer.id]
    );
    if (curRes.rows.length === 0) {
      throw makeResvError(404, "RESERVATION_NOT_FOUND", "Reservation not found.");
    }
    const cur = curRes.rows[0];
    if (!canTransitionReservation(cur.status, "CANCELLED")) {
      throw makeResvError(
        409,
        "INVALID_TRANSITION",
        `Cannot cancel a reservation in status ${cur.status}.`
      );
    }

    const cleanReason = reason ? String(reason).trim().slice(0, 500) : "Cancelled by customer";
    await client.query(
      `UPDATE table_reservations
       SET status = 'CANCELLED',
           cancellation_reason = $2,
           cancelled_at = NOW(),
           updated_at = NOW()
       WHERE id = $1`,
      [reservationId, cleanReason]
    );

    await appendReservationAuditTx(client, {
      reservationId,
      branchId: cur.branch_id,
      actorType: "customer",
      actorId: customer.id,
      actorLabel: customer.name || customer.email,
      action: "RESERVATION_CANCELLED",
      previousStatus: cur.status,
      newStatus: "CANCELLED",
      reason: cleanReason,
    });

    const fullRes = await client.query(`${BASE_RESERVATION_SELECT} WHERE r.id = $1`, [
      reservationId,
    ]);
    await client.query("COMMIT");
    return mapReservationRow(fullRes.rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function listBranchReservations({ branchId, status = null }) {
  const pool = getPool();
  const params = [branchId];
  let where = "WHERE r.branch_id = $1";
  if (status) {
    params.push(String(status).toUpperCase());
    where += ` AND r.status = $${params.length}`;
  }
  const { rows } = await pool.query(
    `${BASE_RESERVATION_SELECT}
     ${where}
     ORDER BY r.reservation_start ASC, r.created_at DESC
     LIMIT 100`,
    params
  );
  return rows.map(mapReservationRow);
}

export async function getReservationAuditLogs(branchId, reservationId) {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT * FROM reservation_audit_logs
     WHERE branch_id = $1 AND reservation_id = $2
     ORDER BY created_at ASC`,
    [branchId, reservationId]
  );
  return rows.map(mapAuditRow);
}

export async function performBranchReservationAction({
  actor,
  branchId,
  reservationId,
  action,
  tableId = undefined,
  reservationStart = undefined,
  durationMinutes = undefined,
  reason = null,
}) {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const curRes = await client.query(
      `SELECT * FROM table_reservations
       WHERE id = $1 AND branch_id = $2
       FOR UPDATE`,
      [reservationId, branchId]
    );
    if (curRes.rows.length === 0) {
      throw makeResvError(404, "RESERVATION_NOT_FOUND", "Reservation not found in this branch.");
    }
    const cur = curRes.rows[0];
    const cleanReason = reason ? String(reason).trim().slice(0, 500) : null;

    let nextStatus = cur.status;
    let nextTableId = cur.table_id;
    let nextStart = cur.reservation_start;
    let nextEnd = cur.reservation_end;
    let nextSessionId = cur.dine_in_session_id;
    let auditAction = "";

    const lockAndValidateTable = async (targetTableId) => {
      const tRes = await client.query(
        `SELECT * FROM dining_tables
         WHERE id = $1 AND branch_id = $2
         FOR UPDATE`,
        [targetTableId, branchId]
      );
      if (tRes.rows.length === 0) {
        throw makeResvError(404, "TABLE_NOT_FOUND", "Table does not belong to this branch.");
      }
      const tbl = tRes.rows[0];
      if (!tbl.active) {
        throw makeResvError(409, "TABLE_INACTIVE", "Selected table is inactive.");
      }
      if (Number(cur.guest_count) > Number(tbl.capacity)) {
        throw makeResvError(
          422,
          "CAPACITY_EXCEEDED",
          `Guest count (${cur.guest_count}) exceeds table capacity (${tbl.capacity}).`
        );
      }
      return tbl;
    };

    if (action === "approve") {
      nextStatus = "CONFIRMED";
      auditAction = "RESERVATION_CONFIRMED";
      if (!canTransitionReservation(cur.status, nextStatus)) {
        throw makeResvError(409, "INVALID_TRANSITION", `Cannot approve reservation from ${cur.status}.`);
      }
      if (tableId !== undefined && tableId !== null && tableId !== "") {
        await lockAndValidateTable(String(tableId).trim());
        nextTableId = String(tableId).trim();
      } else if (nextTableId) {
        await lockAndValidateTable(nextTableId);
      }
    } else if (action === "reject") {
      nextStatus = "REJECTED";
      auditAction = "RESERVATION_REJECTED";
      if (!canTransitionReservation(cur.status, nextStatus)) {
        throw makeResvError(409, "INVALID_TRANSITION", `Cannot reject reservation from ${cur.status}.`);
      }
      if (!cleanReason) {
        throw makeResvError(422, "REASON_REQUIRED", "A rejection reason is required.");
      }
    } else if (action === "assign_table") {
      if (!["PENDING", "CONFIRMED"].includes(cur.status)) {
        throw makeResvError(409, "INVALID_TRANSITION", `Cannot assign a table in status ${cur.status}.`);
      }
      if (!tableId || !String(tableId).trim()) {
        throw makeResvError(422, "TABLE_REQUIRED", "tableId is required.");
      }
      const chosenTable = String(tableId).trim();
      await lockAndValidateTable(chosenTable);
      nextTableId = chosenTable;
      auditAction = "RESERVATION_TABLE_ASSIGNED";
    } else if (action === "reschedule") {
      if (!["PENDING", "CONFIRMED"].includes(cur.status)) {
        throw makeResvError(409, "INVALID_TRANSITION", `Cannot reschedule reservation from ${cur.status}.`);
      }
      const win = validateReservationWindow(reservationStart, durationMinutes ?? 90, {
        allowPastForTests: false,
      });
      if (!win.ok) {
        throw makeResvError(422, win.code, win.error);
      }
      if (cur.customer_id) {
        const existing = await findOverlappingCustomerReservationTx(client, {
          customerId: cur.customer_id,
          startIso: win.startIso,
          endIso: win.endIso,
          excludeReservationId: reservationId,
        });
        if (existing) {
          throw buildExistingReservationConflict(existing);
        }
      }
      if (nextTableId) {
        await lockAndValidateTable(nextTableId);
      }
      nextStart = win.startIso;
      nextEnd = win.endIso;
      auditAction = "RESERVATION_RESCHEDULED";
    } else if (action === "check_in") {
      nextStatus = "CHECKED_IN";
      auditAction = "RESERVATION_CHECKED_IN";
      if (!canTransitionReservation(cur.status, nextStatus)) {
        throw makeResvError(409, "INVALID_TRANSITION", `Cannot check in reservation from ${cur.status}.`);
      }
      const chosenTable =
        tableId !== undefined && tableId !== null && tableId !== ""
          ? String(tableId).trim()
          : nextTableId;
      if (!chosenTable) {
        throw makeResvError(422, "TABLE_REQUIRED", "Assign a dining table before checking in.");
      }
      const tbl = await lockAndValidateTable(chosenTable);
      if (!tbl.available) {
        throw makeResvError(409, "TABLE_UNAVAILABLE", "Dining table is currently unavailable.");
      }
      // Atomically open the real dine-in session on check-in
      const newSessionId = `dis_${crypto.randomBytes(8).toString("hex")}`;
      try {
        await client.query(
          `INSERT INTO dine_in_sessions (
            id, branch_id, table_id, customer_id, status, guest_count, opened_by, notes
          ) VALUES ($1, $2, $3, $4, 'OPEN', $5, $6, $7)`,
          [
            newSessionId,
            branchId,
            chosenTable,
            cur.customer_id,
            cur.guest_count,
            actor?.id ?? null,
            `Checked in from reservation ${cur.reference_code}`,
          ]
        );
      } catch (err) {
        if (err?.code === "23505") {
          throw makeResvError(409, "SESSION_ALREADY_OPEN", "This table already has an open dine-in session.");
        }
        throw err;
      }
      nextTableId = chosenTable;
      nextSessionId = newSessionId;
    } else if (action === "complete") {
      nextStatus = "COMPLETED";
      auditAction = "RESERVATION_COMPLETED";
      if (!canTransitionReservation(cur.status, nextStatus)) {
        throw makeResvError(409, "INVALID_TRANSITION", `Cannot complete reservation from ${cur.status}.`);
      }
    } else if (action === "no_show") {
      nextStatus = "NO_SHOW";
      auditAction = "RESERVATION_NO_SHOW";
      if (!canTransitionReservation(cur.status, nextStatus)) {
        throw makeResvError(409, "INVALID_TRANSITION", `Cannot mark no-show from ${cur.status}.`);
      }
    } else {
      throw makeResvError(400, "INVALID_ACTION", "Unsupported reservation action.");
    }

    await client.query(
      `UPDATE table_reservations
       SET status = $2,
           table_id = $3,
           reservation_start = $4::timestamptz,
           reservation_end = $5::timestamptz,
           dine_in_session_id = $6,
           decision_reason = COALESCE($7, decision_reason),
           decided_by = $8,
           checked_in_at = CASE WHEN $2 = 'CHECKED_IN' THEN NOW() ELSE checked_in_at END,
           completed_at = CASE WHEN $2 = 'COMPLETED' THEN NOW() ELSE completed_at END,
           updated_at = NOW()
       WHERE id = $1`,
      [
        reservationId,
        nextStatus,
        nextTableId,
        nextStart instanceof Date ? nextStart.toISOString() : nextStart,
        nextEnd instanceof Date ? nextEnd.toISOString() : nextEnd,
        nextSessionId,
        cleanReason,
        actor?.id ?? null,
      ]
    );

    await appendReservationAuditTx(client, {
      reservationId,
      branchId,
      actorType: "staff",
      actorId: actor?.id ?? null,
      actorLabel: actor?.email || actor?.name || "staff",
      action: auditAction,
      previousStatus: cur.status,
      newStatus: nextStatus,
      reason: cleanReason,
      metadata: {
        tableId: nextTableId,
        dineInSessionId: nextSessionId,
      },
    });

    const fullRes = await client.query(`${BASE_RESERVATION_SELECT} WHERE r.id = $1`, [
      reservationId,
    ]);
    await client.query("COMMIT");
    return mapReservationRow(fullRes.rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    if (err?.code === "23P01") {
      throw makeResvError(
        409,
        "TABLE_ALREADY_RESERVED",
        "That table is already reserved for the selected time window."
      );
    }
    throw err;
  } finally {
    client.release();
  }
}
