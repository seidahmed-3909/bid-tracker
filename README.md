# BidPulse — Automated Bid Participation & Team Monitoring

Daily bid participation tracking, team monitoring, submission readiness, 12-week Gantt scheduling, risk/issue register, and automatic deadline alerts. Built with Next.js (App Router), PostgreSQL, and Drizzle ORM.

## Deploy to Vercel

You need a Vercel account, a GitHub account, and a hosted PostgreSQL database (Neon and Supabase both have free tiers).

1. **Create the database.** In Neon or Supabase, create a Postgres database and copy its **pooled** connection string. It looks like `postgresql://user:password@host/dbname?sslmode=require`.

2. **Create the tables.** From this project folder on your laptop (Node.js 20+ installed), run:
   ```bash
   npm install
   npx drizzle-kit push --dialect postgresql --schema ./src/db/schema.ts --url "YOUR_CONNECTION_STRING" --force
   ```
   The sample workspace (6 team members, 10 bids, tasks, checklists, risks, alert rules) is loaded automatically the first time someone opens the app.

3. **Put the code on GitHub.** Create a repository and push this folder. `.gitignore` already keeps `node_modules`, build output and `.env` out of it.

4. **Import the repository in Vercel** and, before the first deploy, add these Environment Variables (Project → Settings → Environment Variables):

   | Name | Value | Required |
   |---|---|---|
   | `DATABASE_URL` | The pooled connection string from step 1 | Yes |
   | `APP_PASSWORD` | A long password your team will share | Yes |
   | `NEXT_PUBLIC_APP_TIMEZONE` | Your working time zone, e.g. `Asia/Dubai`, `Europe/London`, `America/New_York` | Strongly recommended |

5. **Deploy**, open the URL, and sign in with the team password.

### Things to know

- **Sign-in is one shared team password**, not individual accounts. After signing in, each person picks their name in the bottom-left switcher so check-offs and acknowledgements carry their name. Sessions last 7 days. Changing `APP_PASSWORD` and redeploying signs everyone out. There is no lockout after wrong guesses, so use a long password.
- **Without `APP_PASSWORD`, a Vercel deployment serves nothing.** It shows a setup notice instead, so a forgotten setting cannot expose your bids.
- **Time zone.** Vercel servers run on UTC. With `NEXT_PUBLIC_APP_TIMEZONE` set, "today" and every deadline countdown use that zone for everyone. Without it, countdowns can be a day off around midnight. The current zone is shown at the bottom of the sidebar. Changing it needs a redeploy.
- **Alerts are in-app only.** No email or digest is sent. The deadline scan runs the first time anyone opens the app each day and after every change.

## Run on Your Laptop

Requirements: **Node.js 20+** and **PostgreSQL 14+** running locally.

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create your `.env` file:
   ```bash
   cp .env.example .env
   ```
   Edit `DATABASE_URL` in `.env` if your local PostgreSQL username, password or port differs from the default.
3. Create the database:
   ```bash
   createdb app_db
   ```
   (Or run `CREATE DATABASE app_db;` in pgAdmin or `psql`.)
4. Create the tables. With the default local database:
   ```bash
   npx drizzle-kit push --force
   ```
   This command reads `drizzle.config.json`, not `.env`. If your database is different, use the form with an explicit address instead:
   ```bash
   npx drizzle-kit push --dialect postgresql --schema ./src/db/schema.ts --url "YOUR_CONNECTION_STRING" --force
   ```
5. Build and start:
   ```bash
   npm run build
   npm run start
   ```
6. Open **http://localhost:3000**. The sample workspace loads on first open.

On a laptop there is no sign-in page unless you set `APP_PASSWORD` in `.env`. For live editing during development, use `npm run dev` instead of build and start.

## Daily Workflow

- **Dashboard (`/`)**: critical deadline banner, 7-day countdown table, pipeline chart, team check-ins, today's priority tasks.
- **Master Tracker (`/bids`)**: filter bids, change stages inline, export CSV, or click **+ New Bid** to create a bid with a 12-item readiness checklist and 5 starter tasks.
- **Tasks & Progress (`/tasks`)**: list and board views; filter by Overdue, Due Today, Due within 7 days, or Blocked; update progress and daily notes.
- **Readiness Checklist (`/readiness`)**: verify mandatory gates across 5 categories with sign-off and evidence notes.
- **12-Week Gantt (`/timeline`)**: rolling 84-day schedule; click a bid bar to reschedule its milestones.
- **Team Performance (`/team`)**: workload against capacity, on-time rate, daily check-ins; rename the sample members to your team.
- **Risks & Follow-Ups (`/risks`)**: issues, risks, follow-ups, mitigation plans and status.
- **Deadline Alerts (`/alerts`)**: acknowledge, snooze or resolve alerts; adjust the 8 alert rules; run a scan; view the scan log.
