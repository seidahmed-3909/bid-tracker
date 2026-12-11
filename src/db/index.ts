import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required");
}

// Serverless-friendly pool settings:
// - DATABASE_POOL_MAX=1 keeps each cold serverless function (Vercel/Cloudflare) from
//   exhausting PostgreSQL's max_connections across many concurrent instances.
// - DATABASE_SSL=true enables TLS for hosted Postgres providers
//   (Neon, Supabase, Vercel Postgres, RDS, etc.).
const parsedPoolMax = Number.parseInt(process.env.DATABASE_POOL_MAX ?? "10", 10);
const poolMax = Number.isFinite(parsedPoolMax) && parsedPoolMax > 0 ? parsedPoolMax : 10;
const sslEnabled = process.env.DATABASE_SSL === "true";

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

export const pool =
  globalForDb.__arenaNextJsPostgresqlPool ??
  new Pool({
    connectionString: databaseUrl,
    max: poolMax,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    ssl: sslEnabled ? { rejectUnauthorized: false } : undefined,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__arenaNextJsPostgresqlPool = pool;
}

export const db = drizzle(pool, { schema });
