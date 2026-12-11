import { db } from "@/db";
import {
  alertRules,
  alertScanLogs,
  bids,
  bidTasks,
  deadlineAlerts,
  readinessItems,
  risksIssues,
  teamMembers,
} from "@/db/schema";
import { asc, desc } from "drizzle-orm";
import { ensureSeeded } from "@/db/seed-data";
import { ensureDailyAlertScan } from "./alerts-engine";
import { ACTIVE_BID_STAGES, isBidActive } from "./constants";
import { daysUntil, todayIso } from "./utils";
import { format, startOfDay, parseISO, isBefore, isEqual } from "date-fns";

export interface EnrichedBid {
  id: number;
  code: string;
  title: string;
  client: string;
  sector: string;
  contractValue: number;
  currency: string;
  goNoGo: string;
  stage: string;
  priority: string;
  winProbability: number;
  leadId: number | null;
  lead: {
    id: number;
    name: string;
    role: string;
    avatarUrl: string;
    avatarInitials: string;
    colorHex: string;
  } | null;
  startDate: string;
  clarificationDate: string | null;
  reviewDate: string | null;
  submissionDate: string;
  submittedAt: string | null;
  submissionMethod: string;
  portalUrl: string | null;
  notes: string | null;
  isActive: boolean;
  daysRemaining: number;
  taskCount: number;
  completedTaskCount: number;
  overdueTaskCount: number;
  blockedTaskCount: number;
  taskProgressPct: number;
  readinessTotal: number;
  readinessCompleted: number;
  readinessPct: number;
  mandatoryTotal: number;
  mandatoryCompleted: number;
  mandatoryReadinessPct: number;
  isSubmissionReady: boolean;
  openRisksCount: number;
  criticalRisksCount: number;
  activeAlertsCount: number;
  criticalAlertsCount: number;
  updatedAt: string;
}

export interface EnrichedMember {
  id: number;
  name: string;
  role: string;
  department: string;
  email: string;
  avatarUrl: string;
  avatarInitials: string;
  colorHex: string;
  weeklyCapacityHours: number;
  status: string;
  lastDailyCheckinAt: string | null;
  checkedInToday: boolean;
  dailyStandupNote: string | null;
  bidsLedCount: number;
  totalTasksCount: number;
  activeTasksCount: number;
  completedTasksCount: number;
  overdueTasksCount: number;
  blockedTasksCount: number;
  dueTodayCount: number;
  onTimeCompletedCount: number;
  onTimeRatePct: number;
  avgActiveProgressPct: number;
  allocatedActiveHours: number;
  remainingActiveHours: number;
  loggedHoursTotal: number;
  utilizationPct: number;
  openRisksCount: number;
  activeAlertsCount: number;
  readinessVerifiedCount: number;
  readinessPendingCount: number;
}

export async function getAllWorkspaceRaw(runDailyCheck = true) {
  await ensureSeeded();
  if (runDailyCheck) {
    await ensureDailyAlertScan();
  }

  const [members, allBids, allTasks, allReadiness, allRisks, allAlerts, rules, logs] =
    await Promise.all([
      db.select().from(teamMembers).orderBy(asc(teamMembers.id)),
      db.select().from(bids).orderBy(asc(bids.submissionDate), asc(bids.id)),
      db.select().from(bidTasks).orderBy(asc(bidTasks.dueDate), asc(bidTasks.id)),
      db.select().from(readinessItems).orderBy(asc(readinessItems.sortOrder), asc(readinessItems.id)),
      db.select().from(risksIssues).orderBy(asc(risksIssues.followUpDate), asc(risksIssues.id)),
      db.select().from(deadlineAlerts).orderBy(asc(deadlineAlerts.daysRemaining), desc(deadlineAlerts.updatedAt)),
      db.select().from(alertRules).orderBy(asc(alertRules.id)),
      db.select().from(alertScanLogs).orderBy(desc(alertScanLogs.scannedAt)).limit(20),
    ]);

  return {
    members,
    allBids,
    allTasks,
    allReadiness,
    allRisks,
    allAlerts,
    rules,
    logs,
  };
}

export async function getEnrichedBids(runDailyCheck = true): Promise<EnrichedBid[]> {
  const { members, allBids, allTasks, allReadiness, allRisks, allAlerts } =
    await getAllWorkspaceRaw(runDailyCheck);

  const memberMap = new Map(members.map((m) => [m.id, m]));

  return allBids.map((b) => {
    const active = isBidActive(b.stage, b.goNoGo);
    const days = daysUntil(b.submissionDate);
    const bTasks = allTasks.filter((t) => t.bidId === b.id);
    const completedTasks = bTasks.filter((t) => t.status === "Completed");
    const overdueTasks = bTasks.filter(
      (t) => active && t.status !== "Completed" && daysUntil(t.dueDate) < 0
    );
    const blockedTasks = bTasks.filter((t) => t.status === "Blocked");
    const taskProgressPct =
      bTasks.length > 0
        ? Math.round(bTasks.reduce((sum, t) => sum + (t.status === "Completed" ? 100 : t.progress), 0) / bTasks.length)
        : 0;

    const bReadiness = allReadiness.filter(
      (r) => r.bidId === b.id && r.status !== "Not Applicable"
    );
    const doneReadiness = bReadiness.filter((r) => r.isCompleted || r.status === "Verified");
    const readinessPct =
      bReadiness.length > 0 ? Math.round((doneReadiness.length / bReadiness.length) * 100) : 0;

    const mandatoryItems = bReadiness.filter((r) => r.isMandatory);
    const mandatoryDone = mandatoryItems.filter((r) => r.isCompleted || r.status === "Verified");
    const mandatoryReadinessPct =
      mandatoryItems.length > 0
        ? Math.round((mandatoryDone.length / mandatoryItems.length) * 100)
        : 100;

    const bRisks = allRisks.filter((r) => r.bidId === b.id && r.status !== "Closed");
    const criticalRisks = bRisks.filter(
      (r) => r.severity === "Critical" || r.severity === "High" || r.status === "Escalated"
    );

    const bAlerts = allAlerts.filter((a) => a.bidId === b.id && a.status === "Active");
    const criticalAlerts = bAlerts.filter((a) => a.severity === "Critical");

    const lead = b.leadId ? memberMap.get(b.leadId) : undefined;

    return {
      id: b.id,
      code: b.code,
      title: b.title,
      client: b.client,
      sector: b.sector,
      contractValue: b.contractValue,
      currency: b.currency,
      goNoGo: b.goNoGo,
      stage: b.stage,
      priority: b.priority,
      winProbability: b.winProbability,
      leadId: b.leadId,
      lead: lead
        ? {
            id: lead.id,
            name: lead.name,
            role: lead.role,
            avatarUrl: lead.avatarUrl,
            avatarInitials: lead.avatarInitials,
            colorHex: lead.colorHex,
          }
        : null,
      startDate: b.startDate,
      clarificationDate: b.clarificationDate,
      reviewDate: b.reviewDate,
      submissionDate: b.submissionDate,
      submittedAt: b.submittedAt ? b.submittedAt.toISOString() : null,
      submissionMethod: b.submissionMethod,
      portalUrl: b.portalUrl,
      notes: b.notes,
      isActive: active,
      daysRemaining: days,
      taskCount: bTasks.length,
      completedTaskCount: completedTasks.length,
      overdueTaskCount: overdueTasks.length,
      blockedTaskCount: blockedTasks.length,
      taskProgressPct,
      readinessTotal: bReadiness.length,
      readinessCompleted: doneReadiness.length,
      readinessPct,
      mandatoryTotal: mandatoryItems.length,
      mandatoryCompleted: mandatoryDone.length,
      mandatoryReadinessPct,
      isSubmissionReady:
        mandatoryItems.length > 0 &&
        mandatoryDone.length === mandatoryItems.length &&
        blockedTasks.length === 0,
      openRisksCount: bRisks.length,
      criticalRisksCount: criticalRisks.length,
      activeAlertsCount: bAlerts.length,
      criticalAlertsCount: criticalAlerts.length,
      updatedAt: b.updatedAt.toISOString(),
    };
  });
}

export async function getEnrichedTeam(runDailyCheck = false): Promise<EnrichedMember[]> {
  const { members, allBids, allTasks, allReadiness, allRisks, allAlerts } =
    await getAllWorkspaceRaw(runDailyCheck);

  const activeBidIds = new Set(
    allBids.filter((b) => isBidActive(b.stage, b.goNoGo)).map((b) => b.id)
  );
  const today = todayIso();

  return members.map((m) => {
    const mTasks = allTasks.filter((t) => t.assigneeId === m.id);
    const activeTasks = mTasks.filter(
      (t) => t.status !== "Completed" && activeBidIds.has(t.bidId)
    );
    const completedTasks = mTasks.filter((t) => t.status === "Completed");
    const overdueTasks = activeTasks.filter((t) => daysUntil(t.dueDate) < 0);
    const blockedTasks = activeTasks.filter((t) => t.status === "Blocked");
    const dueToday = activeTasks.filter((t) => daysUntil(t.dueDate) === 0);

    let onTimeCount = 0;
    for (const ct of completedTasks) {
      if (!ct.completedAt) {
        onTimeCount++;
      } else {
        const compDay = startOfDay(new Date(ct.completedAt));
        const dueDay = startOfDay(parseISO(ct.dueDate));
        if (isBefore(compDay, dueDay) || isEqual(compDay, dueDay)) {
          onTimeCount++;
        }
      }
    }

    const totalEvaluated = completedTasks.length + overdueTasks.length;
    const onTimeRatePct =
      totalEvaluated > 0 ? Math.round((onTimeCount / totalEvaluated) * 100) : 100;

    // Weekly active allocation (tasks due within next 14 days or currently In Progress/Blocked/In Review)
    const allocatedActiveHours = Number(
      activeTasks
        .reduce((sum, t) => sum + (daysUntil(t.dueDate) <= 21 ? t.estimatedHours : t.estimatedHours * 0.4), 0)
        .toFixed(1)
    );
    const remainingActiveHours = Number(
      activeTasks
        .reduce((sum, t) => sum + Math.max(0, t.estimatedHours * (1 - t.progress / 100)), 0)
        .toFixed(1)
    );
    const loggedHoursTotal = Number(
      mTasks.reduce((sum, t) => sum + t.loggedHours, 0).toFixed(1)
    );
    const utilizationPct =
      m.weeklyCapacityHours > 0
        ? Math.round((allocatedActiveHours / m.weeklyCapacityHours) * 100)
        : 0;

    const avgActiveProgressPct =
      activeTasks.length > 0
        ? Math.round(activeTasks.reduce((s, t) => s + t.progress, 0) / activeTasks.length)
        : 100;

    const checkedInToday = m.lastDailyCheckinAt
      ? format(new Date(m.lastDailyCheckinAt), "yyyy-MM-dd") === today
      : false;

    const bidsLedCount = allBids.filter(
      (b) => b.leadId === m.id && activeBidIds.has(b.id)
    ).length;

    const openRisksCount = allRisks.filter(
      (r) => r.ownerId === m.id && r.status !== "Closed" && activeBidIds.has(r.bidId)
    ).length;

    const activeAlertsCount = allAlerts.filter(
      (a) => a.ownerId === m.id && a.status === "Active"
    ).length;

    const mReadiness = allReadiness.filter(
      (r) => r.ownerId === m.id && activeBidIds.has(r.bidId) && r.status !== "Not Applicable"
    );
    const readinessVerifiedCount = mReadiness.filter((r) => r.isCompleted).length;
    const readinessPendingCount = mReadiness.length - readinessVerifiedCount;

    return {
      id: m.id,
      name: m.name,
      role: m.role,
      department: m.department,
      email: m.email,
      avatarUrl: m.avatarUrl,
      avatarInitials: m.avatarInitials,
      colorHex: m.colorHex,
      weeklyCapacityHours: m.weeklyCapacityHours,
      status: m.status,
      lastDailyCheckinAt: m.lastDailyCheckinAt ? m.lastDailyCheckinAt.toISOString() : null,
      checkedInToday,
      dailyStandupNote: m.dailyStandupNote,
      bidsLedCount,
      totalTasksCount: mTasks.length,
      activeTasksCount: activeTasks.length,
      completedTasksCount: completedTasks.length,
      overdueTasksCount: overdueTasks.length,
      blockedTasksCount: blockedTasks.length,
      dueTodayCount: dueToday.length,
      onTimeCompletedCount: onTimeCount,
      onTimeRatePct,
      avgActiveProgressPct,
      allocatedActiveHours,
      remainingActiveHours,
      loggedHoursTotal,
      utilizationPct,
      openRisksCount,
      activeAlertsCount,
      readinessVerifiedCount,
      readinessPendingCount,
    };
  });
}

export async function getDashboardSummary() {
  const [enrichedBids, team, raw] = await Promise.all([
    getEnrichedBids(true),
    getEnrichedTeam(false),
    getAllWorkspaceRaw(false),
  ]);

  const activeBids = enrichedBids.filter((b) => b.isActive);
  const activeBidIds = new Set(activeBids.map((b) => b.id));
  const bidMap = new Map(enrichedBids.map((b) => [b.id, b]));
  const memberMap = new Map(raw.members.map((m) => [m.id, m]));

  const totalPipelineValue = activeBids.reduce((s, b) => s + b.contractValue, 0);
  const weightedPipelineValue = activeBids.reduce(
    (s, b) => s + (b.contractValue * b.winProbability) / 100,
    0
  );
  const dueWithin7Days = activeBids.filter((b) => b.daysRemaining <= 7).length;
  const dueWithin3Days = activeBids.filter((b) => b.daysRemaining <= 3).length;
  const avgReadinessPct =
    activeBids.length > 0
      ? Math.round(activeBids.reduce((s, b) => s + b.mandatoryReadinessPct, 0) / activeBids.length)
      : 0;
  const readyToSubmitCount = activeBids.filter((b) => b.isSubmissionReady).length;

  const activeTasks = raw.allTasks.filter(
    (t) => activeBidIds.has(t.bidId) && t.status !== "Completed"
  );
  const overdueTasksCount = activeTasks.filter((t) => daysUntil(t.dueDate) < 0).length;
  const dueTodayTasksCount = activeTasks.filter((t) => daysUntil(t.dueDate) === 0).length;
  const blockedTasksCount = activeTasks.filter((t) => t.status === "Blocked").length;

  const openRisks = raw.allRisks.filter(
    (r) => activeBidIds.has(r.bidId) && r.status !== "Closed"
  );
  const criticalRisksCount = openRisks.filter(
    (r) => r.severity === "Critical" || r.severity === "High" || r.status === "Escalated"
  ).length;

  const activeAlerts = raw.allAlerts
    .filter((a) => a.status === "Active")
    .sort((a, b) => {
      const sevOrder: Record<string, number> = { Critical: 0, Warning: 1, Info: 2 };
      const diff = (sevOrder[a.severity] ?? 3) - (sevOrder[b.severity] ?? 3);
      if (diff !== 0) return diff;
      return a.daysRemaining - b.daysRemaining;
    })
    .map((a) => ({
      ...a,
      bidCode: a.bidId ? bidMap.get(a.bidId)?.code ?? null : null,
      bidTitle: a.bidId ? bidMap.get(a.bidId)?.title ?? null : null,
      ownerName: a.ownerId ? memberMap.get(a.ownerId)?.name ?? null : null,
      ownerAvatar: a.ownerId ? memberMap.get(a.ownerId)?.avatarUrl ?? null : null,
      createdAt: a.createdAt.toISOString(),
      updatedAt: a.updatedAt.toISOString(),
      acknowledgedAt: a.acknowledgedAt ? a.acknowledgedAt.toISOString() : null,
      resolvedAt: a.resolvedAt ? a.resolvedAt.toISOString() : null,
    }));

  const criticalAlertsCount = activeAlerts.filter((a) => a.severity === "Critical").length;
  const warningAlertsCount = activeAlerts.filter((a) => a.severity === "Warning").length;

  const avgOnTimeRatePct =
    team.length > 0
      ? Math.round(team.reduce((s, m) => s + m.onTimeRatePct, 0) / team.length)
      : 100;
  const checkedInCount = team.filter((m) => m.checkedInToday).length;

  const stageDistribution = ACTIVE_BID_STAGES.map((stage) => {
    const matching = activeBids.filter((b) => b.stage === stage);
    return {
      stage: stage.replace("Pricing & Commercial", "Pricing").replace("Red Team Review", "Red Team").replace("Final Sign-Off", "Sign-Off"),
      fullStage: stage,
      count: matching.length,
      valueM: Number((matching.reduce((s, b) => s + b.contractValue, 0) / 1_000_000).toFixed(2)),
    };
  });

  const lastScan = raw.logs[0]
    ? {
        ...raw.logs[0],
        scannedAt: raw.logs[0].scannedAt.toISOString(),
      }
    : null;

  return {
    kpis: {
      activeBidsCount: activeBids.length,
      totalBidsCount: enrichedBids.length,
      totalPipelineValue,
      weightedPipelineValue,
      dueWithin7Days,
      dueWithin3Days,
      avgReadinessPct,
      readyToSubmitCount,
      activeTasksCount: activeTasks.length,
      overdueTasksCount,
      dueTodayTasksCount,
      blockedTasksCount,
      openRisksCount: openRisks.length,
      criticalRisksCount,
      activeAlertsCount: activeAlerts.length,
      criticalAlertsCount,
      warningAlertsCount,
      avgOnTimeRatePct,
      teamSize: team.length,
      checkedInCount,
    },
    activeBids,
    allBids: enrichedBids,
    team,
    activeAlerts,
    stageDistribution,
    lastScan,
    upcomingTasks: activeTasks
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 8)
      .map((t) => ({
        ...t,
        daysRemaining: daysUntil(t.dueDate),
        bidCode: bidMap.get(t.bidId)?.code ?? "",
        assigneeName: t.assigneeId ? memberMap.get(t.assigneeId)?.name ?? "Unassigned" : "Unassigned",
        assigneeAvatar: t.assigneeId ? memberMap.get(t.assigneeId)?.avatarUrl ?? null : null,
      })),
  };
}
