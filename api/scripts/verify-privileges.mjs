import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { closePools, getMigrationPool, hasMigrationDatabase } from "../db/client.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_DIR = path.join(__dirname, "..", "db");
const MANIFEST_PATH = path.join(DB_DIR, "privilege-manifest.json");

export async function verifyStaticPrivilegeManifest() {
  const manifest = JSON.parse(await fs.readFile(MANIFEST_PATH, "utf-8"));
  const declaredOps = new Set(manifest.operationalTables);
  const declaredAudit = new Set(manifest.auditAppendOnlyTables);
  const declaredMigOnly = new Set(manifest.migrationOnlyTables || []);
  const declaredReversal = new Set(manifest.controlledReversalTables || []);

  // No overlap
  for (const t of declaredAudit) {
    assert.ok(!declaredOps.has(t), `Table '${t}' cannot be both operational and audit`);
    assert.ok(!declaredMigOnly.has(t), `Table '${t}' cannot be both audit and migration-only`);
    assert.ok(!declaredReversal.has(t), `Table '${t}' cannot be both audit and controlled-reversal`);
  }
  for (const t of declaredMigOnly) {
    assert.ok(!declaredOps.has(t), `Table '${t}' cannot be both operational and migration-only`);
    assert.ok(!declaredReversal.has(t), `Table '${t}' cannot be both migration-only and controlled-reversal`);
  }
  for (const t of declaredReversal) {
    assert.ok(!declaredOps.has(t), `Table '${t}' cannot be both operational and controlled-reversal`);
  }

  const migDir = path.join(DB_DIR, "migrations");
  const migFiles = (await fs.readdir(migDir))
    .filter((f) => f.endsWith(".sql") && !f.includes("rollback"))
    .sort()
    .map((f) => path.join(migDir, f));

  const sqlFiles = [path.join(DB_DIR, "schema.sql"), ...migFiles];
  const discovered = new Set();
  const re = /CREATE TABLE IF NOT EXISTS\s+(?:public\.)?([a-z_]+)/gi;

  for (const f of sqlFiles) {
    const content = await fs.readFile(f, "utf-8");
    let m;
    while ((m = re.exec(content))) {
      discovered.add(m[1].toLowerCase());
    }
  }

  const declaredAll = new Set([...declaredOps, ...declaredAudit, ...declaredMigOnly, ...declaredReversal]);
  const missing = [...discovered].filter((t) => !declaredAll.has(t)).sort();
  const stale = [...declaredAll].filter((t) => !discovered.has(t)).sort();

  assert.deepEqual(
    missing,
    [],
    `Tables missing from privilege-manifest.json: ${missing.join(", ")}`
  );
  assert.deepEqual(
    stale,
    [],
    `Stale tables in privilege-manifest.json: ${stale.join(", ")}`
  );

  return {
    totalTables: discovered.size,
    operationalCount: declaredOps.size,
    auditCount: declaredAudit.size,
    migrationOnlyCount: declaredMigOnly.size,
    controlledReversalCount: declaredReversal.size,
    manifest,
  };
}

export async function verifyLiveDatabasePrivileges() {
  assert.ok(hasMigrationDatabase(), "MIGRATION_DATABASE_URL or DATABASE_URL required");
  const { manifest } = await verifyStaticPrivilegeManifest();
  const pool = getMigrationPool();

  // 1. Verify role attributes
  const roleRes = await pool.query(
    `SELECT rolname, rolsuper, rolcreatedb, rolcreaterole, rolinherit, rolbypassrls
     FROM pg_roles WHERE rolname = $1`,
    [manifest.runtimeRole]
  );
  assert.equal(roleRes.rows.length, 1, `Role ${manifest.runtimeRole} must exist`);
  const role = roleRes.rows[0];
  assert.equal(role.rolsuper, false, "mfc_app_role must NOT be SUPERUSER");
  assert.equal(role.rolcreatedb, false, "mfc_app_role must NOT have CREATEDB");
  assert.equal(role.rolcreaterole, false, "mfc_app_role must NOT have CREATEROLE");
  assert.equal(role.rolinherit, false, "mfc_app_role must NOT have INHERIT");
  assert.equal(role.rolbypassrls, false, "mfc_app_role must NOT have BYPASSRLS");

  // 2. Every manifest table exists, has RLS enabled, and has mfc_app_role policy
  const tblRes = await pool.query(
    `SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public'`
  );
  const rlsMap = new Map(tblRes.rows.map((r) => [r.tablename, Boolean(r.rowsecurity)]));

  const polRes = await pool.query(
    `SELECT tablename, policyname, cmd, roles
     FROM pg_policies WHERE schemaname = 'public' AND $1 = ANY(roles)`,
    [manifest.runtimeRole]
  );
  const polTables = new Set(polRes.rows.map((r) => r.tablename));

  // 3. Verify exact privilege grants for mfc_app_role
  const privRes = await pool.query(
    `SELECT table_name, privilege_type
     FROM information_schema.role_table_grants
     WHERE table_schema = 'public' AND grantee = $1`,
    [manifest.runtimeRole]
  );
  const privMap = new Map();
  for (const r of privRes.rows) {
    if (!privMap.has(r.table_name)) privMap.set(r.table_name, new Set());
    privMap.get(r.table_name).add(r.privilege_type);
  }

  for (const t of manifest.operationalTables) {
    assert.equal(rlsMap.get(t), true, `Operational table '${t}' must have RLS enabled`);
    assert.ok(polTables.has(t), `Operational table '${t}' must have policy for mfc_app_role`);
    const p = privMap.get(t) || new Set();
    for (const req of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
      assert.ok(p.has(req), `Operational table '${t}' missing ${req} for mfc_app_role`);
    }
    assert.ok(!p.has("TRUNCATE"), `Operational table '${t}' must NOT grant TRUNCATE`);
  }

  for (const t of manifest.auditAppendOnlyTables) {
    assert.equal(rlsMap.get(t), true, `Audit table '${t}' must have RLS enabled`);
    assert.ok(polTables.has(t), `Audit table '${t}' must have policy for mfc_app_role`);
    const p = privMap.get(t) || new Set();
    assert.ok(p.has("SELECT") && p.has("INSERT"), `Audit table '${t}' needs SELECT, INSERT`);
    for (const forbidden of ["UPDATE", "DELETE", "TRUNCATE"]) {
      assert.ok(
        !p.has(forbidden),
        `Audit table '${t}' must NOT grant ${forbidden} to mfc_app_role`
      );
    }
  }

  for (const t of manifest.controlledReversalTables || []) {
    assert.equal(rlsMap.get(t), true, `Controlled-reversal table '${t}' must have RLS enabled`);
    assert.ok(polTables.has(t), `Controlled-reversal table '${t}' must have policy for mfc_app_role`);
    const p = privMap.get(t) || new Set();
    for (const req of ["SELECT", "INSERT", "UPDATE"]) {
      assert.ok(p.has(req), `Controlled-reversal table '${t}' missing ${req} for mfc_app_role`);
    }
    for (const forbidden of ["DELETE", "TRUNCATE"]) {
      assert.ok(
        !p.has(forbidden),
        `Controlled-reversal table '${t}' must NOT grant ${forbidden} to mfc_app_role`
      );
    }
  }

  for (const t of manifest.migrationOnlyTables || []) {
    assert.equal(rlsMap.get(t), true, `Migration-only table '${t}' must have RLS enabled`);
    const p = privMap.get(t) || new Set();
    assert.equal(
      p.size,
      0,
      `Migration-only table '${t}' must grant ZERO privileges to mfc_app_role (found: ${[...p].join(",")})`
    );
  }

  // 4. Verify anon/authenticated have zero grants on public tables/sequences
  const badGrants = await pool.query(
    `SELECT grantee, table_name, privilege_type
     FROM information_schema.role_table_grants
     WHERE table_schema = 'public' AND grantee IN ('anon', 'authenticated')`
  );
  assert.equal(
    badGrants.rows.length,
    0,
    `Unexpected anon/authenticated grants found: ${JSON.stringify(badGrants.rows)}`
  );

  return {
    verifiedTables:
      manifest.operationalTables.length +
      manifest.auditAppendOnlyTables.length +
      (manifest.controlledReversalTables || []).length +
      (manifest.migrationOnlyTables || []).length,
    policies: polRes.rows.length,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const checkLive = process.argv.includes("--live");
  (checkLive ? verifyLiveDatabasePrivileges() : verifyStaticPrivilegeManifest())
    .then(async (summary) => {
      console.log(
        JSON.stringify({ ok: true, mode: checkLive ? "live" : "static", ...summary })
      );
      if (checkLive) await closePools();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error("Privilege verification failed:", err?.message || err);
      if (checkLive) await closePools();
      process.exit(1);
    });
}
