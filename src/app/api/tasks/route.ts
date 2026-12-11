import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { bidTasks } from "@/db/schema";
import { getAllWorkspaceRaw } from "@/lib/data-queries";
import { createTaskSchema } from "@/lib/validators";
import { evaluateDeadlineAlerts } from "@/lib/alerts-engine";
import { daysUntil } from "@/lib/utils";
import { isBidActive } from "@/lib/constants";
import { ensureSeeded } from "@/db/seed-data";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const bidId = searchParams.get("bidId") ?? "";
    const assigneeId = searchParams.get("assigneeId") ?? "";
    const status = searchParams.get("status") ?? "";
    const priority = searchParams.get("priority") ?? "";
    const windowFilter = searchParams.get("window") ?? ""; // overdue | today | week | active
    const search = (searchParams.get("search") ?? "").trim().toLowerCase();

    const raw = await getAllWorkspaceRaw(true);
    const bidMap = new Map(raw.allBids.map((b) => [b.id, b]));
    const memberMap = new Map(raw.members.map((m) => [m.id, m]));

    let list = raw.allTasks.map((t) => {
      const bid = bidMap.get(t.bidId);
      const assignee = t.assigneeId ? memberMap.get(t.assigneeId) : undefined;
      const daysRemaining = daysUntil(t.dueDate);
      return {
        ...t,
        daysRemaining,
        bidCode: bid?.code ?? "",
        bidTitle: bid?.title ?? "",
        bidStage: bid?.stage ?? "",
        bidActive: bid ? isBidActive(bid.stage, bid.goNoGo) : false,
        assignee: assignee
          ? {
              id: assignee.id,
              name: assignee.name,
              role: assignee.role,
              avatarUrl: assignee.avatarUrl,
              avatarInitials: assignee.avatarInitials,
              colorHex: assignee.colorHex,
            }
          : null,
        completedAt: t.completedAt ? t.completedAt.toISOString() : null,
        lastUpdatedAt: t.lastUpdatedAt.toISOString(),
        createdAt: t.createdAt.toISOString(),
      };
    });

    if (bidId && bidId !== "all") {
      list = list.filter((t) => String(t.bidId) === bidId);
    }
    if (assigneeId && assigneeId !== "all") {
      list = list.filter((t) => String(t.assigneeId) === assigneeId);
    }
    if (status && status !== "all") {
      list = list.filter((t) => t.status === status);
    }
    if (priority && priority !== "all") {
      list = list.filter((t) => t.priority === priority);
    }
    if (windowFilter === "overdue") {
      list = list.filter((t) => t.status !== "Completed" && t.daysRemaining < 0);
    } else if (windowFilter === "today") {
      list = list.filter((t) => t.status !== "Completed" && t.daysRemaining <= 0);
    } else if (windowFilter === "week") {
      list = list.filter((t) => t.status !== "Completed" && t.daysRemaining <= 7);
    } else if (windowFilter === "active") {
      list = list.filter((t) => t.bidActive);
    }
    if (search) {
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(search) ||
          t.bidCode.toLowerCase().includes(search) ||
          t.bidTitle.toLowerCase().includes(search) ||
          (t.assignee?.name ?? "").toLowerCase().includes(search)
      );
    }

    return NextResponse.json({
      tasks: list,
      bids: raw.allBids.map((b) => ({
        id: b.id,
        code: b.code,
        title: b.title,
        stage: b.stage,
        isActive: isBidActive(b.stage, b.goNoGo),
      })),
      members: raw.members,
    });
  } catch (err) {
    console.error("GET /api/tasks error:", err);
    return NextResponse.json({ error: "Failed to fetch tasks" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureSeeded();
    const body = await req.json();
    const parsed = createTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const progress = d.status === "Completed" ? 100 : d.progress;
    const completedAt = d.status === "Completed" ? new Date() : null;

    const [created] = await db
      .insert(bidTasks)
      .values({
        bidId: d.bidId,
        assigneeId: d.assigneeId ?? null,
        title: d.title,
        phase: d.phase,
        description: d.description ?? null,
        status: d.status,
        priority: d.priority,
        progress,
        estimatedHours: d.estimatedHours,
        loggedHours: d.loggedHours,
        startDate: d.startDate,
        dueDate: d.dueDate,
        completedAt,
        lastDailyUpdate: d.lastDailyUpdate ?? null,
        lastUpdatedAt: new Date(),
      })
      .returning();

    await evaluateDeadlineAlerts("Mutation Trigger", false);

    return NextResponse.json({ task: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/tasks error:", err);
    return NextResponse.json({ error: "Failed to create task" }, { status: 500 });
  }
}
