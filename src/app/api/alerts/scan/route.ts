import { NextResponse } from "next/server";
import { ensureSeeded } from "@/db/seed-data";
import { evaluateDeadlineAlerts } from "@/lib/alerts-engine";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    await ensureSeeded();
    const result = await evaluateDeadlineAlerts("Manual Scan", true);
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
    console.error("POST /api/alerts/scan error:", err);
    return NextResponse.json({ error: "Failed to run automated deadline scan" }, { status: 500 });
  }
}
