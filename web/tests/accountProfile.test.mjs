import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_SRC = path.resolve(__dirname, "..", "src");
const ACCOUNT_DIR = path.join(WEB_SRC, "components", "account");

const REQUIRED_COMPONENTS = [
  "ProfileSummaryCard.tsx",
  "PersonalInformationCard.tsx",
  "ProfileEditForm.tsx",
  "AccountSecurityCard.tsx",
  "SavedAddressesCard.tsx",
  "AddressForm.tsx",
  "CustomerPreferencesCard.tsx",
  "NotificationPreferencesCard.tsx",
  "AccountManagementCard.tsx",
];

test("all 9 modular My Profile components exist and use CustomDropdown without fake controls", async () => {
  for (const file of REQUIRED_COMPONENTS) {
    const content = await fs.readFile(path.join(ACCOUNT_DIR, file), "utf8");
    assert.ok(content.length > 200, `${file} should contain full component implementation`);
    assert.doesNotMatch(content, /<select\b/, `${file} must use CustomDropdown, not native <select>`);
    assert.doesNotMatch(content, /App Language/i, `${file} must not include a fake App Language switcher`);
    assert.doesNotMatch(content, /Upload photo/i, `${file} must not include a fake avatar upload control`);
    assert.doesNotMatch(content, /Ganesh Katam|9876543210|ganesh\.katam@example\.com/, `${file} must not hardcode sample customer data`);
  }

  const security = await fs.readFile(path.join(ACCOUNT_DIR, "AccountSecurityCard.tsx"), "utf8");
  assert.match(security, /Not available/);
  assert.doesNotMatch(security, /role="switch"/, "AccountSecurityCard must not render a fake 2FA toggle switch");

  const personal = await fs.readFile(path.join(ACCOUNT_DIR, "PersonalInformationCard.tsx"), "utf8");
  assert.match(personal, /customer\.phoneVerified/);
  assert.match(personal, /Unverified/);

  const prefs = await fs.readFile(path.join(ACCOUNT_DIR, "CustomerPreferencesCard.tsx"), "utf8");
  const types = await fs.readFile(path.join(ACCOUNT_DIR, "types.ts"), "utf8");
  assert.match(types, /thagarapuvalasa/);
  assert.match(types, /sangivalasa/);
  assert.doesNotMatch(types, /pydibhimavaram/i);
  assert.match(prefs, /CustomDropdown/);

  const mgmt = await fs.readFile(path.join(ACCOUNT_DIR, "AccountManagementCard.tsx"), "utf8");
  assert.match(mgmt, /confirmText !== "DELETE"/);
  assert.match(mgmt, /autoFocus/);

  const dialog = await fs.readFile(path.join(ACCOUNT_DIR, "ProfileDialog.tsx"), "utf8");
  assert.match(dialog, /<dialog\b/);
  assert.match(dialog, /showModal\(\)/);
  assert.doesNotMatch(dialog, /role="dialog"|aria-modal/);
});

test("AccountClient wires real backend endpoints for profile, passwords, deletion, addresses, and preferences", async () => {
  const client = await fs.readFile(path.join(WEB_SRC, "app/account/AccountClient.tsx"), "utf8");
  for (const endpoint of [
    "/customer/auth/change-password",
    "/customer/auth/account",
    "/customer/preferences",
    "/customer/addresses",
    "/customer/notification-preferences",
    "/customer/auth/sessions",
  ]) {
    assert.ok(client.includes(endpoint), `AccountClient must integrate ${endpoint}`);
  }
});
