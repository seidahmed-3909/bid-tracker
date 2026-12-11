"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlarmClock,
  AlertTriangle,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  History,
  Info,
  RefreshCw,
  RotateCcw,
  Sliders,
} from "lucide-react";
import { Avatar, Card, EmptyState, PageSkeleton } from "@/components/ui";
import {
  useWorkspace,
  type AlertItem,
  type AlertSummary,
} from "@/components/WorkspaceProvider";
import { cn, formatCountdownLabel, formatDateTime, formatShortDate, offsetDateIso } from "@/lib/utils";

interface AlertRuleRow {
  id: number;
  ruleKey: string;
  name: string;
  description: string;
  entityType: string;
  thresholdDays: number;
  readinessMinPct: number | null;
  severity: "Critical" | "Warning" | "Info";
  isEnabled: boolean;
  notifyChannel: string;
  updatedAt: string;
}

interface ScanLogRow {
  id: number;
  triggerSource: string;
  bidsScanned: number;
  tasksScanned: number;
  risksScanned: number;
  alertsCreated: number;
  alertsUpdated: number;
  alertsResolved: number;
  activeTotal: number;
  criticalTotal: number;
  scannedAt: string;
}

export default function DeadlineAlertsPage() {
  const { refreshVersion, bumpRefresh, runAlertScan, scanning, activeUser, notify } =
    useWorkspace();
  const [tab, setTab] = useState<"queue" | "rules" | "logs">("queue");
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [summary, setSummary] = useState<AlertSummary | null>(null);
  const [rules, setRules] = useState<AlertRuleRow[]>([]);
  const [logs, setLogs] = useState<ScanLogRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState("Active");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [entityFilter, setEntityFilter] = useState("all");
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/alerts", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data) => {
        if (!cancelled) {
          setAlerts(data.alerts ?? []);
          setSummary(data.summary ?? null);
          setRules(data.rules ?? []);
          setLogs(data.logs ?? []);
        }
      })
      .catch(() => {
        if (!cancelled) notify("Failed to load deadline alerts center.", "error");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [notify, refreshVersion]);

  async function updateAlert(
    id: number,
    status: "Active" | "Acknowledged" | "Snoozed" | "Resolved",
    snoozeDays = 1
  ) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/alerts/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          acknowledgedById: activeUser?.id ?? null,
          ...(status === "Snoozed" ? { snoozedUntil: offsetDateIso(snoozeDays) } : {}),
        }),
      });
      if (!res.ok) throw new Error();
      notify(`Alert marked as ${status}.`);
      bumpRefresh();
    } catch {
      notify("Could not update alert.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function updateRule(ruleId: number, patch: Partial<AlertRuleRow>) {
    setBusyId(ruleId);
    try {
      const res = await fetch(`/api/alerts/rules/${ruleId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      notify(
        `Rule updated & re-scanned: ${data.scanResult.activeTotal} active alerts (${data.scanResult.criticalTotal} critical).`
      );
      bumpRefresh();
    } catch {
      notify("Failed to update automation rule.", "error");
    } finally {
      setBusyId(null);
    }
  }

  if (loading) return <PageSkeleton />;

  const filteredAlerts = alerts.filter((a) => {
    if (statusFilter !== "all" && a.status !== statusFilter) return false;
    if (severityFilter !== "all" && a.severity !== severityFilter) return false;
    if (entityFilter !== "all" && a.entityType !== entityFilter) return false;
    return true;
  });

  const latestLog = logs[0];

  return (
    <div className="space-y-5">
      {/* Automation Engine Status Banner */}
      <Card className="p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <BellRing className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  Automated Daily Deadline Alert Engine
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Active · Auto-Sync On
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Continuously monitors active bid submission cutoffs, Q&A deadlines, mandatory
                readiness gaps, overdue individual tasks, and open risk follow-ups. Last scan:{" "}
                <strong className="text-slate-700">
                  {latestLog ? formatDateTime(latestLog.scannedAt) : "Never"}
                </strong>{" "}
                {latestLog ? `(${latestLog.triggerSource})` : ""}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void runAlertScan()}
            disabled={scanning}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", scanning && "animate-spin")} />
            {scanning ? "Running Scan..." : "Run Daily Alert Scan"}
          </button>
        </div>

        {summary && (
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-5 tabular-nums">
            <div>
              <div className="text-[11px] text-slate-500">Active Critical</div>
              <div className="text-lg font-bold text-rose-600">{summary.criticalCount}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Active Warning</div>
              <div className="text-lg font-bold text-amber-600">{summary.warningCount}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Active Notices</div>
              <div className="text-lg font-bold text-blue-600">{summary.infoCount}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Acknowledged / Snoozed</div>
              <div className="text-lg font-bold text-slate-800">
                {summary.acknowledgedCount + summary.snoozedCount}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Auto-Resolved</div>
              <div className="text-lg font-bold text-emerald-700">{summary.resolvedCount}</div>
            </div>
          </div>
        )}
      </Card>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 border-b border-slate-200">
        {[
          { id: "queue", label: `Alerts Queue (${alerts.length})`, icon: BellRing },
          { id: "rules", label: `Automation Rules (${rules.length})`, icon: Sliders },
          { id: "logs", label: `Scan Audit Log (${logs.length})`, icon: History },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={cn(
                "inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-medium transition-colors whitespace-nowrap",
                active
                  ? "border-blue-600 text-blue-700"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Alerts Queue */}
      {tab === "queue" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
              {["Active", "Acknowledged", "Snoozed", "Resolved", "all"].map((s) => (
                <button
                  key={s}
                  onClick={() => setStatusFilter(s)}
                  className={cn(
                    "rounded-md px-2.5 py-1 font-medium transition-colors",
                    statusFilter === s
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  {s === "all" ? "All" : s}
                </button>
              ))}
            </div>

            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              <option value="all">All Severities</option>
              <option value="Critical">Critical</option>
              <option value="Warning">Warning</option>
              <option value="Info">Info</option>
            </select>

            <select
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              <option value="all">All Trigger Sources</option>
              <option value="Bid">Bid Submission</option>
              <option value="Readiness">Readiness Gap</option>
              <option value="Clarification">Q&A Clarification</option>
              <option value="Task">Individual Task</option>
              <option value="Risk">Risk / Follow-Up</option>
            </select>
          </div>

          {filteredAlerts.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="h-5 w-5 text-emerald-600" />}
              title="No deadline alerts in this view"
              description="All monitored deadlines matching your current filter are clear."
            />
          ) : (
            <Card className="divide-y divide-slate-100 overflow-hidden">
              {filteredAlerts.map((a) => {
                const isCrit = a.severity === "Critical";
                const isWarn = a.severity === "Warning";
                return (
                  <div
                    key={a.id}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between hover:bg-slate-50/70"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className={cn(
                          "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                          a.status === "Resolved"
                            ? "bg-emerald-50 text-emerald-600"
                            : isCrit
                              ? "bg-rose-100 text-rose-600"
                              : isWarn
                                ? "bg-amber-100 text-amber-600"
                                : "bg-blue-100 text-blue-600"
                        )}
                      >
                        {a.status === "Resolved" ? (
                          <CheckCircle2 className="h-4 w-4" />
                        ) : isCrit ? (
                          <AlertTriangle className="h-4 w-4" />
                        ) : isWarn ? (
                          <Clock className="h-4 w-4" />
                        ) : (
                          <Info className="h-4 w-4" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={cn(
                              "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                              isCrit
                                ? "border-rose-200 bg-rose-50 text-rose-700"
                                : isWarn
                                  ? "border-amber-200 bg-amber-50 text-amber-700"
                                  : "border-blue-200 bg-blue-50 text-blue-700"
                            )}
                          >
                            {a.severity}
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                            {a.entityType}
                          </span>
                          {a.bidId && a.bidCode && (
                            <Link
                              href={`/bids/${a.bidId}`}
                              className="font-mono text-[11px] font-semibold text-blue-700 hover:underline"
                            >
                              {a.bidCode}
                            </Link>
                          )}
                          <span className="font-mono text-[11px] text-slate-500">
                            {formatCountdownLabel(a.daysRemaining)} ({formatShortDate(a.dueDate)})
                          </span>
                        </div>
                        <h3 className="mt-1 text-xs font-semibold text-slate-900">{a.title}</h3>
                        <p className="mt-0.5 text-[11px] text-slate-600">{a.message}</p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                          {a.ownerName && (
                            <span className="inline-flex items-center gap-1.5">
                              <Avatar src={a.ownerAvatar} name={a.ownerName} size="xs" />
                              {a.ownerName}
                            </span>
                          )}
                          {a.status === "Acknowledged" && (
                            <span className="text-blue-700">
                              Acknowledged {a.acknowledgedByName ? `by ${a.acknowledgedByName}` : ""} ·{" "}
                              {formatDateTime(a.acknowledgedAt)}
                            </span>
                          )}
                          {a.status === "Snoozed" && a.snoozedUntil && (
                            <span className="text-amber-700">
                              Snoozed until {formatShortDate(a.snoozedUntil)}
                            </span>
                          )}
                          {a.status === "Resolved" && (
                            <span className="text-emerald-700">
                              Resolved {formatDateTime(a.resolvedAt)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {a.status === "Active" && (
                        <>
                          <button
                            disabled={busyId === a.id}
                            onClick={() => void updateAlert(a.id, "Snoozed", 1)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <AlarmClock className="h-3.5 w-3.5" />
                            Snooze 1d
                          </button>
                          <button
                            disabled={busyId === a.id}
                            onClick={() => void updateAlert(a.id, "Acknowledged")}
                            className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Acknowledge
                          </button>
                        </>
                      )}
                      {a.status !== "Resolved" ? (
                        <button
                          disabled={busyId === a.id}
                          onClick={() => void updateAlert(a.id, "Resolved")}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Resolve
                        </button>
                      ) : (
                        <button
                          disabled={busyId === a.id}
                          onClick={() => void updateAlert(a.id, "Active")}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Reopen
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </Card>
          )}
        </div>
      )}

      {/* Tab 2: Configurable Automation Rules */}
      {tab === "rules" && (
        <Card className="overflow-hidden">
          <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-3">
            <h3 className="text-xs font-semibold text-slate-800">
              Automatic Deadline Trigger Rules (Live Re-Evaluation on Change)
            </h3>
            <p className="text-[11px] text-slate-500">
              Adjust warning windows or toggle rules below; BidPulse immediately re-scans all active bids and tasks.
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {rules.map((r) => (
              <div
                key={r.id}
                className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0 max-w-xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-900">{r.name}</span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                      {r.entityType}
                    </span>
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                        r.severity === "Critical"
                          ? "border-rose-200 bg-rose-50 text-rose-700"
                          : r.severity === "Warning"
                            ? "border-amber-200 bg-amber-50 text-amber-700"
                            : "border-blue-200 bg-blue-50 text-blue-700"
                      )}
                    >
                      {r.severity}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">{r.description}</p>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  {r.ruleKey !== "task_overdue_critical" && (
                    <label className="flex items-center gap-1.5 text-xs text-slate-600">
                      <span>Within</span>
                      <input
                        type="number"
                        min={0}
                        max={60}
                        defaultValue={r.thresholdDays}
                        onBlur={(e) => {
                          const val = Number(e.target.value);
                          if (Number.isFinite(val) && val !== r.thresholdDays) {
                            void updateRule(r.id, { thresholdDays: val });
                          }
                        }}
                        className="w-16 rounded-md border border-slate-300 px-2 py-1 text-center font-mono text-xs"
                      />
                      <span>days</span>
                    </label>
                  )}

                  {r.readinessMinPct !== null && (
                    <label className="flex items-center gap-1.5 text-xs text-slate-600">
                      <span>Min ready</span>
                      <input
                        type="number"
                        min={10}
                        max={100}
                        defaultValue={r.readinessMinPct}
                        onBlur={(e) => {
                          const val = Number(e.target.value);
                          if (Number.isFinite(val) && val !== r.readinessMinPct) {
                            void updateRule(r.id, { readinessMinPct: val });
                          }
                        }}
                        className="w-16 rounded-md border border-slate-300 px-2 py-1 text-center font-mono text-xs"
                      />
                      <span>%</span>
                    </label>
                  )}

                  <span className="hidden sm:inline text-[11px] text-slate-400">
                    {r.notifyChannel}
                  </span>

                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() => void updateRule(r.id, { isEnabled: !r.isEnabled })}
                    className={cn(
                      "relative inline-flex h-6 w-11 items-center rounded-full transition-colors",
                      r.isEnabled ? "bg-blue-600" : "bg-slate-200"
                    )}
                    aria-label={`Toggle ${r.name}`}
                  >
                    <span
                      className={cn(
                        "inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-xs",
                        r.isEnabled ? "translate-x-6" : "translate-x-1"
                      )}
                    />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Tab 3: Daily Scan Audit Log */}
      {tab === "logs" && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-3 pl-5 pr-3">Scan Timestamp</th>
                  <th className="px-3 py-3">Trigger</th>
                  <th className="px-3 py-3 text-right">Scanned (B / T / R)</th>
                  <th className="px-3 py-3 text-right">Created</th>
                  <th className="px-3 py-3 text-right">Updated</th>
                  <th className="px-3 py-3 text-right">Auto-Resolved</th>
                  <th className="py-3 pl-3 pr-5 text-right">Active / Critical</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {logs.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pl-5 pr-3 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                      {formatDateTime(l.scannedAt)}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        {l.triggerSource}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-600">
                      {l.bidsScanned} / {l.tasksScanned} / {l.risksScanned}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-blue-700">
                      +{l.alertsCreated}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-600">
                      {l.alertsUpdated}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-emerald-700">
                      {l.alertsResolved}
                    </td>
                    <td className="py-2.5 pl-3 pr-5 text-right font-mono font-semibold">
                      <span className="text-slate-900">{l.activeTotal}</span>
                      <span className="text-slate-400"> / </span>
                      <span className="text-rose-600">{l.criticalTotal}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
