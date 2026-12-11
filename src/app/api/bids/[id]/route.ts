import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { bids } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getAllWorkspaceRaw, getEnrichedBids } from "@/lib/data-queries";
import { parsePositiveId, updateBidSchema } from "@/lib/validators";
import { evaluateDeadlineAlerts } from "@/lib/alerts-engine";
import { daysUntil } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await context.params;
    const id = parsePositiveId(rawId);
    if (!id) {
      return NextResponse.json({ error: "Invalid bid ID" }, { status: 400 });
    }

    const [enrichedBids, raw] = await Promise.all([
      getEnrichedBids(true),
      getAllWorkspaceRaw(false),
    ]);

    const bid = enrichedBids.find((b) => b.id === id);
    if (!bid) {
      return NextResponse.json({ error: "Bid not found" }, { status: 404 });
    }

    const memberMap = new Map(raw.members.map((m) => [m.id, m]));

    const tasks = raw.allTasks
      .filter((t) => t.bidId === id)
      .map((t) => ({
        ...t,
        daysRemaining: daysUntil(t.dueDate),
        assignee: t.assigneeId ? memberMap.get(t.assigneeId) ?? null : null,
      }));

    const readiness = raw.allReadiness
      .filter((r) => r.bidId === id)
      .map((r) => ({
        ...r,
        owner: r.ownerId ? memberMap.get(r.ownerId) ?? null : null,
        verifiedBy: r.verifiedById ? memberMap.get(r.verifiedById) ?? null : null,
      }));

    const risks = raw.allRisks
      .filter((r) => r.bidId === id)
      .map((r) => ({
        ...r,
        daysRemaining: daysUntil(r.followUpDate),
        owner: r.ownerId ? memberMap.get(r.ownerId) ?? null : null,
      }));

    const alerts = raw.allAlerts
      .filter((a) => a.bidId === id)
      .map((a) => ({
        ...a,
        owner: a.ownerId ? memberMap.get(a.ownerId) ?? null : null,
      }));

    return NextResponse.json({
      bid,
      tasks,
      readiness,
      risks,
      alerts,
      members: raw.members,
    });
  } catch (err) {
    console.error("GET /api/bids/[id] error:", err);
    return NextResponse.json({ error: "Failed to load bid detail" }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await context.params;
    const id = parsePositiveId(rawId);
    if (!id) {
      return NextResponse.json({ error: "Invalid bid ID" }, { status: 400 });
    }

    const body = await req.json();
    const parsed = updateBidSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const [existing] = await db.select().from(bids).where(eq(bids.id, id));
    if (!existing) {
      return NextResponse.json({ error: "Bid not found" }, { status: 404 });
    }

    const d = parsed.data;
    const nextStart = d.startDate ?? existing.startDate;
    const nextSub = d.submissionDate ?? existing.submissionDate;
    if (nextSub < nextStart) {
      return NextResponse.json(
        { error: "Submission date cannot precede start date." },
        { status: 400 }
      );
    }

    const nextStage = d.stage ?? existing.stage;
    const submittedAt =
      (nextStage === "Submitted" || nextStage === "Won") && !existing.submittedAt
        ? new Date()
        : nextStage !== "Submitted" && nextStage !== "Won" && nextStage !== "Lost"
          ? null
          : existing.submittedAt;

    const [updated] = await db
      .update(bids)
      .set({
        ...(d.code !== undefined ? { code: d.code.toUpperCase() } : {}),
        ...(d.title !== undefined ? { title: d.title } : {}),
        ...(d.client !== undefined ? { client: d.client } : {}),
        ...(d.sector !== undefined ? { sector: d.sector } : {}),
        ...(d.contractValue !== undefined ? { contractValue: d.contractValue } : {}),
        ...(d.currency !== undefined ? { currency: d.currency } : {}),
        ...(d.goNoGo !== undefined ? { goNoGo: d.goNoGo } : {}),
        ...(d.stage !== undefined ? { stage: d.stage } : {}),
        ...(d.priority !== undefined ? { priority: d.priority } : {}),
        ...(d.winProbability !== undefined ? { winProbability: d.winProbability } : {}),
        ...(d.leadId !== undefined ? { leadId: d.leadId } : {}),
        ...(d.startDate !== undefined ? { startDate: d.startDate } : {}),
        ...(d.clarificationDate !== undefined
          ? { clarificationDate: d.clarificationDate || null }
          : {}),
        ...(d.reviewDate !== undefined ? { reviewDate: d.reviewDate || null } : {}),
        ...(d.submissionDate !== undefined ? { submissionDate: d.submissionDate } : {}),
        ...(d.submissionMethod !== undefined ? { submissionMethod: d.submissionMethod } : {}),
        ...(d.portalUrl !== undefined ? { portalUrl: d.portalUrl || null } : {}),
        ...(d.notes !== undefined ? { notes: d.notes } : {}),
        submittedAt,
        updatedAt: new Date(),
      })
      .where(eq(bids.id, id))
      .returning();

    await evaluateDeadlineAlerts("Mutation Trigger", true);

    return NextResponse.json({ bid: updated });
  } catch (err) {
    console.error("PATCH /api/bids/[id] error:", err);
    return NextResponse.json({ error: "Failed to update bid" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await context.params;
    const id = parsePositiveId(rawId);
    if (!id) {
      return NextResponse.json({ error: "Invalid bid ID" }, { status: 400 });
    }

    const [deleted] = await db.delete(bids).where(eq(bids.id, id)).returning();
    if (!deleted) {
      return NextResponse.json({ error: "Bid not found" }, { status: 404 });
    }

    await evaluateDeadlineAlerts("Mutation Trigger", true);
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    console.error("DELETE /api/bids/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete bid" }, { status: 500 });
  }
}
