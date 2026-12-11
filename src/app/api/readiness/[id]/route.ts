import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { readinessItems } from "@/db/schema";
import { eq } from "drizzle-orm";
import { parsePositiveId, updateReadinessSchema } from "@/lib/validators";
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
      return NextResponse.json({ error: "Invalid readiness item ID" }, { status: 400 });
    }

    const body = await req.json();
    const parsed = updateReadinessSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const [existing] = await db
      .select()
      .from(readinessItems)
      .where(eq(readinessItems.id, id));
    if (!existing) {
      return NextResponse.json({ error: "Readiness item not found" }, { status: 404 });
    }

    const d = parsed.data;
    let nextStatus = d.status ?? existing.status;
    let nextCompleted = d.isCompleted ?? existing.isCompleted;

    if (d.isCompleted !== undefined && d.status === undefined) {
      nextStatus = d.isCompleted ? "Verified" : "Pending";
    } else if (d.status !== undefined && d.isCompleted === undefined) {
      nextCompleted = d.status === "Verified";
    }

    const nextVerifiedAt =
      nextCompleted ? existing.verifiedAt ?? new Date() : null;
    const nextVerifiedById = nextCompleted
      ? d.verifiedById ?? existing.verifiedById ?? existing.ownerId
      : null;

    const [updated] = await db
      .update(readinessItems)
      .set({
        ...(d.category !== undefined ? { category: d.category } : {}),
        ...(d.itemTitle !== undefined ? { itemTitle: d.itemTitle } : {}),
        ...(d.description !== undefined ? { description: d.description } : {}),
        ...(d.isMandatory !== undefined ? { isMandatory: d.isMandatory } : {}),
        ...(d.ownerId !== undefined ? { ownerId: d.ownerId } : {}),
        ...(d.evidenceNote !== undefined ? { evidenceNote: d.evidenceNote } : {}),
        status: nextStatus,
        isCompleted: nextCompleted,
        verifiedAt: nextVerifiedAt,
        verifiedById: nextVerifiedById,
      })
      .where(eq(readinessItems.id, id))
      .returning();

    await evaluateDeadlineAlerts("Mutation Trigger", false);

    return NextResponse.json({ item: updated });
  } catch (err) {
    console.error("PATCH /api/readiness/[id] error:", err);
    return NextResponse.json({ error: "Failed to update readiness item" }, { status: 500 });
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
      return NextResponse.json({ error: "Invalid readiness item ID" }, { status: 400 });
    }

    const [deleted] = await db
      .delete(readinessItems)
      .where(eq(readinessItems.id, id))
      .returning();
    if (!deleted) {
      return NextResponse.json({ error: "Readiness item not found" }, { status: 404 });
    }

    await evaluateDeadlineAlerts("Mutation Trigger", false);
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    console.error("DELETE /api/readiness/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete readiness item" }, { status: 500 });
  }
}
