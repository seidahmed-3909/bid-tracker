# BidPulse — Automated Bid Participation & Team Monitoring

Daily bid participation tracking, team monitoring, submission readiness, 12-week Gantt scheduling, risk/issue register, and automatic deadline alerts built with Next.js (App Router), PostgreSQL, and Drizzle ORM.

## Quick Start on Your Laptop (Local Setup)

### Prerequisites
- **Node.js 20+** (`https://nodejs.org`)
- **PostgreSQL 14+** running locally (or a cloud Postgres URL such as Neon/Supabase)

### Steps
1. Open a terminal inside the project folder and install dependencies:
   ```bash
   npm install
   ```
2. Create your `.env` file from `.env.example` and update `DATABASE_URL` if your local PostgreSQL username/password/port differs:
   ```bash
   cp .env.example .env
   ```
3. Ensure the `app_db` database exists in PostgreSQL:
   ```bash
   createdb app_db
   ```
   *(If `createdb` is not in your PATH, run `CREATE DATABASE app_db;` in pgAdmin or `psql`.)*
4. Push the database tables and seed the starter workspace (6 team members, 8 active + 2 closed bids, 38 tasks, 120 readiness items, 12 risks, 8 alert rules):
   ```bash
   npx drizzle-kit push --force
   npx tsx src/db/seed.ts
   ```
5. Build and run the production server:
   ```bash
   npm run build
   npm run start
   ```
6. Open **http://localhost:3000** in your laptop browser.

*(For live editing during development, run `npm run dev` instead of `build` + `start`.)*

## Deploying to Production (Vercel / Cloudflare / Render / any Node host)

The app is a standard Next.js (App Router) server + PostgreSQL, so it works everywhere. The only requirement is that `DATABASE_URL` points to a **network-reachable** PostgreSQL (on serverless you cannot use `localhost`).

### Environment variables
| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | ✅ | Postgres connection string (e.g. Neon/Supabase/Vercel Postgres/Render Postgres). |
| `DATABASE_SSL` | recommended | Set `true` for hosted Postgres providers that require TLS. |
| `DATABASE_POOL_MAX` | recommended on serverless | Set `1` on Vercel Hobby to avoid exhausting `max_connections` across cold functions. |
| `CRON_SECRET` | optional | If set, the `/api/alerts/scan` cron endpoint requires `Authorization: Bearer <CRON_SECRET>`. |

### Option A — Vercel (recommended, native Next.js support) ✅
1. Push the repo to GitHub and import it in Vercel.
2. Add a Postgres provider (Vercel Postgres, Neon, or Supabase) and set `DATABASE_URL`, `DATABASE_SSL=true`, `DATABASE_POOL_MAX=1` in Project Settings → Environment Variables.
3. Set `CRON_SECRET` to a random string. The included `vercel.json` registers a daily cron (`0 7 * * *` UTC) that calls `GET /api/alerts/scan` — Vercel automatically sends the `Authorization: Bearer $CRON_SECRET` header.
4. Deploy. Run `npx drizzle-kit push --force` once with `DATABASE_URL` pointing at the production DB, then `npx tsx src/db/seed.ts` to load starter data.
5. Note: even without the cron, the app lazily runs the daily alert scan on the first request each day, so alerts are always correct when someone opens the app.

### Exact connection-string formats for `DATABASE_URL`

**Supabase — for the Vercel app use the shared pooler, transaction mode (port 6543):**
```
postgresql://postgres.<PROJECT-REF>:<PASSWORD>@aws-<N>-<REGION>.pooler.supabase.com:6543/postgres
```
- Username on the pooler MUST be `postgres.<PROJECT-REF>` (with the dot). Plain `postgres` fails with `Tenant or user not found`.
- Copy the **full host** from Supabase Dashboard → **Connect** → **Transaction pooler** — the `aws-<N>` number is a pooler cluster index you cannot derive from your region.
- Replace `[YOUR-DATABASE-PASSWORD]` and **percent-encode** special characters in the password: `@`→`%40`, `#`→`%23`, `?`→`%3F`, `/`→`%2F`, `%`→`%25`, `:`→`%3A`, space→`%20`.
- Do **not** use the direct host `db.<ref>.supabase.co:5432` for the app — on free plans it is IPv6-only and Vercel is IPv4 (`ENOTFOUND`).
- For one-off migrations/seed from your laptop, use the **session pooler** (same pooler host, port `5432`, same `postgres.<ref>` username) or the direct string.
- Optional: append `?sslmode=require` (the app also sets SSL via `DATABASE_SSL=true`). The app uses `pg`/Drizzle with unnamed statements, which works fine in transaction mode — no code change needed.

**Neon — use the pooled endpoint (hostname gets a `-pooler` suffix):**
```
postgresql://<role>:<password>@ep-xxxx-1234-pooler.<region>.aws.neon.tech/<dbname>?sslmode=require
```
Get it from Neon Console → **Connect** with the **Connection pooling** toggle ON (default). Use the unpooled string only for migrations (`DATABASE_URL_UNPOOLED` in the Neon–Vercel integration).

### Option B — Render / Railway / Fly.io / VPS (fallback, zero config changes)
Any always-on Node host works exactly as-is, including a **private/local Postgres** (no SSL, no pool juggling):
1. Create a Web Service (Node) + PostgreSQL on Render (they can share a private network).
2. Set `DATABASE_URL` to the internal connection string, run `npx drizzle-kit push --force && npx tsx src/db/seed.ts` in the Shell, and set Start Command to `npm run build && npm start` (or pre-build during deploy).
3. Add a Render **Cron Job** (`0 7 * * *` → `curl -H "Authorization: Bearer $CRON_SECRET" https://<app>.onrender.com/api/alerts/scan`) if you set `CRON_SECRET`.

### TL;DR
- **Vercel**: ✅ works natively — just use a hosted Postgres + `DATABASE_SSL=true` + `DATABASE_POOL_MAX=1`.
- **Cloudflare**: ✅ works via the OpenNext adapter with `nodejs_compat` + Hyperdrive (or public SSL Postgres).
- **Render/Railway/Fly/VPS**: ✅ works with zero changes and allows a private Postgres — the easiest option if you want a dedicated DB next to the app.

## Daily Monitoring Workflow
- **Dashboard (`/`)**: Check the critical deadline banner, 7-day countdown table, pipeline chart, team check-ins, and today's priority tasks.
- **Master Tracker (`/bids`)**: Filter bids, change stages inline, export CSV, or click **+ New Bid** to auto-create a 12-item readiness checklist and 5 starter tasks.
- **Tasks & Progress (`/tasks`)**: Switch between **List** and **Kanban Board** views; filter by **Overdue**, **Due Today**, **Due ≤ 7d**, or **Blocked**; update progress sliders and daily notes.
- **Readiness Checklist (`/readiness`)**: Verify mandatory compliance gates across 5 categories with owner sign-off and evidence notes.
- **12-Week Gantt (`/timeline`)**: Navigate the rolling 84-day schedule, expand bids to inspect tasks, and click any bid bar to reschedule milestones.
- **Team Performance (`/team`)**: Monitor workload vs. capacity, on-time completion %, log daily standup check-ins, and rename sample team members/roles to match your team.
- **Risks & Follow-Ups (`/risks`)**: Track issues, risks, follow-ups, mitigation plans, and escalation statuses.
- **Deadline Alerts (`/alerts`)**: Review/acknowledge/snooze/resolve alerts, customize the 8 automatic alert rules, trigger **Run Daily Alert Scan**, and inspect the scan audit log.
