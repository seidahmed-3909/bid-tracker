import { NextResponse } from "next/server";
import { getAllWorkspaceRaw, getEnrichedBids } from "@/lib/data-queries";
import { daysUntil } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [enrichedBids, raw] = await Promise.all([
      getEnrichedBids(true),
      getAllWorkspaceRaw(false),
    ]);

    const memberMap = new Map(raw.members.map((m) => [m.id, m]));

    const rows = enrichedBids.map((b) => ({
      ...b,
      tasks: raw.allTasks
        .filter((t) => t.bidId === b.id)
        .map((t) => {
          const assignee = t.assigneeId ? memberMap.get(t.assigneeId) : undefined;
          return {
            id: t.id,
            bidId: t.bidId,
            title: t.title,
            phase: t.phase,
            status: t.status,
            priority: t.priority,
            progress: t.progress,
            startDate: t.startDate,
            dueDate: t.dueDate,
            estimatedHours: t.estimatedHours,
            daysRemaining: daysUntil(t.dueDate),
            assignee: assignee
              ? {
                  id: assignee.id,
                  name: assignee.name,
                  avatarUrl: assignee.avatarUrl,
                  avatarInitials: assignee.avatarInitials,
                  colorHex: assignee.colorHex,
                }
              : null,
          };
        }),
    }));

    return NextResponse.json({
      bids: rows,
      members: raw.members,
    });
  } catch (err) {
    console.error("GET /api/timeline error:", err);
    return NextResponse.json({ error: "Failed to fetch 12-week timeline" }, { status: 500 });
  }
}
