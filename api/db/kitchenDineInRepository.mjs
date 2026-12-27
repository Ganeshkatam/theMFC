import crypto from "node:crypto";
import { getPool } from "./client.mjs";
import {
  INITIAL_KITCHEN_STATUS,
  evaluateKitchenTransition,
} from "../lib/kitchenWorkflow.mjs";
import { enqueueOutboxEventTx } from "./outboxRepository.mjs";
import { syncKitchenTicketReadyTx } from "./multiBranchOrderRepository.mjs";

function mapTableRow(r) {
  return {
    id: r.id,
    branchId: r.branch_id,
    tableCode: r.table_code,
    label: r.label,
    capacity: Number(r.capacity),
    section: r.section || "Main Floor",
    floorOrder: Number(r.floor_order ?? 0),
    posX: r.pos_x !== null && r.pos_x !== undefined ? Number(r.pos_x) : null,
    posY: r.pos_y !== null && r.pos_y !== undefined ? Number(r.pos_y) : null,
    active: Boolean(r.active),
    available: Boolean(r.available),
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
    updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : r.updated_at,
  };
}

function mapSessionRow(r) {
  return {
    id: r.id,
    branchId: r.branch_id,
    tableId: r.table_id,
    customerId: r.customer_id ?? null,
    status: r.status,
    guestCount: Number(r.guest_count),
    openedBy: r.opened_by ?? null,
    closedBy: r.closed_by ?? null,
    notes: r.notes ?? null,
    openedAt: r.opened_at instanceof Date ? r.opened_at.toISOString() : r.opened_at,
    closedAt:
      r.closed_at instanceof Date
        ? r.closed_at.toISOString()
        : r.closed_at ?? null,
  };
}

function mapTicketRow(r, items = []) {
  return {
    id: r.id,
    orderId: r.order_id,
    branchId: r.branch_id,
    fulfillment: r.fulfillment,
    dineInSessionId: r.dine_in_session_id ?? null,
    tableCode: r.table_code ?? null,
    tableLabel: r.table_label ?? null,
    status: r.status,
    priority: Number(r.priority || 0),
    items,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
    updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : r.updated_at,
  };
}

function mapTicketEventRow(r) {
  return {
    id: r.id,
    ticketId: r.ticket_id,
    branchId: r.branch_id,
    actorId: r.actor_id ?? null,
    actorEmail: r.actor_email,
    actorRole: r.actor_role,
    fromStatus: r.from_status ?? null,
    toStatus: r.to_status,
    note: r.note ?? null,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
  };
}

// --- B5.2: Branch-Scoped Dining Tables ---
export async function listDiningTables(branchId) {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT * FROM dining_tables
     WHERE branch_id = $1
     ORDER BY floor_order ASC, table_code ASC`,
    [branchId]
  );
  return rows.map(mapTableRow);
}

/**
 * Safe, minimal, non-PII public lookup for QR dine-in checkout.
 * Never returns customerId, notes, openedBy, guestCount, openedAt, capacity, or closed sessions.
 */
export async function resolveActiveDineInTable({ branchIdentifier, tableCode }) {
  const pool = getPool();
  const branchRef = String(branchIdentifier || "").trim();
  const codeRef = String(tableCode || "").trim();
  if (!branchRef || !codeRef) return null;

  const { rows } = await pool.query(
    `SELECT t.id AS table_id, t.branch_id, t.table_code, t.label,
            t.active, t.available,
            b.short_name AS branch_name, b.slug AS branch_slug,
            s.id AS session_id, s.status AS session_status
     FROM dining_tables t
     JOIN branches b ON b.id = t.branch_id
     LEFT JOIN dine_in_sessions s
       ON s.table_id = t.id
      AND s.branch_id = t.branch_id
      AND s.status = 'OPEN'
     WHERE (b.id = $1 OR b.slug = $1)
       AND LOWER(btrim(t.table_code)) = LOWER(btrim($2))
     LIMIT 1`,
    [branchRef, codeRef]
  );
  const r = rows[0];
  if (!r) return null;

  return {
    branchId: r.branch_id,
    branchSlug: r.branch_slug,
    branchName: r.branch_name,
    tableId: r.table_id,
    tableCode: r.table_code,
    label: r.label,
    active: Boolean(r.active),
    available: Boolean(r.available),
    activeSession: r.session_id
      ? {
          id: r.session_id,
          status: r.session_status,
        }
      : null,
  };
}

/**
 * Load table + session tuple for read-only quote eligibility validation.
 * Final authoritative locking check always runs inside `createOrder()` transaction.
 */
export async function loadDineInSessionForEligibility(sessionId) {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT s.id AS session_id, s.branch_id AS session_branch_id,
            s.table_id AS session_table_id, s.status AS session_status,
            t.id AS table_id, t.branch_id AS table_branch_id,
            t.active AS table_active, t.available AS table_available
     FROM dine_in_sessions s
     JOIN dining_tables t ON t.id = s.table_id
     WHERE s.id = $1
     LIMIT 1`,
    [sessionId]
  );
  const r = rows[0];
  if (!r) return { table: null, session: null };
  return {
    table: {
      id: r.table_id,
      branchId: r.table_branch_id,
      active: Boolean(r.table_active),
      available: Boolean(r.table_available),
    },
    session: {
      id: r.session_id,
      branchId: r.session_branch_id,
      tableId: r.session_table_id,
      status: r.session_status,
    },
  };
}

export async function createDiningTable({
  branchId,
  tableCode,
  label,
  capacity,
  section = "Main Floor",
  floorOrder = 0,
  posX = null,
  posY = null,
  available = true,
  active = true,
}) {
  const pool = getPool();
  const branchCheck = await pool.query("SELECT id FROM branches WHERE id = $1 LIMIT 1", [
    branchId,
  ]);
  if (branchCheck.rows.length === 0) {
    return { notFound: "branch" };
  }

  const id = `tbl_${crypto.randomBytes(6).toString("hex")}`;
  try {
    const { rows } = await pool.query(
      `INSERT INTO dining_tables (
        id, branch_id, table_code, label, capacity,
        section, floor_order, pos_x, pos_y, available, active
      )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        id,
        branchId,
        tableCode,
        label,
        capacity,
        String(section || "Main Floor").trim().slice(0, 60) || "Main Floor",
        Number.isInteger(floorOrder) ? floorOrder : 0,
        posX !== null && posX !== undefined ? Number(posX) : null,
        posY !== null && posY !== undefined ? Number(posY) : null,
        Boolean(available),
        Boolean(active),
      ]
    );
    return { table: mapTableRow(rows[0]) };
  } catch (err) {
    if (err?.code === "23505") {
      return { conflict: true };
    }
    throw err;
  }
}

export async function updateDiningTable({
  branchId,
  tableId,
  tableCode,
  label,
  capacity,
  section,
  floorOrder,
  posX,
  posY,
  available,
  active,
}) {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const curRes = await client.query(
      "SELECT * FROM dining_tables WHERE id = $1 AND branch_id = $2 FOR UPDATE",
      [tableId, branchId]
    );
    if (curRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { notFound: true };
    }
    const cur = curRes.rows[0];

    const nextActive = active !== undefined ? Boolean(active) : Boolean(cur.active);
    const nextAvailable =
      available !== undefined ? Boolean(available) : Boolean(cur.available);

    // Block deactivating or taking a table out of service while a live session is open
    if (!nextActive || !nextAvailable) {
      const openSes = await client.query(
        `SELECT id FROM dine_in_sessions
         WHERE table_id = $1 AND branch_id = $2 AND status = 'OPEN'
         LIMIT 1`,
        [tableId, branchId]
      );
      if (openSes.rows.length > 0) {
        await client.query("ROLLBACK");
        return {
          conflict: "TABLE_SESSION_OPEN",
          error: "Close the active dine-in session before marking this table unavailable or inactive.",
        };
      }
    }

    const { rows } = await client.query(
      `UPDATE dining_tables
       SET table_code = $3,
           label = $4,
           capacity = $5,
           section = $6,
           floor_order = $7,
           pos_x = $8,
           pos_y = $9,
           available = $10,
           active = $11,
           updated_at = NOW()
       WHERE id = $1 AND branch_id = $2
       RETURNING *`,
      [
        tableId,
        branchId,
        tableCode !== undefined ? tableCode : cur.table_code,
        label !== undefined ? label : cur.label,
        capacity !== undefined ? capacity : cur.capacity,
        section !== undefined
          ? String(section || "Main Floor").trim().slice(0, 60) || "Main Floor"
          : cur.section || "Main Floor",
        floorOrder !== undefined ? floorOrder : cur.floor_order ?? 0,
        posX !== undefined ? posX : cur.pos_x ?? null,
        posY !== undefined ? posY : cur.pos_y ?? null,
        nextAvailable,
        nextActive,
      ]
    );
    await client.query("COMMIT");
    return { table: mapTableRow(rows[0]) };
  } catch (err) {
    await client.query("ROLLBACK");
    if (err?.code === "23505") {
      return {
        conflict: "DUPLICATE_TABLE_CODE",
        error: "A table with this tableCode already exists in this branch.",
      };
    }
    throw err;
  } finally {
    client.release();
  }
}

// --- B5.3: Dine-In Sessions (at most 1 OPEN session per table) ---
export async function openDineInSession({
  branchId,
  tableId,
  customerId = null,
  guestCount = 1,
  actor = null,
  notes = null,
}) {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const tableRes = await client.query(
      "SELECT * FROM dining_tables WHERE id = $1 AND branch_id = $2 FOR UPDATE",
      [tableId, branchId]
    );
    if (tableRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, code: "TABLE_NOT_FOUND", error: "Dining table not found in this branch." };
    }
    const table = tableRes.rows[0];
    if (!table.active || !table.available) {
      await client.query("ROLLBACK");
      return { ok: false, status: 409, code: "TABLE_UNAVAILABLE", error: "Dining table is currently unavailable." };
    }
    if (guestCount > Number(table.capacity)) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 400,
        code: "CAPACITY_EXCEEDED",
        error: `Guest count (${guestCount}) exceeds table capacity (${table.capacity}).`,
      };
    }

    const id = `dis_${crypto.randomBytes(8).toString("hex")}`;
    const { rows } = await client.query(
      `INSERT INTO dine_in_sessions (
        id, branch_id, table_id, customer_id, status, guest_count, opened_by, notes
      ) VALUES ($1, $2, $3, $4, 'OPEN', $5, $6, $7)
      RETURNING *`,
      [
        id,
        branchId,
        tableId,
        customerId,
        guestCount,
        actor?.id ?? null,
        notes ? String(notes).trim().slice(0, 500) : null,
      ]
    );

    await client.query("COMMIT");
    return { ok: true, session: mapSessionRow(rows[0]) };
  } catch (err) {
    await client.query("ROLLBACK");
    if (err?.code === "23505") {
      return {
        ok: false,
        status: 409,
        code: "TABLE_SESSION_ALREADY_OPEN",
        error: "An active dine-in session is already open for this table.",
      };
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function listDineInSessions(branchId, { status = null } = {}) {
  const pool = getPool();
  const { rows } = status
    ? await pool.query(
        `SELECT * FROM dine_in_sessions
         WHERE branch_id = $1 AND status = $2
         ORDER BY opened_at DESC LIMIT 100`,
        [branchId, status]
      )
    : await pool.query(
        `SELECT * FROM dine_in_sessions
         WHERE branch_id = $1
         ORDER BY opened_at DESC LIMIT 100`,
        [branchId]
      );
  return rows.map(mapSessionRow);
}

export async function getDineInSession(branchId, sessionId) {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT * FROM dine_in_sessions WHERE id = $1 AND branch_id = $2 LIMIT 1`,
    [sessionId, branchId]
  );
  if (rows.length === 0) return null;

  const ordersRes = await pool.query(
    `SELECT id, status, known_subtotal, has_unlisted_rates, created_at
     FROM orders
     WHERE dine_in_session_id = $1
     ORDER BY created_at ASC`,
    [sessionId]
  );
  return {
    ...mapSessionRow(rows[0]),
    orders: ordersRes.rows.map((o) => ({
      id: o.id,
      status: o.status,
      knownSubtotal: Number(o.known_subtotal),
      hasUnlistedRates: Boolean(o.has_unlisted_rates),
      createdAt: o.created_at instanceof Date ? o.created_at.toISOString() : o.created_at,
    })),
  };
}

export async function closeDineInSession({
  branchId,
  sessionId,
  actor = null,
  notes = null,
}) {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const curRes = await client.query(
      `SELECT * FROM dine_in_sessions WHERE id = $1 AND branch_id = $2 FOR UPDATE`,
      [sessionId, branchId]
    );
    if (curRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, code: "SESSION_NOT_FOUND", error: "Dine-in session not found." };
    }
    const cur = curRes.rows[0];
    if (cur.status !== "OPEN") {
      await client.query("ROLLBACK");
      return { ok: false, status: 409, code: "SESSION_ALREADY_CLOSED", error: "Dine-in session is already closed." };
    }
    const nextNotes =
      notes && String(notes).trim()
        ? [cur.notes, String(notes).trim()].filter(Boolean).join(" | ").slice(0, 500)
        : cur.notes;

    const { rows } = await client.query(
      `UPDATE dine_in_sessions
       SET status = 'CLOSED',
           closed_by = $3,
           closed_at = NOW(),
           notes = $4
       WHERE id = $1 AND branch_id = $2 AND status = 'OPEN'
       RETURNING *`,
      [sessionId, branchId, actor?.id ?? null, nextNotes]
    );
    if (rows.length === 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 409, code: "SESSION_ALREADY_CLOSED", error: "Dine-in session is already closed." };
    }
    await client.query("COMMIT");
    return { ok: true, session: mapSessionRow(rows[0]) };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

// --- B5.4: Atomic Kitchen Ticket Creation (called inside order-acceptance transaction) ---
export async function createKitchenTicketForAcceptedOrderTx(
  client,
  { orderId, branchId, branchGroupId = null, fulfillment, dineInSessionId = null, actor = null, instructions = null }
) {
  let resolvedGroupId = branchGroupId;
  if (!resolvedGroupId) {
    const grpRes = await client.query(
      "SELECT id FROM order_branch_groups WHERE order_id = $1 AND branch_id = $2 LIMIT 1",
      [orderId, branchId]
    );
    resolvedGroupId = grpRes.rows[0]?.id ?? null;
  }
  const ticketId = `kkt_${crypto.randomBytes(8).toString("hex")}`;
  const insertRes = await client.query(
    `INSERT INTO kitchen_tickets (
      id, order_id, branch_id, branch_group_id, fulfillment, dine_in_session_id, status
    ) VALUES ($1, $2, $3, $4, $5, $6, $7)
    ON CONFLICT (order_id, branch_id) DO NOTHING
    RETURNING id`,
    [
      ticketId,
      orderId,
      branchId,
      resolvedGroupId,
      fulfillment,
      dineInSessionId,
      INITIAL_KITCHEN_STATUS,
    ]
  );

  // Already existed (idempotent duplicate protection)
  if (insertRes.rowCount === 0) {
    const existingRes = await client.query(
      "SELECT id FROM kitchen_tickets WHERE order_id = $1 AND branch_id = $2 LIMIT 1",
      [orderId, branchId]
    );
    return { ticketId: existingRes.rows[0]?.id ?? null, created: false };
  }

  const itemsRes = await client.query(
    `SELECT id, product_id, name, quantity, unit
     FROM order_items
     WHERE order_id = $1
     ORDER BY id ASC`,
    [orderId]
  );

  for (const item of itemsRes.rows) {
    await client.query(
      `INSERT INTO kitchen_ticket_items (
        ticket_id, order_item_id, product_id, name, quantity, unit, note
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        ticketId,
        item.id,
        item.product_id,
        item.name,
        item.quantity,
        item.unit,
        instructions ? String(instructions).slice(0, 300) : null,
      ]
    );
  }

  const evId = `kte_${crypto.randomBytes(8).toString("hex")}`;
  await client.query(
    `INSERT INTO kitchen_ticket_events (
      id, ticket_id, branch_id, actor_id, actor_email, actor_role, from_status, to_status, note
    ) VALUES ($1, $2, $3, $4, $5, $6, NULL, $7, $8)`,
    [
      evId,
      ticketId,
      branchId,
      actor?.id ?? null,
      String(actor?.email || "system"),
      String(actor?.role || "unknown"),
      INITIAL_KITCHEN_STATUS,
      `Ticket queued from accepted order ${orderId}`,
    ]
  );

  return { ticketId, created: true };
}

// --- B5.5 & B5.7: Kitchen Queue & Atomic Ticket Transitions ---
async function hydrateTickets(pool, ticketRows) {
  if (ticketRows.length === 0) return [];
  const ids = ticketRows.map((t) => t.id);
  const itemsRes = await pool.query(
    `SELECT * FROM kitchen_ticket_items WHERE ticket_id = ANY($1) ORDER BY id ASC`,
    [ids]
  );
  return ticketRows.map((r) =>
    mapTicketRow(
      r,
      itemsRes.rows
        .filter((i) => i.ticket_id === r.id)
        .map((i) => ({
          id: Number(i.id),
          productId: i.product_id,
          name: i.name,
          quantity: Number(i.quantity),
          unit: i.unit,
          note: i.note ?? null,
        }))
    )
  );
}

export async function listKitchenTickets(branchId, { status = null } = {}) {
  const pool = getPool();
  const { rows } = status
    ? await pool.query(
        `SELECT kt.*, dt.table_code, dt.label AS table_label
         FROM kitchen_tickets kt
         LEFT JOIN dine_in_sessions ds ON ds.id = kt.dine_in_session_id
         LEFT JOIN dining_tables dt ON dt.id = ds.table_id
         WHERE kt.branch_id = $1 AND kt.status = $2
         ORDER BY kt.priority DESC, kt.created_at ASC
         LIMIT 200`,
        [branchId, status]
      )
    : await pool.query(
        `SELECT kt.*, dt.table_code, dt.label AS table_label
         FROM kitchen_tickets kt
         LEFT JOIN dine_in_sessions ds ON ds.id = kt.dine_in_session_id
         LEFT JOIN dining_tables dt ON dt.id = ds.table_id
         WHERE kt.branch_id = $1
         ORDER BY kt.priority DESC, kt.created_at ASC
         LIMIT 200`,
        [branchId]
      );
  return hydrateTickets(pool, rows);
}

export async function getKitchenTicket(branchId, ticketId) {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT kt.*, dt.table_code, dt.label AS table_label
     FROM kitchen_tickets kt
     LEFT JOIN dine_in_sessions ds ON ds.id = kt.dine_in_session_id
     LEFT JOIN dining_tables dt ON dt.id = ds.table_id
     WHERE kt.id = $1 AND kt.branch_id = $2
     LIMIT 1`,
    [ticketId, branchId]
  );
  if (rows.length === 0) return null;
  const [ticket] = await hydrateTickets(pool, rows);
  return ticket;
}

export async function listKitchenTicketEvents(branchId, ticketId, limit = 100) {
  const safeLimit = Math.max(1, Math.min(200, Number(limit) || 100));
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT * FROM kitchen_ticket_events
     WHERE branch_id = $1 AND ticket_id = $2
     ORDER BY created_at ASC
     LIMIT $3`,
    [branchId, ticketId, safeLimit]
  );
  return rows.map(mapTicketEventRow);
}

export async function transitionKitchenTicket({
  branchId,
  ticketId,
  nextStatus,
  expectedCurrentStatus = undefined,
  actor,
  note = null,
}) {
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Canonical parent-order-first lock order: orders -> kitchen_tickets
    const ktLookup = await client.query(
      "SELECT id, order_id, branch_id FROM kitchen_tickets WHERE id = $1 LIMIT 1",
      [ticketId]
    );
    if (ktLookup.rows.length === 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, code: "TICKET_NOT_FOUND", error: "Kitchen ticket not found." };
    }
    if (ktLookup.rows[0].branch_id !== branchId) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 404,
        code: "TICKET_NOT_FOUND_IN_BRANCH",
        error: "Kitchen ticket not found in this branch.",
      };
    }
    const ordLock = await client.query(
      "SELECT status FROM orders WHERE id = $1 FOR SHARE",
      [ktLookup.rows[0].order_id]
    );
    if (ordLock.rows[0]?.status === "REJECTED") {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "ORDER_CANCELLED",
        error: "Parent order has been rejected and cancelled.",
      };
    }

    const curRes = await client.query(
      `SELECT id, branch_id, order_id, status
       FROM kitchen_tickets
       WHERE id = $1
       FOR UPDATE`,
      [ticketId]
    );
    if (curRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 404, code: "TICKET_NOT_FOUND", error: "Kitchen ticket not found." };
    }
    const row = curRes.rows[0];
    if (row.branch_id !== branchId) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 404,
        code: "TICKET_NOT_FOUND_IN_BRANCH",
        error: "Kitchen ticket not found in this branch.",
      };
    }

    if (row.status === "CANCELLED") {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "TICKET_CANCELLED",
        error: "Kitchen ticket has been cancelled and cannot be modified.",
      };
    }

    const check = evaluateKitchenTransition({
      currentStatus: row.status,
      nextStatus,
      expectedCurrentStatus,
    });
    if (!check.allowed) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: check.status,
        code: check.code,
        error: check.error,
        ...(check.from ? { from: check.from } : {}),
        ...(check.to ? { to: check.to } : {}),
      };
    }

    const updateRes = await client.query(
      `UPDATE kitchen_tickets
       SET status = $3, updated_at = NOW()
       WHERE id = $1 AND status = $2
       RETURNING id`,
      [ticketId, check.from, check.to]
    );
    if (updateRes.rowCount !== 1) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        status: 409,
        code: "KITCHEN_STATE_CONFLICT",
        error: "Kitchen ticket was modified concurrently.",
      };
    }

    const evId = `kte_${crypto.randomBytes(8).toString("hex")}`;
    await client.query(
      `INSERT INTO kitchen_ticket_events (
        id, ticket_id, branch_id, actor_id, actor_email, actor_role, from_status, to_status, note
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        evId,
        ticketId,
        branchId,
        actor?.id ?? null,
        String(actor?.email || "system"),
        String(actor?.role || "unknown"),
        check.from,
        check.to,
        note ? String(note).trim().slice(0, 500) : null,
      ]
    );

    // B7.3: Publish KITCHEN_READY atomically when ticket reaches READY
    if (check.to === "READY") {
      await syncKitchenTicketReadyTx(client, { ticketId, branchId });
      const ordRes = await client.query(
        `SELECT branch_name, customer_id, fulfillment FROM orders WHERE id = $1 LIMIT 1`,
        [row.order_id]
      );
      const ord = ordRes.rows[0] ?? {};
      await enqueueOutboxEventTx(client, {
        eventType: "KITCHEN_READY",
        aggregateType: "kitchen_ticket",
        aggregateId: ticketId,
        branchId,
        customerId: ord.customer_id ?? null,
        idempotencyKey: `kitchen:${ticketId}:ready`,
        payload: {
          orderId: row.order_id,
          ticketId,
          branchName: ord.branch_name || branchId,
          fulfillment: ord.fulfillment || null,
        },
      });
    }

    await client.query("COMMIT");

    const updatedTicket = await getKitchenTicket(branchId, ticketId);
    return {
      ok: true,
      ticket: updatedTicket,
      transition: {
        from: check.from,
        to: check.to,
        eventId: evId,
      },
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
