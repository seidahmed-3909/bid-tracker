"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FolderKanban,
  GanttChart,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import {
  Avatar,
  Card,
  CountdownBadge,
  PageSkeleton,
  ProgressBar,
  StageBadge,
  TaskStatusBadge,
} from "@/components/ui";
import { useWorkspace, type AlertItem } from "@/components/WorkspaceProvider";
import type { EnrichedBid, EnrichedMember } from "@/lib/data-queries";
import {
  cn,
  formatCompactDate,
  formatCountdownLabel,
  formatCurrency,
  formatDateTime,
  offsetDateIso,
} from "@/lib/utils";
import { STAGE_COLORS } from "@/lib/constants";

interface DashboardData {
  kpis: {
    activeBidsCount: number;
    totalBidsCount: number;
    totalPipelineValue: number;
    weightedPipelineValue: number;
    dueWithin7Days: number;
    dueWithin3Days: number;
    avgReadinessPct: number;
    readyToSubmitCount: number;
    activeTasksCount: number;
    overdueTasksCount: number;
    dueTodayTasksCount: number;
    blockedTasksCount: number;
    openRisksCount: number;
    criticalRisksCount: number;
    activeAlertsCount: number;
    criticalAlertsCount: number;
    warningAlertsCount: number;
    avgOnTimeRatePct: number;
    teamSize: number;
    checkedInCount: number;
  };
  activeBids: EnrichedBid[];
  team: EnrichedMember[];
  activeAlerts: AlertItem[];
  stageDistribution: {
    stage: string;
    fullStage: string;
    count: number;
    valueM: number;
  }[];
  lastScan: {
    scannedAt: string;
    triggerSource: string;
    bidsScanned: number;
    tasksScanned: number;
    activeTotal: number;
  } | null;
  upcomingTasks: {
    id: number;
    bidId: number;
    bidCode: string;
    title: string;
    phase: string;
    status: string;
    priority: string;
    progress: number;
    dueDate: string;
    daysRemaining: number;
    assigneeName: string;
    assigneeAvatar: string | null;
  }[];
}

export default function ManagementDashboardPage() {
  const { refreshVersion, bumpRefresh, runAlertScan, scanning, activeUser, notify, setAlertsDrawerOpen } =
    useWorkspace();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAlertId, setBusyAlertId] = useState<number | null>(null);
  const [busyTaskId, setBusyTaskId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/dashboard", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((json: DashboardData) => {
        if (!cancelled) setData(json);
      })
      .catch(() => {
        if (!cancelled) notify("Failed to load management dashboard metrics.", "error");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [notify, refreshVersion]);

  async function handleAckAlert(id: number, status: "Acknowledged" | "Snoozed") {
    setBusyAlertId(id);
    try {
      const res = await fetch(`/api/alerts/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          acknowledgedById: activeUser?.id ?? null,
          ...(status === "Snoozed" ? { snoozedUntil: offsetDateIso(1) } : {}),
        }),
      });
      if (!res.ok) throw new Error();
      notify(status === "Acknowledged" ? "Alert acknowledged." : "Alert snoozed for 1 day.");
      bumpRefresh();
    } catch {
      notify("Failed to update alert.", "error");
    } finally {
      setBusyAlertId(null);
    }
  }

  async function handleQuickCompleteTask(taskId: number) {
    setBusyTaskId(taskId);
    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "Completed", progress: 100 }),
      });
      if (!res.ok) throw new Error();
      notify("Task marked Completed — deadline alerts updated.");
      bumpRefresh();
    } catch {
      notify("Failed to update task.", "error");
    } finally {
      setBusyTaskId(null);
    }
  }

  if (loading || !data) {
    return <PageSkeleton />;
  }

  const { kpis, activeBids, team, activeAlerts, stageDistribution, lastScan, upcomingTasks } = data;

  return (
    <div className="space-y-5">
      {/* Live Automated Alert Status Banner */}
      {kpis.criticalAlertsCount > 0 ? (
        <div className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50/80 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-600 text-white">
              <AlertTriangle className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs font-semibold text-rose-950">
                {kpis.criticalAlertsCount} Critical Automatic Deadline Alert
                {kpis.criticalAlertsCount === 1 ? "" : "s"} Requiring Daily Action
              </p>
              <p className="text-[11px] text-rose-800/90 mt-0.5">
                {kpis.dueWithin3Days} bid{kpis.dueWithin3Days === 1 ? "" : "s"} due within 72h ·{" "}
                {kpis.overdueTasksCount} overdue task{kpis.overdueTasksCount === 1 ? "" : "s"} ·{" "}
                Last auto-scan: {formatDateTime(lastScan?.scannedAt)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => void runAlertScan()}
              disabled={scanning}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-100/60"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", scanning && "animate-spin")} />
              Re-scan Now
            </button>
            <button
              onClick={() => setAlertsDrawerOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
            >
              Review Alerts
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs text-emerald-900">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span className="font-medium">
              Zero critical deadline escalations · Last automated daily scan{" "}
              {formatDateTime(lastScan?.scannedAt)}
            </span>
          </div>
          <Link href="/alerts" className="font-semibold text-emerald-800 hover:underline">
            Manage Rules →
          </Link>
        </div>
      )}

      {/* 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Active Bids Pipeline</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <FolderKanban className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
              {kpis.activeBidsCount}
            </span>
            <span className="text-xs font-semibold text-blue-700 font-mono tabular-nums">
              {formatCurrency(kpis.totalPipelineValue, true)} total
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
            Weighted value {formatCurrency(kpis.weightedPipelineValue, true)} · {kpis.totalBidsCount} tracked
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Deadlines (Next 7 Days)</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
              <BellRing className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
              {kpis.dueWithin7Days}
            </span>
            <span className="inline-flex items-center rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[11px] font-medium text-rose-700 tabular-nums">
              {kpis.dueWithin3Days} due ≤ 3d
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
            {kpis.activeAlertsCount} active alerts ({kpis.criticalAlertsCount} critical,{" "}
            {kpis.warningAlertsCount} warning)
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Avg Mandatory Readiness</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <ClipboardCheck className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
              {kpis.avgReadinessPct}%
            </span>
            <span className="text-xs font-medium text-emerald-700 tabular-nums">
              {kpis.readyToSubmitCount} gate-ready
            </span>
          </div>
          <div className="mt-2">
            <ProgressBar value={kpis.avgReadinessPct} showLabel={false} size="xs" />
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Team On-Time & Risks</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <ShieldAlert className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
              {kpis.avgOnTimeRatePct}%
            </span>
            <span className="text-xs font-medium text-slate-600 tabular-nums">
              {kpis.checkedInCount}/{kpis.teamSize} daily check-in
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
            {kpis.openRisksCount} open risks ({kpis.criticalRisksCount} high/critical) ·{" "}
            {kpis.overdueTasksCount} overdue
          </p>
        </Card>
      </div>

      {/* Main Split: Active Bids Countdown (65%) & Live Deadline Alert Feed (35%) */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Card className="xl:col-span-8 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Active Bid Participation & Deadline Countdown
              </h2>
              <p className="text-[11px] text-slate-500">
                Sorted by nearest submission deadline · click any bid to open its workspace
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Link
                href="/timeline"
                className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-blue-600"
              >
                <GanttChart className="h-3.5 w-3.5" />
                12W Gantt
              </Link>
              <Link
                href="/bids"
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                Master Tracker
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-2.5 pl-5 pr-3">Bid / Client</th>
                  <th className="px-3 py-2.5">Deadline</th>
                  <th className="px-3 py-2.5">Stage</th>
                  <th className="px-3 py-2.5 w-24">Readiness</th>
                  <th className="py-2.5 pl-3 pr-5">Lead</th>
                  <th className="hidden py-2.5 pl-3 pr-5 text-right 2xl:table-cell">Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeBids.map((bid) => (
                  <tr
                    key={bid.id}
                    className="hover:bg-slate-50/80 transition-colors group"
                  >
                    <td className="py-3 pl-5 pr-3 max-w-[210px]">
                      <Link href={`/bids/${bid.id}`} className="block">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-semibold text-blue-700 group-hover:underline">
                            {bid.code}
                          </span>
                          {bid.criticalAlertsCount > 0 && (
                            <span
                              className="h-1.5 w-1.5 rounded-full bg-rose-500"
                              title="Has critical deadline alert"
                            />
                          )}
                        </div>
                        <div className="truncate font-medium text-slate-900 mt-0.5">
                          {bid.title}
                        </div>
                        <div className="truncate text-[11px] text-slate-500">
                          {bid.client}
                        </div>
                      </Link>
                    </td>
                    {/* Deadline sits next to the bid so it is never the column pushed off-screen. */}
                    <td className="px-3 py-3 whitespace-nowrap">
                      <div className="flex flex-col items-start gap-0.5">
                        <CountdownBadge days={bid.daysRemaining} />
                        <span className="text-[10px] text-slate-400 font-mono">
                          {formatCompactDate(bid.submissionDate)}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <StageBadge stage={bid.stage} />
                    </td>
                    <td className="px-3 py-3">
                      <ProgressBar
                        value={bid.mandatoryReadinessPct}
                        size="xs"
                        tone={
                          bid.daysRemaining <= 5 && bid.mandatoryReadinessPct < 80
                            ? "rose"
                            : "auto"
                        }
                      />
                    </td>
                    <td className="py-3 pl-3 pr-5 whitespace-nowrap">
                      {bid.lead ? (
                        <div className="flex items-center gap-2" title={bid.lead.name}>
                          <Avatar
                            src={bid.lead.avatarUrl}
                            name={bid.lead.name}
                            size="xs"
                          />
                          <span className="text-slate-700 font-medium">
                            {bid.lead.name.split(" ")[0]}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="hidden py-3 pl-3 pr-5 text-right font-mono font-medium text-slate-800 tabular-nums whitespace-nowrap 2xl:table-cell">
                      {formatCurrency(bid.contractValue, true)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Live Automated Deadline Alert Feed */}
        <Card className="xl:col-span-4 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Automatic Deadline Alerts
              </h2>
              <p className="text-[11px] text-slate-500">
                {kpis.activeAlertsCount} active · auto-updated on every change
              </p>
            </div>
            <Link
              href="/alerts"
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 whitespace-nowrap"
            >
              All Alerts →
            </Link>
          </div>
          <div className="flex-1 divide-y divide-slate-100 overflow-y-auto max-h-[470px]">
            {activeAlerts.length === 0 ? (
              <div className="p-8 text-center">
                <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500 mb-2" />
                <p className="text-xs font-semibold text-slate-800">All alerts cleared</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  No active threshold breaches detected.
                </p>
              </div>
            ) : (
              activeAlerts.slice(0, 7).map((alert) => {
                const isCrit = alert.severity === "Critical";
                const isWarn = alert.severity === "Warning";
                return (
                  <div key={alert.id} className="px-4 py-3 hover:bg-slate-50/70 transition-colors">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                          isCrit
                            ? "bg-rose-50 text-rose-700 border border-rose-200"
                            : isWarn
                              ? "bg-amber-50 text-amber-700 border border-amber-200"
                              : "bg-blue-50 text-blue-700 border border-blue-200"
                        )}
                      >
                        {alert.severity} · {alert.entityType}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                        {formatCountdownLabel(alert.daysRemaining)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-semibold text-slate-900 leading-snug">
                      {alert.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-2">
                      {alert.message}
                    </p>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-[11px] text-slate-500 truncate">
                        {alert.ownerName ?? "Bid Team"}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          disabled={busyAlertId === alert.id}
                          onClick={() => void handleAckAlert(alert.id, "Snoozed")}
                          className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-100"
                        >
                          Snooze 1d
                        </button>
                        <button
                          disabled={busyAlertId === alert.id}
                          onClick={() => void handleAckAlert(alert.id, "Acknowledged")}
                          className="inline-flex items-center gap-0.5 rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-700 hover:border-blue-300 hover:text-blue-700"
                        >
                          <Check className="h-2.5 w-2.5" />
                          Ack
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Card>
      </div>

      {/* Analytics Row: Pipeline by Stage Chart + 6-Member Daily Monitoring */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-5 p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Pipeline Value by Stage ($M)
              </h2>
              <p className="text-[11px] text-slate-500">
                Distribution of {kpis.activeBidsCount} active bids across proposal lifecycle
              </p>
            </div>
            <TrendingUp className="h-4 w-4 text-slate-400" />
          </div>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stageDistribution}
                margin={{ top: 8, right: 10, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="stage"
                  tick={{ fontSize: 11, fill: "#475569" }}
                  axisLine={{ stroke: "#E2E8F0" }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `$${v}M`}
                />
                <Tooltip
                  cursor={{ fill: "#F8FAFC" }}
                  contentStyle={{
                    borderRadius: "10px",
                    border: "1px solid #E2E8F0",
                    fontSize: "12px",
                    boxShadow: "0 4px 12px rgba(15,23,42,0.08)",
                  }}
                  formatter={(value, _name, item) => [
                    `$${Number(value).toFixed(2)}M (${item?.payload?.count ?? 0} bids)`,
                    "Pipeline Value",
                  ]}
                />
                <Bar dataKey="valueM" radius={[6, 6, 0, 0]} maxBarSize={44}>
                  {stageDistribution.map((entry) => (
                    <Cell
                      key={entry.fullStage}
                      fill={STAGE_COLORS[entry.fullStage]?.bar ?? "#2563EB"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-7 overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Daily Team Monitoring Snapshot ({team.length} Members)
              </h2>
              <p className="text-[11px] text-slate-500">
                {kpis.checkedInCount} of {team.length} checked in today · live task load & utilization
              </p>
            </div>
            <Link
              href="/team"
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 whitespace-nowrap"
            >
              Performance →
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {team.map((member) => (
              <div
                key={member.id}
                className="flex flex-col gap-2 px-5 py-2.5 sm:flex-row sm:items-center sm:justify-between hover:bg-slate-50/70"
              >
                <div className="flex items-center gap-3 min-w-0 sm:w-56">
                  <div className="relative">
                    <Avatar src={member.avatarUrl} name={member.name} size="sm" />
                    <span
                      className={cn(
                        "absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white",
                        member.checkedInToday ? "bg-emerald-500" : "bg-amber-400"
                      )}
                      title={member.checkedInToday ? "Daily check-in complete" : "Check-in pending"}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-slate-900">
                      {member.name}
                    </div>
                    <div className="truncate text-[11px] text-slate-500">{member.role}</div>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-[11px] tabular-nums">
                  <span className="text-slate-600 w-16">
                    <strong className="text-slate-900">{member.activeTasksCount}</strong> active
                  </span>
                  {member.overdueTasksCount > 0 ? (
                    <span className="rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 font-medium text-rose-700 w-20 text-center">
                      {member.overdueTasksCount} overdue
                    </span>
                  ) : (
                    <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-medium text-emerald-700 w-20 text-center">
                      {member.onTimeRatePct}% on-time
                    </span>
                  )}
                </div>

                <div className="sm:w-36">
                  <div className="flex justify-between text-[10px] text-slate-500 mb-0.5 tabular-nums">
                    <span>{member.allocatedActiveHours}h / {member.weeklyCapacityHours}h</span>
                    <span className={member.utilizationPct > 100 ? "text-rose-600 font-semibold" : ""}>
                      {member.utilizationPct}%
                    </span>
                  </div>
                  <ProgressBar
                    value={Math.min(100, member.utilizationPct)}
                    showLabel={false}
                    size="xs"
                    tone={
                      member.utilizationPct > 95
                        ? "rose"
                        : member.utilizationPct > 80
                          ? "amber"
                          : "blue"
                    }
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Daily Priority Tasks Due Soon */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-slate-500" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Today&apos;s Priority Tasks & Immediate Follow-Ups
              </h2>
              <p className="text-[11px] text-slate-500">
                {kpis.overdueTasksCount} overdue · {kpis.dueTodayTasksCount} due today ·{" "}
                {kpis.blockedTasksCount} blocked across active bids
              </p>
            </div>
          </div>
          <Link
            href="/tasks"
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
          >
            All Tasks
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="py-2 pl-5 pr-2 w-10">Done</th>
                <th className="px-3 py-2">Task</th>
                <th className="px-3 py-2">Bid</th>
                <th className="px-3 py-2">Assignee</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2 w-32">Progress</th>
                <th className="py-2 pl-3 pr-5 text-right">Due</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {upcomingTasks.slice(0, 6).map((t) => (
                <tr key={t.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 pl-5 pr-2">
                    <button
                      type="button"
                      disabled={busyTaskId === t.id}
                      onClick={() => void handleQuickCompleteTask(t.id)}
                      title="Mark task completed"
                      className="flex h-5 w-5 items-center justify-center rounded border border-slate-300 text-transparent hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-600 transition-colors"
                    >
                      <Check className="h-3 w-3" />
                    </button>
                  </td>
                  <td className="px-3 py-2.5 font-medium text-slate-900 max-w-xs truncate">
                    {t.title}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px] text-blue-700 whitespace-nowrap">
                    <Link href={`/bids/${t.bidId}`} className="hover:underline">
                      {t.bidCode}
                    </Link>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <Avatar src={t.assigneeAvatar} name={t.assigneeName} size="xs" />
                      <span className="text-slate-700">{t.assigneeName}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <TaskStatusBadge status={t.status} />
                  </td>
                  <td className="px-3 py-2.5">
                    <ProgressBar value={t.progress} size="xs" />
                  </td>
                  <td className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                    <CountdownBadge days={t.daysRemaining} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
