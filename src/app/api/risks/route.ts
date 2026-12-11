import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { risksIssues } from "@/db/schema";
import { getAllWorkspaceRaw } from "@/lib/data-queries";
import { createRiskSchema } from "@/lib/validators";
import { evaluateDeadlineAlerts } from "@/lib/alerts-engine";
import { daysUntil } from "@/lib/utils";
import { isBidActive } from "@/lib/constants";
import { ensureSeeded } from "@/db/seed-data";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type") ?? "";
    const severity = searchParams.get("severity") ?? "";
    const status = searchParams.get("status") ?? "";
    const bidId = searchParams.get("bidId") ?? "";
    const ownerId = searchParams.get("ownerId") ?? "";
    const search = (searchParams.get("search") ?? "").trim().toLowerCase();

    const raw = await getAllWorkspaceRaw(true);
    const bidMap = new Map(raw.allBids.map((b) => [b.id, b]));
    const memberMap = new Map(raw.members.map((m) => [m.id, m]));

    let list = raw.allRisks.map((r) => {
      const bid = bidMap.get(r.bidId);
      const owner = r.ownerId ? memberMap.get(r.ownerId) : undefined;
      return {
        ...r,
        daysRemaining: daysUntil(r.followUpDate),
        bidCode: bid?.code ?? "",
        bidTitle: bid?.title ?? "",
        bidActive: bid ? isBidActive(bid.stage, bid.goNoGo) : false,
        owner: owner
          ? {
              id: owner.id,
              name: owner.name,
              role: owner.role,
              avatarUrl: owner.avatarUrl,
              avatarInitials: owner.avatarInitials,
              colorHex: owner.colorHex,
            }
          : null,
        resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      };
    });

    if (type && type !== "all") list = list.filter((r) => r.type === type);
    if (severity && severity !== "all") list = list.filter((r) => r.severity === severity);
    if (status === "open_all") {
      list = list.filter((r) => r.status !== "Closed");
    } else if (status && status !== "all") {
      list = list.filter((r) => r.status === status);
    }
    if (bidId && bidId !== "all") list = list.filter((r) => String(r.bidId) === bidId);
    if (ownerId && ownerId !== "all") list = list.filter((r) => String(r.ownerId) === ownerId);
    if (search) {
      list = list.filter(
        (r) =>
          r.code.toLowerCase().includes(search) ||
          r.title.toLowerCase().includes(search) ||
          r.description.toLowerCase().includes(search) ||
          r.bidCode.toLowerCase().includes(search)
      );
    }

    return NextResponse.json({
      risks: list,
      bids: raw.allBids.map((b) => ({
        id: b.id,
        code: b.code,
        title: b.title,
        isActive: isBidActive(b.stage, b.goNoGo),
      })),
      members: raw.members,
    });
  } catch (err) {
    console.error("GET /api/risks error:", err);
    return NextResponse.json({ error: "Failed to fetch risks register" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureSeeded();
    const body = await req.json();
    const parsed = createRiskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const existing = await db.select({ code: risksIssues.code }).from(risksIssues);
    let seq = 1;
    for (const r of existing) {
      const m = r.code.match(/(\d+)$/);
      if (m) seq = Math.max(seq, Number(m[1]) + 1);
    }
    const code = `RSK-${String(seq).padStart(3, "0")}`;

    const d = parsed.data;
    const [created] = await db
      .insert(risksIssues)
      .values({
        code,
        bidId: d.bidId,
        type: d.type,
        title: d.title,
        description: d.description,
        severity: d.severity,
        probability: d.probability,
        status: d.status,
        ownerId: d.ownerId ?? null,
        mitigationPlan: d.mitigationPlan ?? null,
        followUpDate: d.followUpDate,
        resolvedAt: d.status === "Closed" ? new Date() : null,
      })
      .returning();

    await evaluateDeadlineAlerts("Mutation Trigger", false);

    return NextResponse.json({ risk: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/risks error:", err);
    return NextResponse.json({ error: "Failed to create risk entry" }, { status: 500 });
  }
}
