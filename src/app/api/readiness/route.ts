import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { readinessItems } from "@/db/schema";
import { getAllWorkspaceRaw, getEnrichedBids } from "@/lib/data-queries";
import { createReadinessSchema } from "@/lib/validators";
import { evaluateDeadlineAlerts } from "@/lib/alerts-engine";
import { ensureSeeded } from "@/db/seed-data";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const bidIdParam = searchParams.get("bidId");

    const [enrichedBids, raw] = await Promise.all([
      getEnrichedBids(true),
      getAllWorkspaceRaw(false),
    ]);

    const memberMap = new Map(raw.members.map((m) => [m.id, m]));
    const bidId = bidIdParam ? Number(bidIdParam) : null;

    const items = raw.allReadiness
      .filter((i) => (bidId ? i.bidId === bidId : true))
      .map((i) => ({
        ...i,
        owner: i.ownerId ? memberMap.get(i.ownerId) ?? null : null,
        verifiedBy: i.verifiedById ? memberMap.get(i.verifiedById) ?? null : null,
        verifiedAt: i.verifiedAt ? i.verifiedAt.toISOString() : null,
        createdAt: i.createdAt.toISOString(),
      }));

    return NextResponse.json({
      items,
      bids: enrichedBids,
      members: raw.members,
    });
  } catch (err) {
    console.error("GET /api/readiness error:", err);
    return NextResponse.json({ error: "Failed to fetch readiness items" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureSeeded();
    const body = await req.json();
    const parsed = createReadinessSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const existing = await db
      .select({ sortOrder: readinessItems.sortOrder })
      .from(readinessItems)
      .where(eq(readinessItems.bidId, d.bidId));
    const maxSort = existing.reduce((m, r) => Math.max(m, r.sortOrder), 0);

    const [created] = await db
      .insert(readinessItems)
      .values({
        bidId: d.bidId,
        category: d.category,
        itemTitle: d.itemTitle,
        description: d.description ?? null,
        isMandatory: d.isMandatory,
        status: "Pending",
        isCompleted: false,
        ownerId: d.ownerId ?? null,
        evidenceNote: d.evidenceNote ?? null,
        sortOrder: maxSort + 1,
      })
      .returning();

    await evaluateDeadlineAlerts("Mutation Trigger", false);

    return NextResponse.json({ item: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/readiness error:", err);
    return NextResponse.json({ error: "Failed to create readiness item" }, { status: 500 });
  }
}
