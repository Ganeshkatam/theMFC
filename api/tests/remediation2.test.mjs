/**
 * Lightweight structural checks for Remediation 2 (DEF-003, DEF-005).
 * NOTE (DEF-024): Live role/privilege/RLS verification executes via `api/scripts/verify-privileges.mjs --live`
 * and negative SQL checks in `api/tests/e2e/workflows.e2e.mjs` under `mfc_app_role`.
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("DEF-003: database client enforces strict TLS certificate verification by default", async () => {
  const client = await fs.readFile(path.join(__dirname, "..", "db", "client.mjs"), "utf-8");
  assert.ok(!client.includes("rejectUnauthorized: false"), "Must never silently disable TLS verification");
  assert.ok(client.includes("rejectUnauthorized: true"));
});

test("DEF-005: privilege hardening migration creates non-BYPASSRLS role and revokes anon/authenticated grants", async () => {
  const mig = await fs.readFile(
    path.join(__dirname, "..", "db", "migrations", "008_database_privilege_hardening.sql"),
    "utf-8"
  );
  assert.ok(mig.includes("CREATE ROLE mfc_app_role NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS"));
  assert.ok(mig.includes("REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon"));
  assert.ok(mig.includes("REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated"));
  assert.ok(mig.includes("REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC"));
  assert.ok(mig.includes("GRANT SELECT, INSERT ON TABLE public.%I TO mfc_app_role"));
  assert.ok(!mig.includes("auth."));
  assert.ok(!mig.includes("storage."));
});
