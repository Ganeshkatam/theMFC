import assert from "node:assert/strict";
import test from "node:test";
import {
  buildPoolConfig,
  getMigrationConnectionString,
  hasMigrationDatabase,
} from "../db/client.mjs";

test("DEF-016: migration connection prefers MIGRATION_DATABASE_URL over runtime DATABASE_URL", () => {
  const prevDb = process.env.DATABASE_URL;
  const prevMig = process.env.MIGRATION_DATABASE_URL;
  try {
    process.env.DATABASE_URL = "postgresql://mfc_app_role:pw@db.example.com:5432/postgres";
    delete process.env.MIGRATION_DATABASE_URL;
    assert.equal(
      getMigrationConnectionString(),
      "postgresql://mfc_app_role:pw@db.example.com:5432/postgres"
    );
    assert.equal(hasMigrationDatabase(), true);

    process.env.MIGRATION_DATABASE_URL = "postgresql://postgres:adminpw@db.example.com:5432/postgres";
    assert.equal(
      getMigrationConnectionString(),
      "postgresql://postgres:adminpw@db.example.com:5432/postgres"
    );

    delete process.env.DATABASE_URL;
    delete process.env.MIGRATION_DATABASE_URL;
    assert.equal(hasMigrationDatabase(), false);
  } finally {
    if (prevDb === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDb;
    if (prevMig === undefined) delete process.env.MIGRATION_DATABASE_URL;
    else process.env.MIGRATION_DATABASE_URL = prevMig;
  }
});

test("DEF-016 & DEF-003: buildPoolConfig enforces strict TLS and loads bundled Supabase CA", () => {
  const prevMode = process.env.DATABASE_SSL_MODE;
  const prevCa = process.env.DATABASE_SSL_CA;
  try {
    delete process.env.DATABASE_SSL_MODE;
    delete process.env.DATABASE_SSL_CA;

    const supa = buildPoolConfig(
      "postgresql://mfc_app_role:pw@aws-1-ap-northeast-1.pooler.supabase.com:5432/postgres"
    );
    assert.equal(supa.ssl.rejectUnauthorized, true);
    assert.equal(typeof supa.ssl.ca, "string");
    assert.ok(supa.ssl.ca.includes("BEGIN CERTIFICATE"));

    const generic = buildPoolConfig("postgresql://mfc_app_role:pw@db.example.com:5432/postgres");
    assert.equal(generic.ssl.rejectUnauthorized, true);

    const local = buildPoolConfig("postgresql://mfc_app_role:pw@127.0.0.1:5432/mfc_test");
    assert.equal(local.ssl, false);
  } finally {
    if (prevMode === undefined) delete process.env.DATABASE_SSL_MODE;
    else process.env.DATABASE_SSL_MODE = prevMode;
    if (prevCa === undefined) delete process.env.DATABASE_SSL_CA;
    else process.env.DATABASE_SSL_CA = prevCa;
  }
});
