# theMFC — Manikanta Food Court, Sweets & Bakery

Monorepo for **MFC (Manikanta Food Court · Sri Manikanta Sweets & Bakery)** containing the customer storefront, admin portal, backend API, and product/engineering documentation.

## Repository Structure

| Directory | Description | Stack | Default Port |
| --- | --- | --- | --- |
| [`web/`](web) | Customer-facing storefront (menu, category filters, pack variants, location picker, cart, checkout, branches, catering, QR ordering) | Next.js 16.5.1, React 19, Tailwind CSS 4, TypeScript, TanStack Query | `3000` |
| [`admin/`](admin) | Admin & operations dashboard (analytics, orders, catalog, branches, staff, audit, settings) | Next.js 16.5.1, React 19, Tailwind CSS 4, TypeScript | `3001` |
| [`api/`](api) | Backend HTTP API, PostgreSQL persistence, migrations, auth, fulfilment routing, and Redis caching | Node.js (>= 20), ESM, `pg` (PostgreSQL / Supabase), `redis` (node-redis) | `4000` |
| [`docs/`](docs/README.md) | Product requirements, architecture specs, and flow diagrams | Markdown & Mermaid | — |
| [`assets/`](assets) | Shared brand and media assets | — | — |

## Prerequisites

- **Node.js** `>= 20.0.0`
- **npm**
- **PostgreSQL** database (e.g. Supabase)

## Environment Setup

Copy the example environment file in each app and fill in your values:

- **`api/.env`** (from [`api/.env.example`](api/.env.example)):
  - `DATABASE_URL` — PostgreSQL connection string (required)
  - `PORT` — API server port (default `4000`)
  - `CORS_ORIGIN` — Comma-separated allowed origins (e.g. `http://localhost:3000,http://localhost:3001`)
  - `REDIS_URL` — Optional Upstash Redis TLS connection URL (`rediss://...`); falls back gracefully to PostgreSQL if unset/unavailable
  - `CACHE_ENABLED` — Set `false` for instant cache-disabled rollback (default `true`)
  - `CACHE_NAMESPACE` — Redis key namespace (default `mfc`)
  - `CACHE_VERSION` — Redis key version for safe rotation without `FLUSHDB` (default `v1`)
  - `EMAIL_PROVIDER` — Transactional email provider (`zeptomail` primary; `resend` legacy fallback)
  - `ZEPTOMAIL_API_URL` — ZeptoMail REST API v1.1 endpoint (default `https://api.zeptomail.in/v1.1/email`)
  - `ZEPTOMAIL_API_KEY_NOTIFICATIONS`, `ZEPTOMAIL_API_KEY_ORDERS`, `ZEPTOMAIL_API_KEY_SUPPORT`, `ZEPTOMAIL_API_KEY_ACCOUNTS` — Per-identity Send Mail Tokens (or single shared `ZEPTOMAIL_API_KEY`)
  - `MFC_EMAIL_NOTIFICATIONS`, `MFC_EMAIL_ORDERS`, `MFC_EMAIL_SUPPORT`, `MFC_EMAIL_ACCOUNTS` — Verified `@mfc.grkone.in` sender addresses
- **`web/.env.local`** (from [`web/.env.example`](web/.env.example)):
  - `MFC_API_URL` — Backend API URL for server requests
  - `NEXT_PUBLIC_MFC_API_URL` — Backend API URL for client requests
- **`admin/.env.local`** (from [`admin/.env.example`](admin/.env.example)):
  - `NEXT_PUBLIC_MFC_API_URL` — Backend API URL

## Running Locally

Install dependencies inside each directory (`api/`, `web/`, `admin/`):

```bash
npm --prefix api install
npm --prefix web install
npm --prefix admin install
```

Run database migrations (and optionally create an admin user) before starting the API:

```bash
npm --prefix api run migrate
npm --prefix api run create-user
```

Start each service in a separate terminal:

```bash
# 1. Backend API (http://localhost:4000)
npm --prefix api run dev

# 2. Customer Storefront (http://localhost:3000)
npm --prefix web run dev

# 3. Admin Portal (http://localhost:3001)
npm --prefix admin run dev
```

## Verification & Scripts

### `api/`
- `npm --prefix api run build` — Syntax-checks server, database modules, and `lib/*.mjs` caching/routing modules
- `npm --prefix api test` — Runs `node --test tests/*.test.mjs`
- `npm --prefix api start` — Starts the production API server

### `web/`
- `npm --prefix web run build` — Builds the Next.js production bundle
- `npm --prefix web run lint` — Runs ESLint
- `npm --prefix web start` — Starts the production storefront server

### `admin/`
- `npm --prefix admin run build` — Builds the Next.js production bundle
- `npm --prefix admin run lint` — Runs ESLint
- `npm --prefix admin start` — Starts the production admin server (port `3001`)

## Deployment Notes

- `web/` and `admin/` are independent Next.js apps and can be deployed as separate Vercel projects with their respective Root Directory (`web` or `admin`).
- `api/` runs as a standalone Node.js service connected to PostgreSQL.
- See [`docs/README.md`](docs/README.md) for architecture, commerce flows, and specifications.
