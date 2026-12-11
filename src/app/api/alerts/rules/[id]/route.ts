import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { alertRules } from "@/db/schema";
import { eq } from "drizzle-orm";
import { parsePositiveId, updateAlertRuleSchema } from "@/lib/validators";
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
      return NextResponse.json({ error: "Invalid alert rule ID" }, { status: 400 });
    }

    const body = await req.json();
    const parsed = updateAlertRuleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const [updated] = await db
      .update(alertRules)
      .set({
        ...(d.thresholdDays !== undefined ? { thresholdDays: d.thresholdDays } : {}),
        ...(d.readinessMinPct !== undefined ? { readinessMinPct: d.readinessMinPct } : {}),
        ...(d.severity !== undefined ? { severity: d.severity } : {}),
        ...(d.isEnabled !== undefined ? { isEnabled: d.isEnabled } : {}),
        ...(d.notifyChannel !== undefined ? { notifyChannel: d.notifyChannel } : {}),
        updatedAt: new Date(),
      })
      .where(eq(alertRules.id, id))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Alert rule not found" }, { status: 404 });
    }

    const scanResult = await evaluateDeadlineAlerts("Mutation Trigger", true);

    return NextResponse.json({ rule: updated, scanResult });
  } catch (err) {
    console.error("PATCH /api/alerts/rules/[id] error:", err);
    return NextResponse.json({ error: "Failed to update alert rule" }, { status: 500 });
  }
}
