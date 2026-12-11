"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Pencil,
  Send,
  ShieldAlert,
  BellRing,
  CheckSquare,
} from "lucide-react";
import {
  Avatar,
  Card,
  CountdownBadge,
  GoNoGoBadge,
  PageSkeleton,
  PriorityBadge,
  ProgressBar,
  RiskStatusBadge,
  StageBadge,
  TaskStatusBadge,
} from "@/components/ui";
import { BidFormModal } from "@/components/BidFormModal";
import { useWorkspace } from "@/components/WorkspaceProvider";
import type { EnrichedBid } from "@/lib/data-queries";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import { READINESS_CATEGORIES, TASK_STATUSES } from "@/lib/constants";

interface BidDetailResponse {
  bid: EnrichedBid;
  tasks: {
    id: number;
    title: string;
    phase: string;
    status: string;
    priority: string;
    progress: number;
    estimatedHours: number;
    loggedHours: number;
    dueDate: string;
    daysRemaining: number;
    lastDailyUpdate: string | null;
    assignee: { id: number; name: string; avatarUrl: string } | null;
  }[];
  readiness: {
    id: number;
    category: string;
    itemTitle: string;
    description: string | null;
    isMandatory: boolean;
    status: string;
    isCompleted: boolean;
    evidenceNote: string | null;
    owner: { id: number; name: string; avatarUrl: string } | null;
    verifiedBy: { id: number; name: string } | null;
  }[];
  risks: {
    id: number;
    code: string;
    type: string;
    title: string;
    description: string;
    severity: string;
    status: string;
    mitigationPlan: string | null;
    followUpDate: string;
    daysRemaining: number;
    owner: { id: number; name: string; avatarUrl: string } | null;
  }[];
  alerts: {
    id: number;
    severity: string;
    entityType: string;
    title: string;
    message: string;
    status: string;
    daysRemaining: number;
  }[];
}

export default function BidDetailPage() {
  const params = useParams<{ id: string }>();
  const { refreshVersion, bumpRefresh, activeUser, notify } = useWorkspace();
  const [data, setData] = useState<BidDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"tasks" | "readiness" | "risks" | "alerts">("tasks");
  const [editOpen, setEditOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/bids/${params.id}`, { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((json: BidDetailResponse) => {
        if (!cancelled) setData(json);
      })
      .catch(() => {
        if (!cancelled) setData(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [params.id, refreshVersion]);

  async function toggleReadiness(id: number, nextCompleted: boolean) {
    const res = await fetch(`/api/readiness/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        isCompleted: nextCompleted,
        verifiedById: nextCompleted ? activeUser?.id ?? null : null,
      }),
    });
    if (res.ok) {
      notify(nextCompleted ? "Checklist gate verified." : "Checklist item reopened.");
      bumpRefresh();
    }
  }

  async function updateTaskStatus(id: number, status: string) {
    const res = await fetch(`/api/tasks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      notify(`Task status updated to "${status}".`);
      bumpRefresh();
    }
  }

  async function markSubmitted() {
    if (!data) return;
    if (!window.confirm(`Mark ${data.bid.code} as Submitted? This resolves active deadline alerts for this bid.`)) {
      return;
    }
    const res = await fetch(`/api/bids/${data.bid.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage: "Submitted" }),
    });
    if (res.ok) {
      notify(`${data.bid.code} marked as Submitted! Deadline alerts auto-resolved.`);
      bumpRefresh();
    }
  }

  if (loading) return <PageSkeleton />;
  if (!data) {
    return (
      <Card className="p-10 text-center">
        <p className="text-sm font-semibold text-slate-900">Bid not found</p>
        <Link href="/bids" className="mt-3 inline-block text-xs font-medium text-blue-600 hover:underline">
          ← Back to Master Tracker
        </Link>
      </Card>
    );
  }

  const { bid, tasks, readiness, risks, alerts } = data;
  const activeAlerts = alerts.filter((a) => a.status === "Active");

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <Link
          href="/bids"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Master Tracker
        </Link>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setEditOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit Bid
          </button>
          {bid.isActive && (
            <button
              onClick={() => void markSubmitted()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
            >
              <Send className="h-3.5 w-3.5" />
              Mark Submitted
            </button>
          )}
        </div>
      </div>

      {/* Summary Card */}
      <Card className="p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 rounded px-2 py-0.5">
                {bid.code}
              </span>
              <StageBadge stage={bid.stage} />
              <GoNoGoBadge value={bid.goNoGo} />
              <PriorityBadge priority={bid.priority} />
              <CountdownBadge days={bid.daysRemaining} closed={!bid.isActive} closedLabel={bid.stage} />
            </div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">{bid.title}</h2>
            <p className="text-xs text-slate-600">
              {bid.client} · {bid.sector} · {bid.submissionMethod}
            </p>
            {bid.notes && (
              <p className="text-xs text-slate-600 bg-slate-50 border border-slate-100 rounded-lg px-3 py-2 leading-relaxed">
                {bid.notes}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2 shrink-0 lg:w-72">
            <div className="rounded-lg bg-slate-50 border border-slate-200/70 px-3 py-2.5">
              <div className="text-[10px] font-medium uppercase text-slate-500">Contract Value</div>
              <div className="text-sm font-bold font-mono text-slate-900 mt-0.5 tabular-nums">
                {formatCurrency(bid.contractValue, true)}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 border border-slate-200/70 px-3 py-2.5">
              <div className="text-[10px] font-medium uppercase text-slate-500">Win Prob</div>
              <div className="text-sm font-bold font-mono text-slate-900 mt-0.5 tabular-nums">
                {bid.winProbability}%
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 border border-slate-200/70 px-3 py-2.5">
              <div className="text-[10px] font-medium uppercase text-slate-500">Submission Date</div>
              <div className="text-xs font-semibold text-slate-900 mt-0.5">
                {formatShortDate(bid.submissionDate)}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 border border-slate-200/70 px-3 py-2.5">
              <div className="text-[10px] font-medium uppercase text-slate-500">Bid Lead</div>
              <div className="flex items-center gap-1.5 mt-0.5">
                {bid.lead && <Avatar src={bid.lead.avatarUrl} name={bid.lead.name} size="xs" />}
                <span className="text-xs font-semibold text-slate-900 truncate">
                  {bid.lead?.name ?? "Unassigned"}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-500">Task Progress ({bid.completedTaskCount}/{bid.taskCount})</span>
              <span className="font-semibold text-slate-900 tabular-nums">{bid.taskProgressPct}%</span>
            </div>
            <ProgressBar value={bid.taskProgressPct} showLabel={false} tone="blue" />
          </div>
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-500">
                Mandatory Readiness ({bid.mandatoryCompleted}/{bid.mandatoryTotal})
              </span>
              <span className="font-semibold text-slate-900 tabular-nums">{bid.mandatoryReadinessPct}%</span>
            </div>
            <ProgressBar
              value={bid.mandatoryReadinessPct}
              showLabel={false}
              tone={bid.isSubmissionReady ? "emerald" : bid.daysRemaining <= 5 && bid.mandatoryReadinessPct < 80 ? "rose" : "auto"}
            />
          </div>
          <div className="flex items-center justify-between sm:justify-end gap-3 text-xs">
            <span className="text-slate-500">
              Start: <strong className="text-slate-700">{formatShortDate(bid.startDate)}</strong>
            </span>
            {bid.clarificationDate && (
              <span className="text-slate-500">
                Q&A: <strong className="text-slate-700">{formatShortDate(bid.clarificationDate)}</strong>
              </span>
            )}
          </div>
        </div>
      </Card>

      {/* Sub-navigation tabs */}
      <div className="flex items-center gap-1.5 border-b border-slate-200 overflow-x-auto">
        {[
          { id: "tasks", label: `Tasks (${tasks.length})`, icon: CheckSquare },
          { id: "readiness", label: `Readiness Checklist (${bid.mandatoryCompleted}/${bid.mandatoryTotal})`, icon: ClipboardCheck },
          { id: "risks", label: `Risks & Follow-Ups (${risks.length})`, icon: ShieldAlert },
          { id: "alerts", label: `Deadline Alerts (${activeAlerts.length})`, icon: BellRing },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                active
                  ? "border-blue-600 text-blue-700"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab panels */}
      {tab === "tasks" && (
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
            <span className="text-xs font-semibold text-slate-800">Assigned Bid Tasks</span>
            <Link href="/tasks" className="text-xs font-medium text-blue-600 hover:underline">
              Manage in Task Board →
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {tasks.map((t) => (
              <div key={t.id} className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-900">{t.title}</span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                      {t.phase}
                    </span>
                  </div>
                  {t.lastDailyUpdate && (
                    <p className="mt-0.5 text-[11px] text-slate-500">{t.lastDailyUpdate}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {t.assignee && (
                    <div className="flex items-center gap-1.5 text-xs text-slate-700">
                      <Avatar src={t.assignee.avatarUrl} name={t.assignee.name} size="xs" />
                      {t.assignee.name.split(" ")[0]}
                    </div>
                  )}
                  <select
                    value={t.status}
                    onChange={(e) => void updateTaskStatus(t.id, e.target.value)}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700"
                  >
                    {TASK_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <div className="w-24">
                    <ProgressBar value={t.progress} size="xs" />
                  </div>
                  <CountdownBadge days={t.daysRemaining} closed={t.status === "Completed"} />
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === "readiness" && (
        <div className="space-y-4">
          {READINESS_CATEGORIES.map((cat) => {
            const catItems = readiness.filter((r) => r.category === cat);
            if (catItems.length === 0) return null;
            return (
              <Card key={cat} className="overflow-hidden">
                <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-2.5">
                  <span className="text-xs font-semibold text-slate-800">{cat}</span>
                  <span className="text-[11px] font-mono text-slate-500">
                    {catItems.filter((i) => i.isCompleted).length}/{catItems.length} verified
                  </span>
                </div>
                <div className="divide-y divide-slate-100">
                  {catItems.map((item) => (
                    <div key={item.id} className="flex items-start justify-between gap-3 px-5 py-3">
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          onClick={() => void toggleReadiness(item.id, !item.isCompleted)}
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                            item.isCompleted
                              ? "border-emerald-600 bg-emerald-600 text-white"
                              : "border-slate-300 bg-white hover:border-blue-500"
                          }`}
                        >
                          {item.isCompleted && <Check className="h-3.5 w-3.5" />}
                        </button>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className={`text-xs font-medium ${item.isCompleted ? "text-slate-500 line-through" : "text-slate-900"}`}>
                              {item.itemTitle}
                            </span>
                            {item.isMandatory && (
                              <span className="rounded bg-rose-50 border border-rose-200 px-1.5 py-0.2 text-[10px] font-medium text-rose-700">
                                Mandatory
                              </span>
                            )}
                          </div>
                          {item.evidenceNote && (
                            <p className="mt-0.5 text-[11px] text-slate-500">{item.evidenceNote}</p>
                          )}
                        </div>
                      </div>
                      {item.owner && (
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 shrink-0">
                          <Avatar src={item.owner.avatarUrl} name={item.owner.name} size="xs" />
                          {item.owner.name.split(" ")[0]}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {tab === "risks" && (
        <Card className="overflow-hidden">
          {risks.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No issues, risks, or follow-ups logged for this bid.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {risks.map((r) => (
                <div key={r.id} className="p-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-slate-600">{r.code}</span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">{r.type}</span>
                      <PriorityBadge priority={r.severity} />
                      <RiskStatusBadge status={r.status} />
                    </div>
                    <div className="text-xs font-semibold text-slate-900">{r.title}</div>
                    <p className="text-[11px] text-slate-600">{r.description}</p>
                    {r.mitigationPlan && (
                      <p className="text-[11px] text-slate-500">
                        <strong className="text-slate-700">Mitigation:</strong> {r.mitigationPlan}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 flex flex-col sm:items-end gap-1">
                    <CountdownBadge days={r.daysRemaining} closed={r.status === "Closed"} closedLabel="Closed" />
                    {r.owner && <span className="text-[11px] text-slate-500">{r.owner.name}</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === "alerts" && (
        <Card className="overflow-hidden">
          {alerts.length === 0 ? (
            <div className="p-8 text-center">
              <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-500 mb-1.5" />
              <p className="text-xs text-slate-600">No deadline alerts triggered for this bid.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {alerts.map((a) => (
                <div key={a.id} className="p-4 flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <PriorityBadge priority={a.severity === "Warning" ? "High" : a.severity === "Info" ? "Medium" : "Critical"} />
                      <TaskStatusBadge status={a.status === "Resolved" ? "Completed" : a.status === "Active" ? "Blocked" : "In Review"} />
                      <span className="text-[11px] text-slate-500">{a.entityType}</span>
                    </div>
                    <div className="mt-1 text-xs font-semibold text-slate-900">{a.title}</div>
                    <p className="mt-0.5 text-[11px] text-slate-600">{a.message}</p>
                  </div>
                  <CountdownBadge days={a.daysRemaining} closed={a.status === "Resolved"} closedLabel="Resolved" />
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      <BidFormModal open={editOpen} existingBid={bid} onClose={() => setEditOpen(false)} />
    </div>
  );
}
