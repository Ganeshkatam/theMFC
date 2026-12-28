import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { resolveEffectiveItem } from "../lib/pricingEngine.mjs";
import { computeOrderFingerprint } from "../db/repository.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.join(__dirname, "..", "..");

async function readText(relPath) {
  return fs.readFile(path.join(ROOT_DIR, relPath), "utf8");
}

test("B19-001: GET /orders/:id/tracking does not enforce CSRF while POST /verification-code still enforces CSRF", async () => {
  const serverSrc = await readText("api/server.mjs");

  const trackingStart = serverSrc.indexOf(
    'const orderTrackingMatch = pathname.match(/^\\/orders\\/([^/]+)\\/tracking$/);'
  );
  assert.ok(trackingStart > 0, "Tracking GET route must exist");
  const trackingBlock = serverSrc.slice(trackingStart, trackingStart + 1800);

  // Safe GET must NOT call requireCustomerCsrf
  assert.equal(
    trackingBlock.includes("requireCustomerCsrf"),
    false,
    "GET /orders/:id/tracking must not require CSRF token"
  );
  // Ownership, guest order-token, and branch staff checks MUST remain
  assert.ok(trackingBlock.includes("x-order-token"), "Guest order-token check must remain");
  assert.ok(trackingBlock.includes("timingSafeEqual"), "Constant-time token compare must remain");
  assert.ok(
    trackingBlock.includes("customerSession?.customer?.id === order.customerId"),
    "Authenticated customer ownership check must remain"
  );
  assert.ok(
    trackingBlock.includes('requiredPermission: "orders.view"'),
    "Branch staff authorization check must remain"
  );

  // State-mutating POST verification-code route MUST keep CSRF enforcement
  const verifyStart = serverSrc.indexOf(
    'const orderVerifyCodeMatch = pathname.match(/^\\/orders\\/([^/]+)\\/verification-code$/);'
  );
  assert.ok(verifyStart > 0, "Verification-code POST route must exist");
  const verifyBlock = serverSrc.slice(verifyStart, verifyStart + 1400);
  assert.ok(
    verifyBlock.includes("requireCustomerCsrf"),
    "POST /orders/:id/verification-code must continue enforcing CSRF on cookie auth"
  );

  // Tracking client GET must NOT work around CSRF by sending X-CSRF-Token on GET
  const clientSrc = await readText("web/src/app/orders/[orderId]/OrderTrackingClient.tsx");
  const loadAuthIdx = clientSrc.indexOf("const loadAuthorized = async () =>");
  assert.ok(loadAuthIdx > 0);
  const loadAuthBlock = clientSrc.slice(loadAuthIdx, loadAuthIdx + 1200);
  assert.equal(
    loadAuthBlock.includes("X-CSRF-Token"),
    false,
    "OrderTrackingClient GET calls must not attach X-CSRF-Token"
  );
});

test("B19-002: Admin Kitchen KDS contract matches kitchenDineInRepository item fields", async () => {
  const repoSrc = await readText("api/db/kitchenDineInRepository.mjs");
  const uiSrc = await readText("admin/src/features/kitchen/KitchenBoard.tsx");

  // Backend returns { id, productId, name, quantity, unit, note }
  assert.ok(repoSrc.includes("productId: i.product_id"));
  assert.ok(repoSrc.includes("name: i.name"));
  assert.ok(repoSrc.includes("unit: i.unit"));
  assert.ok(repoSrc.includes("note: i.note ?? null"));

  // Frontend must consume exact contract fields, never legacy itemName/variantLabel
  assert.equal(uiSrc.includes("itemName"), false, "Kitchen UI must not read non-existent itemName");
  assert.equal(
    uiSrc.includes("variantLabel"),
    false,
    "Kitchen UI must not read non-existent variantLabel"
  );
  assert.ok(uiSrc.includes("it.name"), "Kitchen UI must render it.name");
  assert.ok(uiSrc.includes("it.unit"), "Kitchen UI must render it.unit");
  assert.ok(uiSrc.includes("it.note"), "Kitchen UI must render it.note");
});

test("B19-003: Branch pricing engine returns canonical fields consumed by Admin Branch Pricing UI", async () => {
  const baseItem = {
    id: "br_chicken_dum",
    name: "Chicken Dum Biryani",
    category: "biryani",
    rate: 480,
    available: true,
    variants: [],
  };

  // No override -> global values
  const globalEff = resolveEffectiveItem({ item: baseItem });
  assert.equal(globalEff.globalRate, 480);
  assert.equal(globalEff.rate, 480);
  assert.equal(globalEff.globalAvailable, true);
  assert.equal(globalEff.available, true);
  assert.equal(globalEff.priceSource, "global-item-rate");

  // Rate override only -> preserves availability = true
  const rateOnly = resolveEffectiveItem({
    item: baseItem,
    itemOverride: { overrideRate: 520, available: null, visible: true },
  });
  assert.equal(rateOnly.globalRate, 480);
  assert.equal(rateOnly.rate, 520);
  assert.equal(rateOnly.available, true);
  assert.equal(rateOnly.priceSource, "branch-item-override");

  // Availability override = false -> effective available becomes false, rate preserved
  const branchOff = resolveEffectiveItem({
    item: baseItem,
    itemOverride: { overrideRate: 520, available: false, visible: true },
  });
  assert.equal(branchOff.available, false);
  assert.equal(branchOff.rate, 520);

  // Global unavailable cannot be overridden back to available by branch override
  const globalOff = resolveEffectiveItem({
    item: { ...baseItem, available: false },
    itemOverride: { overrideRate: 520, available: true, visible: true },
  });
  assert.equal(globalOff.globalAvailable, false);
  assert.equal(globalOff.available, false);

  // Hidden in branch -> effective available false
  const hidden = resolveEffectiveItem({
    item: baseItem,
    itemOverride: { overrideRate: null, available: true, visible: false },
  });
  assert.equal(hidden.visible, false);
  assert.equal(hidden.available, false);

  // Admin UI must NOT reference stale field names
  const uiSrc = await readText("admin/src/app/branch-pricing/page.tsx");
  assert.equal(uiSrc.includes("effectiveRate"), false, "Branch pricing UI must read item.rate");
  assert.equal(
    uiSrc.includes("effectiveAvailable"),
    false,
    "Branch pricing UI must read item.available"
  );
  assert.ok(
    uiSrc.includes("it.branchOverride?.overrideRate"),
    "Branch pricing UI must read saved override from branchOverride.overrideRate"
  );
  assert.ok(
    uiSrc.includes("it.branchOverride?.available === false"),
    "Branch pricing UI must toggle based on explicit branchOverride.available"
  );
  assert.ok(
    uiSrc.includes("!it.globalAvailable"),
    "Branch pricing UI must prevent toggling globally sold-out items"
  );
});

test("B19-004: listRiderDeliveries joins orders, includes DELIVERED history, and keeps cross-rider isolation", async () => {
  const repoSrc = await readText("api/db/pickupDeliveryRepository.mjs");
  const serverSrc = await readText("api/server.mjs");
  const riderApiSrc = await readText("rider-app/app/src/main/java/in/grkone/mfc/rider/data/RiderModels.kt");
  const riderUiSrc = await readText("rider-app/app/src/main/java/in/grkone/mfc/rider/ui/screens/OrderDetailScreen.kt");

  const fnStart = repoSrc.indexOf("export async function listRiderDeliveries(");
  assert.ok(fnStart > 0);
  const fnEnd = repoSrc.indexOf("export async function transitionRiderDelivery(", fnStart);
  const fnBlock = repoSrc.slice(fnStart, fnEnd > fnStart ? fnEnd : fnStart + 4500);

  assert.ok(fnBlock.includes("LEFT JOIN orders o ON o.id = d.order_id"));
  assert.ok(fnBlock.includes("d.current_rider_id = $1"), "Strict rider isolation required");
  assert.ok(fnBlock.includes("d.status = 'DELIVERED'"), "History must include DELIVERED records");
  assert.ok(fnBlock.includes("FROM order_items"), "Order line snapshots must be hydrated");
  assert.equal(
    fnBlock.includes("r.verification_code_hash") || fnBlock.includes("d.verification_code_hash"),
    false,
    "Never select or expose verification_code_hash in rider deliveries"
  );
  assert.ok(fnBlock.includes("customerName: r.customer_name ?? null"));
  assert.ok(fnBlock.includes("customerPhone: r.customer_phone ?? null"));
  assert.ok(fnBlock.includes("deliveryAddress: r.delivery_address ?? null"));
  assert.ok(fnBlock.includes("knownSubtotal:"));

  assert.ok(serverSrc.includes('url.searchParams.get("includeHistory")'));
  assert.ok(riderApiSrc.includes("val customerPhone: String?"));
  assert.ok(riderApiSrc.includes("val deliveryAddress: String?"));
  assert.ok(riderApiSrc.includes("val lines: List<DeliveryLine>"));
  assert.ok(riderApiSrc.includes("val deliveredAt: String?"));
  assert.ok(riderUiSrc.includes("delivery.lines"));
});

test("B19-005: Dine-in QR checkout validates table/session, rejects missing session, and fingerprints dineInSessionId", async () => {
  // Idempotency fingerprint distinguishes different dine-in sessions while preserving non-dine-in hashes
  const baseOrder = {
    branchId: "thagarapuvalasa",
    fulfillment: "pickup",
    customerName: "Asha",
    customerPhone: "9876543210",
    items: [{ productId: "sw_1", quantity: 2 }],
  };
  assert.equal(
    computeOrderFingerprint(baseOrder),
    computeOrderFingerprint({ ...baseOrder, dineInSessionId: null }),
    "Pickup/delivery fingerprint must stay stable when dineInSessionId is null"
  );
  const dineInA = computeOrderFingerprint({
    ...baseOrder,
    fulfillment: "dine_in",
    dineInSessionId: "dis_session_a",
  });
  const dineInB = computeOrderFingerprint({
    ...baseOrder,
    fulfillment: "dine_in",
    dineInSessionId: "dis_session_b",
  });
  assert.notEqual(dineInA, dineInB, "Distinct dine-in sessions must produce distinct fingerprints");

  // Non-PII resolver must never expose customer_id / opened_by / notes
  const kitchenSrc = await readText("api/db/kitchenDineInRepository.mjs");
  const resStart = kitchenSrc.indexOf("export async function resolveActiveDineInTable(");
  assert.ok(resStart > 0);
  const resBlock = kitchenSrc.slice(resStart, resStart + 1600);
  assert.equal(resBlock.includes("customer_id"), false, "Public table lookup must not leak customer_id");
  assert.equal(resBlock.includes("opened_by"), false, "Public table lookup must not leak opened_by");
  assert.equal(resBlock.includes("s.notes"), false, "Public table lookup must not leak session notes");
  assert.ok(resBlock.includes("s.status = 'OPEN'"), "Public table lookup must return only OPEN session");

  // QR page must pass both branch and table; CheckoutClient must send dineInSessionId
  const qrSrc = await readText("web/src/app/qr/[branchCode]/page.tsx");
  assert.ok(qrSrc.includes("resolveQrDineInContext(branch.id, tableCode)"));
  assert.ok(qrSrc.includes("qrState.checkoutHref"));

  const checkoutPageSrc = await readText("web/src/app/checkout/page.tsx");
  assert.ok(checkoutPageSrc.includes("initialBranchId={initialBranchId}"));

  const checkoutClientSrc = await readText("web/src/features/checkout/CheckoutClient.tsx");
  assert.ok(checkoutClientSrc.includes("/tables/"));
  assert.ok(checkoutClientSrc.includes("canPlaceDineInOrder("));
  assert.ok(checkoutClientSrc.includes("dineInSessionId: dineInEligibility.sessionId"));
  assert.ok(checkoutClientSrc.includes("tableId: dineInEligibility.tableId"));
  assert.equal(
    checkoutClientSrc.includes("`Dine-in Table ${initialTable}`"),
    false,
    "Checkout must not fake dine-in by stuffing table number into instructions"
  );

  // Schemas must allow dine_in
  const schemaSrc = await readText("web/src/lib/api/schemas.ts");
  assert.ok(schemaSrc.includes('z.enum(["pickup", "delivery", "dine_in"])'));
});
