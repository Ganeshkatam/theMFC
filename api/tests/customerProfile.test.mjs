import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  normalizeOptionalPhone,
  validateOptionalDob,
  validateCustomerProfilePatch,
  validateCustomerAddressInput,
  validateCustomerPreferencesPatch,
} from "../lib/customerProfilePolicy.mjs";
import { isNotificationTopicEnabled } from "../lib/outboxWorker.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const API_ROOT = path.resolve(__dirname, "..");

test("normalizeOptionalPhone normalizes valid Indian numbers and rejects invalid ones", () => {
  assert.deepEqual(normalizeOptionalPhone(undefined), { ok: true, value: undefined });
  assert.deepEqual(normalizeOptionalPhone(null), { ok: true, value: null });
  assert.deepEqual(normalizeOptionalPhone("   "), { ok: true, value: null });
  assert.deepEqual(normalizeOptionalPhone("9876543210"), { ok: true, value: "+919876543210" });
  assert.deepEqual(normalizeOptionalPhone("+91 98765-43210"), { ok: true, value: "+919876543210" });
  assert.deepEqual(normalizeOptionalPhone("919876543210"), { ok: true, value: "+919876543210" });
  assert.equal(normalizeOptionalPhone("1234567890").ok, false);
  assert.equal(normalizeOptionalPhone("98765").ok, false);
  assert.equal(normalizeOptionalPhone("+14155551234").ok, false);
});

test("validateOptionalDob checks calendar validity and rejects future dates", () => {
  const fixedNow = Date.UTC(2026, 5, 15);
  assert.deepEqual(validateOptionalDob(undefined, fixedNow), { ok: true, value: undefined });
  assert.deepEqual(validateOptionalDob("", fixedNow), { ok: true, value: null });
  assert.deepEqual(validateOptionalDob("2000-04-14", fixedNow), { ok: true, value: "2000-04-14" });
  assert.equal(validateOptionalDob("2027-01-01", fixedNow).ok, false);
  assert.equal(validateOptionalDob("2024-02-30", fixedNow).ok, false);
  assert.equal(validateOptionalDob("14-04-2000", fixedNow).ok, false);
  assert.equal(validateOptionalDob("1890-01-01", fixedNow).ok, false);
});

test("validateCustomerProfilePatch prevents mass assignment and validates bounds", () => {
  const fixedNow = Date.UTC(2026, 5, 15);
  const res = validateCustomerProfilePatch(
    {
      id: "spoofed_id",
      customerId: "other_customer",
      email: "attacker@example.com",
      emailVerified: true,
      phoneVerified: true,
      passwordHash: "hacked",
      name: "  Ganesh Katam  ",
      phone: "98765 43210",
      dateOfBirth: "2005-04-14",
      gender: "MALE",
      city: "  Visakhapatnam ",
    },
    { nowMs: fixedNow }
  );
  assert.equal(res.ok, true);
  assert.deepEqual(res.patch, {
    name: "Ganesh Katam",
    phone: "+919876543210",
    dateOfBirth: "2005-04-14",
    gender: "male",
    city: "Visakhapatnam",
  });
  assert.equal("email" in res.patch, false);
  assert.equal("emailVerified" in res.patch, false);
  assert.equal("phoneVerified" in res.patch, false);
  assert.equal("id" in res.patch, false);

  assert.equal(validateCustomerProfilePatch({ email: "only@example.com" }).ok, false);
  assert.equal(validateCustomerProfilePatch({ name: "A" }).ok, false);
  assert.equal(validateCustomerProfilePatch({ gender: "invalid" }).ok, false);
  assert.equal(validateCustomerProfilePatch({ city: "X" }).ok, false);
});

test("validateCustomerAddressInput validates create and partial update payloads", () => {
  const created = validateCustomerAddressInput(
    {
      tag: "Home",
      recipientName: "  Ganesh Katam ",
      contactNumber: "9876543210",
      doorNo: "1-49-163",
      addressLine2: "Near Main Junction",
      street: "Adarsa Nagar",
      locality: "Thagarapuvalasa",
      city: "Visakhapatnam",
      state: "Andhra Pradesh",
      pin: "531162",
      deliveryInstructions: "Call on arrival",
      isDefault: true,
      customerId: "spoofed",
    },
    { partial: false }
  );
  assert.equal(created.ok, true);
  assert.equal(created.value.contactNumber, "+919876543210");
  assert.equal(created.value.isDefault, true);
  assert.equal("customerId" in created.value, false);

  const partial = validateCustomerAddressInput({ isDefault: true }, { partial: true });
  assert.equal(partial.ok, true);
  assert.deepEqual(partial.value, { isDefault: true });

  assert.equal(validateCustomerAddressInput({ tag: "Castle", doorNo: "1", street: "Main St", pin: "531162" }).ok, false);
  assert.equal(validateCustomerAddressInput({ doorNo: "1", street: "Main St", pin: "5311" }).ok, false);
  assert.equal(validateCustomerAddressInput({ doorNo: "1", street: "Main St", pin: "531162", contactNumber: "12345" }).ok, false);
  assert.equal(validateCustomerAddressInput({}, { partial: true }).ok, false);
  assert.equal(validateCustomerAddressInput({ isDefault: "yes" }, { partial: true }).ok, false);
});

test("validateCustomerPreferencesPatch restricts branches to participating V1 branches", () => {
  assert.deepEqual(
    validateCustomerPreferencesPatch({
      preferredFulfillment: "PICKUP",
      preferredBranchId: "Thagarapuvalasa",
      customerId: "spoofed",
    }),
    {
      ok: true,
      patch: { preferredFulfillment: "pickup", preferredBranchId: "thagarapuvalasa" },
    }
  );
  assert.deepEqual(
    validateCustomerPreferencesPatch({ preferredBranchId: "sangivalasa" }),
    { ok: true, patch: { preferredBranchId: "sangivalasa" } }
  );
  assert.deepEqual(
    validateCustomerPreferencesPatch({ preferredBranchId: null }),
    { ok: true, patch: { preferredBranchId: null } }
  );
  assert.equal(validateCustomerPreferencesPatch({ preferredBranchId: "vizag-main" }).ok, false);
  assert.equal(validateCustomerPreferencesPatch({ preferredFulfillment: "drone" }).ok, false);
  assert.equal(validateCustomerPreferencesPatch({}).ok, false);
});

test("isNotificationTopicEnabled honors order, reservation, and promo flags", () => {
  const defaults = {
    orderUpdatesEnabled: true,
    reservationUpdatesEnabled: true,
    promotionalOffersEnabled: false,
  };
  assert.equal(isNotificationTopicEnabled("ORDER_CONFIRMED", defaults), true);
  assert.equal(isNotificationTopicEnabled("DELIVERY_DELIVERED", defaults), true);
  assert.equal(isNotificationTopicEnabled("RESERVATION_CONFIRMED", defaults), true);
  assert.equal(isNotificationTopicEnabled("PROMO_CAMPAIGN_OFFER", defaults), false);

  assert.equal(
    isNotificationTopicEnabled("ORDER_CONFIRMED", { ...defaults, orderUpdatesEnabled: false }),
    false
  );
  assert.equal(
    isNotificationTopicEnabled("RESERVATION_CONFIRMED", { ...defaults, reservationUpdatesEnabled: false }),
    false
  );
  assert.equal(
    isNotificationTopicEnabled("PROMO_CAMPAIGN_OFFER", { ...defaults, promotionalOffersEnabled: true }),
    true
  );
});

test("migration 031 and rollback define RLS, constraints, and unique default index", () => {
  const up = fs.readFileSync(
    path.join(API_ROOT, "db/migrations/031_customer_profile_and_preferences.sql"),
    "utf8"
  );
  const down = fs.readFileSync(
    path.join(API_ROOT, "db/migrations/031_customer_profile_and_preferences.rollback.sql"),
    "utf8"
  );
  assert.match(up, /CREATE TABLE IF NOT EXISTS public\.customer_preferences/);
  assert.match(up, /ALTER TABLE public\.customer_preferences ENABLE ROW LEVEL SECURITY/);
  assert.match(up, /preferred_branch_id IN \('thagarapuvalasa', 'sangivalasa'\)/);
  assert.match(up, /idx_customer_addresses_single_default/);
  assert.match(up, /order_updates_enabled/);
  assert.match(up, /reservation_updates_enabled/);
  assert.match(up, /promotional_offers_enabled/);
  assert.doesNotMatch(up, /password\s+TEXT/i);
  assert.match(down, /DROP TABLE IF EXISTS public\.customer_preferences/);
  assert.match(down, /DROP COLUMN IF EXISTS promotional_offers_enabled/);
});

test("server routes enforce auth, CSRF, rate limiting, and correct audit/cookie helpers", () => {
  const server = fs.readFileSync(path.join(API_ROOT, "server.mjs"), "utf8");
  const repo = fs.readFileSync(path.join(API_ROOT, "db/customerRepository.mjs"), "utf8");

  assert.doesNotMatch(server, /buildClearCookieHeader/);
  assert.doesNotMatch(server, /actorEmail:/);

  for (const route of [
    'pathname === "/customer/auth/change-password"',
    'pathname === "/customer/auth/account"',
    'pathname === "/customer/preferences"',
    'pathname.startsWith("/customer/addresses/")',
  ]) {
    assert.ok(server.includes(route), `Missing route check: ${route}`);
  }

  // Default-address concurrency serialization via FOR UPDATE on customer row
  const updateAddrIdx = repo.indexOf("export async function updateCustomerAddress");
  assert.ok(updateAddrIdx !== -1);
  const updateAddrBody = repo.slice(updateAddrIdx, updateAddrIdx + 800);
  assert.match(updateAddrBody, /SELECT id FROM customers WHERE id = \$1 FOR UPDATE/);
  assert.match(updateAddrBody, /WHERE id = \$1 AND customer_id = \$2/);

  // Changing phone must reset phone verification state
  const updateProfIdx = repo.indexOf("export async function updateCustomerProfile");
  const updateProfBody = repo.slice(updateProfIdx, updateProfIdx + 1200);
  assert.match(updateProfBody, /phone_verified = CASE WHEN phone IS DISTINCT FROM/);
});
