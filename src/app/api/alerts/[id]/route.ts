import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { deadlineAlerts } from "@/db/schema";
import { eq } from "drizzle-orm";
import { parsePositiveId, updateAlertSchema } from "@/lib/validators";
import { offsetDateIso } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await context.params;
    const id = parsePositiveId(rawId);
    if (!id) {
      return NextResponse.json({ error: "Invalid alert ID" }, { status: 400 });
    }

    const body = await req.json();
    const parsed = updateAlertSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const [existing] = await db
      .select()
      .from(deadlineAlerts)
      .where(eq(deadlineAlerts.id, id));
    if (!existing) {
      return NextResponse.json({ error: "Alert not found" }, { status: 404 });
    }

    const d = parsed.data;
    const now = new Date();

    const [updated] = await db
      .update(deadlineAlerts)
      .set({
        status: d.status,
        snoozedUntil:
          d.status === "Snoozed" ? d.snoozedUntil ?? offsetDateIso(1) : null,
        acknowledgedById:
          d.status === "Acknowledged"
            ? d.acknowledgedById ?? existing.acknowledgedById
            : existing.acknowledgedById,
        acknowledgedAt:
          d.status === "Acknowledged" ? now : existing.acknowledgedAt,
        resolvedAt: d.status === "Resolved" ? now : null,
        updatedAt: now,
      })
      .where(eq(deadlineAlerts.id, id))
      .returning();

    return NextResponse.json({ alert: updated });
  } catch (err) {
    console.error("PATCH /api/alerts/[id] error:", err);
    return NextResponse.json({ error: "Failed to update alert" }, { status: 500 });
  }
}
