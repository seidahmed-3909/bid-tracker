import { db } from "@/db";
import {
  alertRules,
  alertScanLogs,
  bids,
  bidTasks,
  deadlineAlerts,
  readinessItems,
  risksIssues,
} from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { DEFAULT_ALERT_RULES, isBidActive } from "./constants";
import { daysUntil, getSeverityRank, isoDateInAppZone, todayIso } from "./utils";

interface CandidateAlert {
  ruleKey: string;
  dedupeKey: string;
  entityType: string;
  entityId: number;
  bidId: number | null;
  ownerId: number | null;
  severity: "Critical" | "Warning" | "Info";
  title: string;
  message: string;
  dueDate: string;
  daysRemaining: number;
}

export async function ensureDefaultAlertRules() {
  const existing = await db.select().from(alertRules);
  if (existing.length === 0) {
    await db
      .insert(alertRules)
      .values(
        DEFAULT_ALERT_RULES.map((r) => ({
          ruleKey: r.ruleKey,
          name: r.name,
          description: r.description,
          entityType: r.entityType,
          thresholdDays: r.thresholdDays,
          readinessMinPct: r.readinessMinPct,
          severity: r.severity,
          isEnabled: r.isEnabled,
          notifyChannel: r.notifyChannel,
        }))
      )
      .onConflictDoNothing();
    return db.select().from(alertRules);
  }
  return existing;
}

export async function evaluateDeadlineAlerts(
  triggerSource: "Automatic Daily Sync" | "Manual Scan" | "Mutation Trigger" | "System Seed" = "Manual Scan",
  recordLog = true
) {
  const rules = await ensureDefaultAlertRules();
  const ruleMap = new Map(rules.map((r) => [r.ruleKey, r]));

  const [allBids, allTasks, allReadiness, allRisks, existingAlerts] = await Promise.all([
    db.select().from(bids),
    db.select().from(bidTasks),
    db.select().from(readinessItems),
    db.select().from(risksIssues),
    db.select().from(deadlineAlerts),
  ]);

  const activeBids = allBids.filter((b) => isBidActive(b.stage, b.goNoGo));
  const activeBidMap = new Map(activeBids.map((b) => [b.id, b]));
  const today = todayIso();

  // Group readiness by bidId
  const readinessByBid = new Map<number, typeof allReadiness>();
  for (const item of allReadiness) {
    const list = readinessByBid.get(item.bidId) ?? [];
    list.push(item);
    readinessByBid.set(item.bidId, list);
  }

  const candidates = new Map<string, CandidateAlert>();

  const bidCriticalRule = ruleMap.get("bid_critical");
  const bidWarningRule = ruleMap.get("bid_warning");
  const bidNoticeRule = ruleMap.get("bid_notice");
  const readinessGapRule = ruleMap.get("readiness_gap");
  const clarificationRule = ruleMap.get("clarification_due");
  const taskOverdueRule = ruleMap.get("task_overdue_critical");
  const taskDueSoonRule = ruleMap.get("task_due_soon");
  const riskFollowUpRule = ruleMap.get("risk_followup_due");

  // 1. Evaluate Bid Submission, Readiness Gap & Clarification Deadlines
  for (const bid of activeBids) {
    const days = daysUntil(bid.submissionDate);

    // Bid Submission deadline (highest matching severity wins, single dedupeKey per bid)
    if (bidCriticalRule?.isEnabled && days <= bidCriticalRule.thresholdDays) {
      candidates.set(`bid_submission:${bid.id}`, {
        ruleKey: "bid_critical",
        dedupeKey: `bid_submission:${bid.id}`,
        entityType: "Bid",
        entityId: bid.id,
        bidId: bid.id,
        ownerId: bid.leadId,
        severity: "Critical",
        title:
          days < 0
            ? `${bid.code} submission is ${Math.abs(days)}d OVERDUE`
            : days === 0
              ? `${bid.code} submission is DUE TODAY`
              : `${bid.code} submission due in ${days}d`,
        message: `"${bid.title}" (${bid.client}) is in ${bid.stage} with submission deadline ${bid.submissionDate}. Immediate daily tracking required.`,
        dueDate: bid.submissionDate,
        daysRemaining: days,
      });
    } else if (bidWarningRule?.isEnabled && days <= bidWarningRule.thresholdDays) {
      candidates.set(`bid_submission:${bid.id}`, {
        ruleKey: "bid_warning",
        dedupeKey: `bid_submission:${bid.id}`,
        entityType: "Bid",
        entityId: bid.id,
        bidId: bid.id,
        ownerId: bid.leadId,
        severity: "Warning",
        title: `${bid.code} submission due in ${days}d`,
        message: `"${bid.title}" (${bid.client}) enters the ${bidWarningRule.thresholdDays}-day warning window. Current stage: ${bid.stage}.`,
        dueDate: bid.submissionDate,
        daysRemaining: days,
      });
    } else if (bidNoticeRule?.isEnabled && days <= bidNoticeRule.thresholdDays) {
      candidates.set(`bid_submission:${bid.id}`, {
        ruleKey: "bid_notice",
        dedupeKey: `bid_submission:${bid.id}`,
        entityType: "Bid",
        entityId: bid.id,
        bidId: bid.id,
        ownerId: bid.leadId,
        severity: "Info",
        title: `${bid.code} enters 2-week deadline horizon (${days}d)`,
        message: `"${bid.title}" (${bid.client}) is due on ${bid.submissionDate}. Confirm Red Team and pricing milestones.`,
        dueDate: bid.submissionDate,
        daysRemaining: days,
      });
    }

    // Readiness gap check
    if (readinessGapRule?.isEnabled && days <= readinessGapRule.thresholdDays) {
      const items = (readinessByBid.get(bid.id) ?? []).filter(
        (i) => i.isMandatory && i.status !== "Not Applicable"
      );
      if (items.length > 0) {
        const doneCount = items.filter((i) => i.isCompleted || i.status === "Verified").length;
        const pct = Math.round((doneCount / items.length) * 100);
        const minPct = readinessGapRule.readinessMinPct ?? 80;
        if (pct < minPct) {
          candidates.set(`readiness_gap:${bid.id}`, {
            ruleKey: "readiness_gap",
            dedupeKey: `readiness_gap:${bid.id}`,
            entityType: "Readiness",
            entityId: bid.id,
            bidId: bid.id,
            ownerId: bid.leadId,
            severity: "Critical",
            title: `${bid.code} readiness at ${pct}% (target ≥${minPct}%)`,
            message: `${items.length - doneCount} mandatory checklist items remain unverified with ${days < 0 ? `${Math.abs(days)}d overdue` : `${days}d remaining`}.`,
            dueDate: bid.submissionDate,
            daysRemaining: days,
          });
        }
      }
    }

    // Clarification cutoff check (only when not far past submission)
    if (clarificationRule?.isEnabled && bid.clarificationDate) {
      const cDays = daysUntil(bid.clarificationDate);
      if (cDays >= 0 && cDays <= clarificationRule.thresholdDays) {
        candidates.set(`clarification:${bid.id}`, {
          ruleKey: "clarification_due",
          dedupeKey: `clarification:${bid.id}`,
          entityType: "Clarification",
          entityId: bid.id,
          bidId: bid.id,
          ownerId: bid.leadId,
          severity: cDays === 0 ? "Critical" : "Warning",
          title:
            cDays === 0
              ? `${bid.code} Q&A clarification cutoff is TODAY`
              : `${bid.code} Q&A clarification cutoff in ${cDays}d`,
          message: `Submit remaining client RFP clarification questions for "${bid.title}" before ${bid.clarificationDate}.`,
          dueDate: bid.clarificationDate,
          daysRemaining: cDays,
        });
      }
    }
  }

  // 2. Evaluate Individual Tasks on Active Bids
  const openTasks = allTasks.filter(
    (t) => t.status !== "Completed" && activeBidMap.has(t.bidId)
  );
  for (const task of openTasks) {
    const bid = activeBidMap.get(task.bidId)!;
    const days = daysUntil(task.dueDate);

    if (taskOverdueRule?.isEnabled && days < 0) {
      candidates.set(`task_deadline:${task.id}`, {
        ruleKey: "task_overdue_critical",
        dedupeKey: `task_deadline:${task.id}`,
        entityType: "Task",
        entityId: task.id,
        bidId: bid.id,
        ownerId: task.assigneeId,
        severity: "Critical",
        title: `Overdue Task (${Math.abs(days)}d): ${task.title}`,
        message: `${bid.code} · ${task.phase} task is ${task.progress}% complete (${task.status}), due ${task.dueDate}.`,
        dueDate: task.dueDate,
        daysRemaining: days,
      });
    } else if (taskDueSoonRule?.isEnabled && days >= 0 && days <= taskDueSoonRule.thresholdDays) {
      candidates.set(`task_deadline:${task.id}`, {
        ruleKey: "task_due_soon",
        dedupeKey: `task_deadline:${task.id}`,
        entityType: "Task",
        entityId: task.id,
        bidId: bid.id,
        ownerId: task.assigneeId,
        severity: task.status === "Blocked" ? "Critical" : "Warning",
        title:
          days === 0
            ? `Task Due Today: ${task.title}`
            : `Task Due in ${days}d: ${task.title}`,
        message: `${bid.code} · ${task.phase} task is ${task.progress}% complete (${task.status}).`,
        dueDate: task.dueDate,
        daysRemaining: days,
      });
    }
  }

  // 3. Evaluate Open Issues, Risks & Follow-Ups on Active Bids
  const openRisks = allRisks.filter(
    (r) => r.status !== "Closed" && activeBidMap.has(r.bidId)
  );
  for (const risk of openRisks) {
    const bid = activeBidMap.get(risk.bidId)!;
    const days = daysUntil(risk.followUpDate);
    if (riskFollowUpRule?.isEnabled && days <= riskFollowUpRule.thresholdDays) {
      const isCrit =
        (days < 0 && (risk.severity === "Critical" || risk.severity === "High")) ||
        risk.status === "Escalated";
      candidates.set(`risk_followup:${risk.id}`, {
        ruleKey: "risk_followup_due",
        dedupeKey: `risk_followup:${risk.id}`,
        entityType: "Risk",
        entityId: risk.id,
        bidId: bid.id,
        ownerId: risk.ownerId,
        severity: isCrit ? "Critical" : "Warning",
        title:
          days < 0
            ? `${risk.code} ${risk.type} follow-up ${Math.abs(days)}d overdue`
            : days === 0
              ? `${risk.code} ${risk.type} follow-up due today`
              : `${risk.code} ${risk.type} follow-up due in ${days}d`,
        message: `${bid.code} · [${risk.severity}] ${risk.title} (${risk.status}).`,
        dueDate: risk.followUpDate,
        daysRemaining: days,
      });
    }
  }

  const existingByKey = new Map(existingAlerts.map((a) => [a.dedupeKey, a]));
  let alertsCreated = 0;
  let alertsUpdated = 0;
  let alertsResolved = 0;
  const now = new Date();

  // Upsert candidates
  for (const [key, cand] of candidates.entries()) {
    const existing = existingByKey.get(key);
    if (!existing) {
      // Two scans can overlap (several requests on first load, or several
      // server instances). The unique dedupe key decides the winner; the
      // loser skips instead of failing the whole request.
      const inserted = await db
        .insert(deadlineAlerts)
        .values({
          ruleKey: cand.ruleKey,
          dedupeKey: cand.dedupeKey,
          entityType: cand.entityType,
          entityId: cand.entityId,
          bidId: cand.bidId,
          ownerId: cand.ownerId,
          severity: cand.severity,
          title: cand.title,
          message: cand.message,
          dueDate: cand.dueDate,
          daysRemaining: cand.daysRemaining,
          status: "Active",
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing({ target: deadlineAlerts.dedupeKey })
        .returning({ id: deadlineAlerts.id });
      alertsCreated += inserted.length;
    } else {
      let nextStatus = existing.status;
      let nextSnoozedUntil = existing.snoozedUntil;
      let nextResolvedAt = existing.resolvedAt;

      const escalated = getSeverityRank(cand.severity) > getSeverityRank(existing.severity);

      if (existing.status === "Resolved") {
        nextStatus = "Active";
        nextResolvedAt = null;
        nextSnoozedUntil = null;
      } else if (existing.status === "Snoozed") {
        if (!existing.snoozedUntil || existing.snoozedUntil <= today || escalated) {
          nextStatus = "Active";
          nextSnoozedUntil = null;
        }
      } else if (existing.status === "Acknowledged" && escalated) {
        nextStatus = "Active";
      }

      const changed =
        existing.ruleKey !== cand.ruleKey ||
        existing.severity !== cand.severity ||
        existing.title !== cand.title ||
        existing.message !== cand.message ||
        existing.dueDate !== cand.dueDate ||
        existing.daysRemaining !== cand.daysRemaining ||
        existing.ownerId !== cand.ownerId ||
        existing.status !== nextStatus ||
        existing.snoozedUntil !== nextSnoozedUntil;

      if (changed) {
        await db
          .update(deadlineAlerts)
          .set({
            ruleKey: cand.ruleKey,
            severity: cand.severity,
            title: cand.title,
            message: cand.message,
            dueDate: cand.dueDate,
            daysRemaining: cand.daysRemaining,
            ownerId: cand.ownerId,
            status: nextStatus,
            snoozedUntil: nextSnoozedUntil,
            resolvedAt: nextResolvedAt,
            updatedAt: now,
          })
          .where(eq(deadlineAlerts.id, existing.id));
        alertsUpdated++;
      }
    }
  }

  // Auto-resolve stale alerts no longer triggered
  for (const existing of existingAlerts) {
    if (!candidates.has(existing.dedupeKey) && existing.status !== "Resolved") {
      await db
        .update(deadlineAlerts)
        .set({
          status: "Resolved",
          resolvedAt: now,
          updatedAt: now,
        })
        .where(eq(deadlineAlerts.id, existing.id));
      alertsResolved++;
    }
  }

  const finalAlerts = await db.select().from(deadlineAlerts);
  const activeAlerts = finalAlerts.filter((a) => a.status === "Active");
  const criticalTotal = activeAlerts.filter((a) => a.severity === "Critical").length;

  let logRecord = null;
  if (recordLog || alertsCreated > 0 || alertsUpdated > 0 || alertsResolved > 0) {
    const [inserted] = await db
      .insert(alertScanLogs)
      .values({
        triggerSource,
        bidsScanned: activeBids.length,
        tasksScanned: openTasks.length,
        risksScanned: openRisks.length,
        alertsCreated,
        alertsUpdated,
        alertsResolved,
        activeTotal: activeAlerts.length,
        criticalTotal,
        scannedAt: now,
      })
      .returning();
    logRecord = inserted;
  }

  return {
    bidsScanned: activeBids.length,
    tasksScanned: openTasks.length,
    risksScanned: openRisks.length,
    alertsCreated,
    alertsUpdated,
    alertsResolved,
    activeTotal: activeAlerts.length,
    criticalTotal,
    log: logRecord,
  };
}

let dailyScanInFlight: Promise<void> | null = null;

export async function ensureDailyAlertScan(): Promise<void> {
  // Requests arriving together on this server share one scan.
  if (dailyScanInFlight) return dailyScanInFlight;
  dailyScanInFlight = runDailyAlertScanIfDue().finally(() => {
    dailyScanInFlight = null;
  });
  return dailyScanInFlight;
}

async function runDailyAlertScanIfDue(): Promise<void> {
  const [latest] = await db
    .select()
    .from(alertScanLogs)
    .orderBy(desc(alertScanLogs.scannedAt))
    .limit(1);

  const today = todayIso();
  const latestDay = latest ? isoDateInAppZone(latest.scannedAt) : null;

  if (!latest || latestDay !== today) {
    await evaluateDeadlineAlerts("Automatic Daily Sync", true);
  }
}
