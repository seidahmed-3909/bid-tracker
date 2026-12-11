import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { teamMembers } from "@/db/schema";
import { eq } from "drizzle-orm";
import { parsePositiveId, updateTeamMemberSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await context.params;
    const id = parsePositiveId(rawId);
    if (!id) {
      return NextResponse.json({ error: "Invalid team member ID" }, { status: 400 });
    }

    const body = await req.json();
    const parsed = updateTeamMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const [updated] = await db
      .update(teamMembers)
      .set({
        ...(d.name !== undefined ? { name: d.name } : {}),
        ...(d.role !== undefined ? { role: d.role } : {}),
        ...(d.department !== undefined ? { department: d.department } : {}),
        ...(d.weeklyCapacityHours !== undefined
          ? { weeklyCapacityHours: d.weeklyCapacityHours }
          : {}),
        ...(d.status !== undefined ? { status: d.status } : {}),
        ...(d.dailyStandupNote !== undefined
          ? { dailyStandupNote: d.dailyStandupNote }
          : {}),
        ...(d.markCheckedIn ? { lastDailyCheckinAt: new Date() } : {}),
      })
      .where(eq(teamMembers.id, id))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Team member not found" }, { status: 404 });
    }

    return NextResponse.json({ member: updated });
  } catch (err) {
    console.error("PATCH /api/team/[id] error:", err);
    return NextResponse.json({ error: "Failed to update team member" }, { status: 500 });
  }
}
