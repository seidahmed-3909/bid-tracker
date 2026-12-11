import { NextResponse } from "next/server";
import { getEnrichedBids } from "@/lib/data-queries";
import { csvEscape, formatCountdownLabel } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const list = await getEnrichedBids(false);
    const headers = [
      "Bid Code",
      "Title",
      "Client",
      "Sector",
      "Contract Value (USD)",
      "Go/No-Go",
      "Stage",
      "Priority",
      "Win Prob (%)",
      "Bid Lead",
      "Start Date",
      "Submission Date",
      "Countdown",
      "Task Progress (%)",
      "Mandatory Readiness (%)",
      "Open Risks",
      "Active Alerts",
    ];

    const rows = list.map((b) =>
      [
        b.code,
        b.title,
        b.client,
        b.sector,
        b.contractValue,
        b.goNoGo,
        b.stage,
        b.priority,
        b.winProbability,
        b.lead?.name ?? "Unassigned",
        b.startDate,
        b.submissionDate,
        b.isActive ? formatCountdownLabel(b.daysRemaining) : b.stage,
        b.taskProgressPct,
        b.mandatoryReadinessPct,
        b.openRisksCount,
        b.activeAlertsCount,
      ]
        .map(csvEscape)
        .join(",")
    );

    const csv = [headers.join(","), ...rows].join("\n");

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="bidpulse-master-tracker.csv"',
      },
    });
  } catch (err) {
    console.error("GET /api/bids/export error:", err);
    return NextResponse.json({ error: "Failed to export CSV" }, { status: 500 });
  }
}
