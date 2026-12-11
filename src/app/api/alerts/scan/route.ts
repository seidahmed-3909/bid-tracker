import { NextRequest, NextResponse } from "next/server";
import { ensureSeeded } from "@/db/seed-data";
import { evaluateDeadlineAlerts } from "@/lib/alerts-engine";

export const dynamic = "force-dynamic";

// When CRON_SECRET is set (Vercel Cron, Cloudflare Cron Triggers, Render Cron Jobs),
// scheduled callers must send `Authorization: Bearer <CRON_SECRET>`.
// Vercel sends this header automatically for crons defined in vercel.json.
// Local/manual use stays open when CRON_SECRET is unset.
function isAuthorized(req: NextRequest): boolean {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return true;
  return req.headers.get("authorization") === `Bearer ${cronSecret}`;
}

async function runScan(req: NextRequest, triggerSource: "Scheduled Cron" | "Manual Scan") {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await ensureSeeded();
    const result = await evaluateDeadlineAlerts(triggerSource, true);
    return NextResponse.json({
      ok: true,
      result: {
        ...result,
        log: result.log
          ? { ...result.log, scannedAt: result.log.scannedAt.toISOString() }
          : null,
      },
    });
  } catch (err) {
    console.error(`POST/GET /api/alerts/scan error:`, err);
    return NextResponse.json({ error: "Failed to run automated deadline scan" }, { status: 500 });
  }
}

// Vercel Cron Jobs and most platform cron schedulers call the path with GET.
export async function GET(req: NextRequest) {
  return runScan(req, "Scheduled Cron");
}

// Manual "Run Alert Scan" button in the UI uses POST.
export async function POST(req: NextRequest) {
  return runScan(req, "Manual Scan");
}
