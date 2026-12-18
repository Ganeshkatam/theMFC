import crypto from "node:crypto";
import { getPool, hasDatabase } from "./client.mjs";
import { runMigrationsAndSeed } from "./migrate.mjs";

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (key.startsWith("--")) {
      args[key.slice(2)] = argv[i + 1];
      i++;
    }
  }
  return args;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
  });
  return `scrypt:${salt}:${derived.toString("hex")}`;
}

async function main() {
  if (!hasDatabase()) {
    console.error("DATABASE_URL is required to provision accounts.");
    process.exit(1);
  }

  const { name, email, password, role = "manager", branch = null } = parseArgs(
    process.argv.slice(2)
  );

  const normalizedEmail = String(email || "").trim().toLowerCase();
  if (!name || !normalizedEmail.includes("@") || !password || password.length < 8) {
    console.error(
      'Usage: node db/create-user.mjs --name "Owner Name" --email "owner@domain.in" --password "StrongPassword!" [--role owner|manager] [--branch thagarapuvalasa]'
    );
    process.exit(1);
  }

  const normalizedRole = role === "owner" ? "owner" : "manager";
  const branchId = normalizedRole === "manager" ? branch : null;
  const id = `usr_${crypto.randomBytes(6).toString("hex")}`;
  const passwordHash = hashPassword(password);

  await runMigrationsAndSeed();
  const pool = getPool();
  await pool.query(
    `INSERT INTO users (id, name, email, password_hash, role, branch_id, active)
     VALUES ($1, $2, $3, $4, $5, $6, TRUE)
     ON CONFLICT (email) DO UPDATE SET
       name = EXCLUDED.name,
       password_hash = EXCLUDED.password_hash,
       role = EXCLUDED.role,
       branch_id = EXCLUDED.branch_id,
       active = TRUE`,
    [id, name.trim(), normalizedEmail, passwordHash, normalizedRole, branchId]
  );
  console.log(`Provisioned ${normalizedRole} account in PostgreSQL: ${normalizedEmail}`);
  process.exit(0);
}

main().catch((err) => {
  console.error("Failed to provision user:", err);
  process.exit(1);
});
