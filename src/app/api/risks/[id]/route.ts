import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { risksIssues } from "@/db/schema";
import { eq } from "drizzle-orm";
import { parsePositiveId, updateRiskSchema } from "@/lib/validators";
import { evaluateDeadlineAlerts } from "@/lib/alerts-engine";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await context.params;
    const id = parsePositiveId(rawId);
    if (!id) {
      return NextResponse.json({ error: "Invalid risk ID" }, { status: 400 });
    }

    const body = await req.json();
    const parsed = updateRiskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const [existing] = await db.select().from(risksIssues).where(eq(risksIssues.id, id));
    if (!existing) {
      return NextResponse.json({ error: "Risk entry not found" }, { status: 404 });
    }

    const d = parsed.data;
    const nextStatus = d.status ?? existing.status;
    const resolvedAt =
      nextStatus === "Closed" ? existing.resolvedAt ?? new Date() : null;

    const [updated] = await db
      .update(risksIssues)
      .set({
        ...(d.bidId !== undefined ? { bidId: d.bidId } : {}),
        ...(d.type !== undefined ? { type: d.type } : {}),
        ...(d.title !== undefined ? { title: d.title } : {}),
        ...(d.description !== undefined ? { description: d.description } : {}),
        ...(d.severity !== undefined ? { severity: d.severity } : {}),
        ...(d.probability !== undefined ? { probability: d.probability } : {}),
        status: nextStatus,
        ...(d.ownerId !== undefined ? { ownerId: d.ownerId } : {}),
        ...(d.mitigationPlan !== undefined ? { mitigationPlan: d.mitigationPlan } : {}),
        ...(d.followUpDate !== undefined ? { followUpDate: d.followUpDate } : {}),
        resolvedAt,
        updatedAt: new Date(),
      })
      .where(eq(risksIssues.id, id))
      .returning();

    await evaluateDeadlineAlerts("Mutation Trigger", false);

    return NextResponse.json({ risk: updated });
  } catch (err) {
    console.error("PATCH /api/risks/[id] error:", err);
    return NextResponse.json({ error: "Failed to update risk entry" }, { status: 500 });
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
      return NextResponse.json({ error: "Invalid risk ID" }, { status: 400 });
    }

    const [deleted] = await db
      .delete(risksIssues)
      .where(eq(risksIssues.id, id))
      .returning();
    if (!deleted) {
      return NextResponse.json({ error: "Risk entry not found" }, { status: 404 });
    }

    await evaluateDeadlineAlerts("Mutation Trigger", false);
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    console.error("DELETE /api/risks/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete risk entry" }, { status: 500 });
  }
}
