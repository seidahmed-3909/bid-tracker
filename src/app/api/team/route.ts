import { NextResponse } from "next/server";
import { getAllWorkspaceRaw, getEnrichedTeam } from "@/lib/data-queries";
import { daysUntil } from "@/lib/utils";
import { isBidActive } from "@/lib/constants";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [team, raw] = await Promise.all([
      getEnrichedTeam(true),
      getAllWorkspaceRaw(false),
    ]);

    const bidMap = new Map(raw.allBids.map((b) => [b.id, b]));

    const tasks = raw.allTasks.map((t) => {
      const bid = bidMap.get(t.bidId);
      return {
        id: t.id,
        bidId: t.bidId,
        bidCode: bid?.code ?? "",
        bidTitle: bid?.title ?? "",
        bidActive: bid ? isBidActive(bid.stage, bid.goNoGo) : false,
        assigneeId: t.assigneeId,
        title: t.title,
        phase: t.phase,
        status: t.status,
        priority: t.priority,
        progress: t.progress,
        estimatedHours: t.estimatedHours,
        loggedHours: t.loggedHours,
        dueDate: t.dueDate,
        daysRemaining: daysUntil(t.dueDate),
        lastDailyUpdate: t.lastDailyUpdate,
      };
    });

    return NextResponse.json({ team, tasks });
  } catch (err) {
    console.error("GET /api/team error:", err);
    return NextResponse.json({ error: "Failed to load team performance" }, { status: 500 });
  }
}
