import { NextRequest, NextResponse } from "next/server";
import { getAllWorkspaceRaw } from "@/lib/data-queries";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") ?? "";
    const severity = searchParams.get("severity") ?? "";
    const entityType = searchParams.get("entityType") ?? "";

    const raw = await getAllWorkspaceRaw(true);
    const bidMap = new Map(raw.allBids.map((b) => [b.id, b]));
    const memberMap = new Map(raw.members.map((m) => [m.id, m]));

    let alerts = raw.allAlerts.map((a) => {
      const bid = a.bidId ? bidMap.get(a.bidId) : undefined;
      const owner = a.ownerId ? memberMap.get(a.ownerId) : undefined;
      const ackBy = a.acknowledgedById ? memberMap.get(a.acknowledgedById) : undefined;
      return {
        ...a,
        bidCode: bid?.code ?? null,
        bidTitle: bid?.title ?? null,
        ownerName: owner?.name ?? null,
        ownerAvatar: owner?.avatarUrl ?? null,
        acknowledgedByName: ackBy?.name ?? null,
        acknowledgedAt: a.acknowledgedAt ? a.acknowledgedAt.toISOString() : null,
        resolvedAt: a.resolvedAt ? a.resolvedAt.toISOString() : null,
        createdAt: a.createdAt.toISOString(),
        updatedAt: a.updatedAt.toISOString(),
      };
    });

    const summary = {
      activeCount: alerts.filter((a) => a.status === "Active").length,
      criticalCount: alerts.filter((a) => a.status === "Active" && a.severity === "Critical").length,
      warningCount: alerts.filter((a) => a.status === "Active" && a.severity === "Warning").length,
      infoCount: alerts.filter((a) => a.status === "Active" && a.severity === "Info").length,
      acknowledgedCount: alerts.filter((a) => a.status === "Acknowledged").length,
      snoozedCount: alerts.filter((a) => a.status === "Snoozed").length,
      resolvedCount: alerts.filter((a) => a.status === "Resolved").length,
    };

    if (status && status !== "all") {
      alerts = alerts.filter((a) => a.status === status);
    }
    if (severity && severity !== "all") {
      alerts = alerts.filter((a) => a.severity === severity);
    }
    if (entityType && entityType !== "all") {
      alerts = alerts.filter((a) => a.entityType === entityType);
    }

    const sevOrder: Record<string, number> = { Critical: 0, Warning: 1, Info: 2 };
    const statusOrder: Record<string, number> = { Active: 0, Acknowledged: 1, Snoozed: 2, Resolved: 3 };
    alerts.sort((a, b) => {
      const st = (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9);
      if (st !== 0) return st;
      const sv = (sevOrder[a.severity] ?? 9) - (sevOrder[b.severity] ?? 9);
      if (sv !== 0) return sv;
      return a.daysRemaining - b.daysRemaining;
    });

    return NextResponse.json({
      alerts,
      summary,
      rules: raw.rules.map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() })),
      logs: raw.logs.map((l) => ({ ...l, scannedAt: l.scannedAt.toISOString() })),
      members: raw.members,
    });
  } catch (err) {
    console.error("GET /api/alerts error:", err);
    return NextResponse.json({ error: "Failed to fetch deadline alerts" }, { status: 500 });
  }
}
