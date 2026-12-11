import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { bidTasks } from "@/db/schema";
import { eq } from "drizzle-orm";
import { parsePositiveId, updateTaskSchema } from "@/lib/validators";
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
      return NextResponse.json({ error: "Invalid task ID" }, { status: 400 });
    }

    const body = await req.json();
    const parsed = updateTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const [existing] = await db.select().from(bidTasks).where(eq(bidTasks.id, id));
    if (!existing) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    const d = parsed.data;
    let nextStatus = d.status ?? existing.status;
    let nextProgress = d.progress ?? existing.progress;

    if (d.status === "Completed") {
      nextProgress = 100;
    } else if (d.progress === 100 && d.status === undefined) {
      nextStatus = "Completed";
    } else if (d.progress !== undefined && d.progress > 0 && d.progress < 100 && nextStatus === "Not Started") {
      nextStatus = "In Progress";
    } else if (d.status !== undefined && existing.status === "Completed" && d.progress === undefined) {
      nextProgress = 75;
    }

    const completedAt =
      nextStatus === "Completed" ? existing.completedAt ?? new Date() : null;

    const [updated] = await db
      .update(bidTasks)
      .set({
        ...(d.assigneeId !== undefined ? { assigneeId: d.assigneeId } : {}),
        ...(d.title !== undefined ? { title: d.title } : {}),
        ...(d.phase !== undefined ? { phase: d.phase } : {}),
        ...(d.description !== undefined ? { description: d.description } : {}),
        status: nextStatus,
        ...(d.priority !== undefined ? { priority: d.priority } : {}),
        progress: nextProgress,
        ...(d.estimatedHours !== undefined ? { estimatedHours: d.estimatedHours } : {}),
        ...(d.loggedHours !== undefined ? { loggedHours: d.loggedHours } : {}),
        ...(d.startDate !== undefined ? { startDate: d.startDate } : {}),
        ...(d.dueDate !== undefined ? { dueDate: d.dueDate } : {}),
        ...(d.lastDailyUpdate !== undefined ? { lastDailyUpdate: d.lastDailyUpdate } : {}),
        completedAt,
        lastUpdatedAt: new Date(),
      })
      .where(eq(bidTasks.id, id))
      .returning();

    await evaluateDeadlineAlerts("Mutation Trigger", false);

    return NextResponse.json({ task: updated });
  } catch (err) {
    console.error("PATCH /api/tasks/[id] error:", err);
    return NextResponse.json({ error: "Failed to update task" }, { status: 500 });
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
      return NextResponse.json({ error: "Invalid task ID" }, { status: 400 });
    }

    const [deleted] = await db.delete(bidTasks).where(eq(bidTasks.id, id)).returning();
    if (!deleted) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    await evaluateDeadlineAlerts("Mutation Trigger", false);
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    console.error("DELETE /api/tasks/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete task" }, { status: 500 });
  }
}
