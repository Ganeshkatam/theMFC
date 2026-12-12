import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getPool, hasDatabase } from "./client.mjs";
import { runMigrationsAndSeed } from "./migrate.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const USERS_PATH = path.join(__dirname, "..", "data", "mfc-users.json");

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

  if (hasDatabase()) {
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

  let users = [];
  try {
    users = JSON.parse(await fs.readFile(USERS_PATH, "utf-8"));
  } catch {
    users = [];
  }
  users = users.filter((u) => u.email !== normalizedEmail);
  users.push({
    id,
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    role: normalizedRole,
    branchId,
    active: true,
    createdAt: new Date().toISOString(),
  });
  await fs.writeFile(USERS_PATH, JSON.stringify(users, null, 2), "utf-8");
  console.log(`Provisioned ${normalizedRole} account in local JSON: ${normalizedEmail}`);
}

main().catch((err) => {
  console.error("Failed to provision user:", err);
  process.exit(1);
});
