import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { bids, bidTasks, readinessItems, teamMembers } from "@/db/schema";
import { getEnrichedBids } from "@/lib/data-queries";
import { createBidSchema } from "@/lib/validators";
import { STANDARD_READINESS_TEMPLATE } from "@/lib/constants";
import { evaluateDeadlineAlerts } from "@/lib/alerts-engine";
import { ensureSeeded } from "@/db/seed-data";
import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const search = (searchParams.get("search") ?? "").trim().toLowerCase();
    const stage = searchParams.get("stage") ?? "";
    const status = searchParams.get("status") ?? ""; // active | closed | all
    const leadId = searchParams.get("leadId") ?? "";
    const goNoGo = searchParams.get("goNoGo") ?? "";
    const priority = searchParams.get("priority") ?? "";
    const dueWithin = searchParams.get("dueWithin") ?? "";

    let list = await getEnrichedBids(true);

    if (status === "active") {
      list = list.filter((b) => b.isActive);
    } else if (status === "closed") {
      list = list.filter((b) => !b.isActive);
    }
    if (stage && stage !== "all") {
      list = list.filter((b) => b.stage === stage);
    }
    if (leadId && leadId !== "all") {
      list = list.filter((b) => String(b.leadId) === leadId);
    }
    if (goNoGo && goNoGo !== "all") {
      list = list.filter((b) => b.goNoGo === goNoGo);
    }
    if (priority && priority !== "all") {
      list = list.filter((b) => b.priority === priority);
    }
    if (dueWithin && dueWithin !== "all") {
      const n = Number(dueWithin);
      if (Number.isFinite(n)) {
        list = list.filter((b) => b.isActive && b.daysRemaining <= n);
      }
    }
    if (search) {
      list = list.filter(
        (b) =>
          b.code.toLowerCase().includes(search) ||
          b.title.toLowerCase().includes(search) ||
          b.client.toLowerCase().includes(search) ||
          b.sector.toLowerCase().includes(search)
      );
    }

    return NextResponse.json({ bids: list });
  } catch (err) {
    console.error("GET /api/bids error:", err);
    return NextResponse.json({ error: "Failed to fetch bids" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureSeeded();
    const body = await req.json();
    const parsed = createBidSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (data.submissionDate < data.startDate) {
      return NextResponse.json(
        { error: "Submission date must be on or after start date." },
        { status: 400 }
      );
    }

    const existingBids = await db.select({ code: bids.code }).from(bids);
    const existingCodes = new Set(existingBids.map((b) => b.code.toUpperCase()));

    let code = data.code?.toUpperCase();
    if (!code) {
      const year = new Date().getFullYear();
      let seq = 49;
      for (const c of existingCodes) {
        const match = c.match(/(\d+)$/);
        if (match) seq = Math.max(seq, Number(match[1]) + 1);
      }
      code = `BID-${year}-${String(seq).padStart(3, "0")}`;
    } else if (existingCodes.has(code)) {
      return NextResponse.json(
        { error: `Bid code "${code}" already exists.` },
        { status: 409 }
      );
    }

    const members = await db.select().from(teamMembers);
    const pickByRole = (keyword: string) =>
      members.find((m) => m.role.toLowerCase().includes(keyword.toLowerCase()))?.id ??
      data.leadId ??
      members[0]?.id ??
      null;

    const [created] = await db
      .insert(bids)
      .values({
        code,
        title: data.title,
        client: data.client,
        sector: data.sector,
        contractValue: data.contractValue,
        currency: data.currency,
        goNoGo: data.goNoGo,
        stage: data.stage,
        priority: data.priority,
        winProbability: data.winProbability,
        leadId: data.leadId ?? members[0]?.id ?? null,
        startDate: data.startDate,
        clarificationDate: data.clarificationDate || null,
        reviewDate: data.reviewDate || null,
        submissionDate: data.submissionDate,
        submittedAt:
          data.stage === "Submitted" || data.stage === "Won" ? new Date() : null,
        submissionMethod: data.submissionMethod,
        portalUrl: data.portalUrl || null,
        notes: data.notes || null,
      })
      .returning();

    if (data.autoGenerateChecklist) {
      await db.insert(readinessItems).values(
        STANDARD_READINESS_TEMPLATE.map((tpl, idx) => ({
          bidId: created.id,
          category: tpl.category,
          itemTitle: tpl.itemTitle,
          description: tpl.description,
          isMandatory: tpl.isMandatory,
          status: "Pending",
          isCompleted: false,
          ownerId: pickByRole(tpl.defaultRoleKeyword),
          sortOrder: idx + 1,
        }))
      );
    }

    if (data.autoGenerateStarterTasks) {
      const start = parseISO(data.startDate);
      const end = parseISO(data.submissionDate);
      const span = Math.max(2, differenceInCalendarDays(end, start));
      const dAt = (ratio: number) =>
        format(addDays(start, Math.min(span, Math.max(0, Math.round(span * ratio)))), "yyyy-MM-dd");

      await db.insert(bidTasks).values([
        {
          bidId: created.id,
          assigneeId: pickByRole("Coordinator"),
          title: "RFP Requirements Shred & Compliance Matrix",
          phase: "Qualification",
          status: "Not Started",
          priority: data.priority,
          progress: 0,
          estimatedHours: 6,
          startDate: data.startDate,
          dueDate: dAt(0.25),
        },
        {
          bidId: created.id,
          assigneeId: pickByRole("Architect"),
          title: "Solution Architecture & Technical Approach",
          phase: "Technical",
          status: "Not Started",
          priority: data.priority,
          progress: 0,
          estimatedHours: 12,
          startDate: dAt(0.15),
          dueDate: dAt(0.6),
        },
        {
          bidId: created.id,
          assigneeId: pickByRole("Pricing"),
          title: "Commercial Pricing Model & BOQ Review",
          phase: "Commercial",
          status: "Not Started",
          priority: data.priority,
          progress: 0,
          estimatedHours: 10,
          startDate: dAt(0.25),
          dueDate: dAt(0.75),
        },
        {
          bidId: created.id,
          assigneeId: pickByRole("Legal"),
          title: "Contract Redlines & Compliance Certificates",
          phase: "Legal & Compliance",
          status: "Not Started",
          priority: "Medium",
          progress: 0,
          estimatedHours: 6,
          startDate: dAt(0.3),
          dueDate: dAt(0.8),
        },
        {
          bidId: created.id,
          assigneeId: data.leadId ?? pickByRole("Manager"),
          title: "Final Red Team Sign-Off & Portal Submission",
          phase: "Submission",
          status: "Not Started",
          priority: "Critical",
          progress: 0,
          estimatedHours: 4,
          startDate: dAt(0.8),
          dueDate: data.submissionDate,
        },
      ]);
    }

    await evaluateDeadlineAlerts("Mutation Trigger", true);

    return NextResponse.json({ bid: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/bids error:", err);
    return NextResponse.json({ error: "Failed to create bid" }, { status: 500 });
  }
}
