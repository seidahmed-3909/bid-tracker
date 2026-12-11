"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  MessageSquareText,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import {
  Avatar,
  Card,
  CountdownBadge,
  PageSkeleton,
  ProgressBar,
  TaskStatusBadge,
} from "@/components/ui";
import { useWorkspace } from "@/components/WorkspaceProvider";
import type { EnrichedMember } from "@/lib/data-queries";
import { cn, formatDateTime } from "@/lib/utils";

interface MemberTaskRow {
  id: number;
  bidId: number;
  bidCode: string;
  bidTitle: string;
  bidActive: boolean;
  assigneeId: number | null;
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
}

export default function TeamPerformancePage() {
  const { refreshVersion, bumpRefresh, notify } = useWorkspace();
  const [team, setTeam] = useState<EnrichedMember[]>([]);
  const [tasks, setTasks] = useState<MemberTaskRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  // Check-in / Capacity modal
  const [editingMember, setEditingMember] = useState<EnrichedMember | null>(null);
  const [editName, setEditName] = useState("");
  const [editRole, setEditRole] = useState("");
  const [editCapacity, setEditCapacity] = useState("40");
  const [editStatus, setEditStatus] = useState("Active");
  const [editNote, setEditNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/team", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data) => {
        if (!cancelled) {
          setTeam(data.team ?? []);
          setTasks(data.tasks ?? []);
        }
      })
      .catch(() => {
        if (!cancelled) notify("Failed to load team performance data.", "error");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [notify, refreshVersion]);

  function openEdit(m: EnrichedMember) {
    setEditingMember(m);
    setEditName(m.name);
    setEditRole(m.role);
    setEditCapacity(String(m.weeklyCapacityHours));
    setEditStatus(m.status);
    setEditNote(m.dailyStandupNote ?? "");
  }

  async function saveMemberUpdate(e: React.FormEvent, markCheckedIn = false) {
    e.preventDefault();
    if (!editingMember) return;
    const trimmedName = editName.trim() || editingMember.name;
    const trimmedRole = editRole.trim() || editingMember.role;
    setSaving(true);
    try {
      const res = await fetch(`/api/team/${editingMember.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(trimmedName.length >= 2 ? { name: trimmedName } : {}),
          ...(trimmedRole.length >= 2 ? { role: trimmedRole } : {}),
          weeklyCapacityHours: Number(editCapacity) || 40,
          status: editStatus,
          dailyStandupNote: editNote.trim() || null,
          markCheckedIn,
        }),
      });
      if (!res.ok) throw new Error();
      notify(
        markCheckedIn
          ? `Logged daily check-in for ${trimmedName}.`
          : `Updated profile for ${trimmedName}.`
      );
      setEditingMember(null);
      bumpRefresh();
    } catch {
      notify("Failed to update team member.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function quickCheckIn(m: EnrichedMember) {
    const res = await fetch(`/api/team/${m.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markCheckedIn: true }),
    });
    if (res.ok) {
      notify(`${m.name} marked checked in for today.`);
      bumpRefresh();
    }
  }

  if (loading) return <PageSkeleton />;

  const totalCapacity = team.reduce((s, m) => s + m.weeklyCapacityHours, 0);
  const totalAllocated = Number(team.reduce((s, m) => s + m.allocatedActiveHours, 0).toFixed(1));
  const avgOnTime =
    team.length > 0 ? Math.round(team.reduce((s, m) => s + m.onTimeRatePct, 0) / team.length) : 100;
  const checkedInToday = team.filter((m) => m.checkedInToday).length;
  const totalOverdue = team.reduce((s, m) => s + m.overdueTasksCount, 0);
  const totalCompleted = team.reduce((s, m) => s + m.completedTasksCount, 0);

  const chartData = team.map((m) => ({
    name: m.name.split(" ")[0],
    fullName: m.name,
    allocated: m.allocatedActiveHours,
    capacity: m.weeklyCapacityHours,
    onTime: m.onTimeRatePct,
    active: m.activeTasksCount,
    completed: m.completedTasksCount,
  }));

  return (
    <div className="space-y-5">
      {/* Top KPI Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card className="p-4">
          <div className="text-xs font-medium text-slate-500">Daily Standup Check-In</div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {checkedInToday} / {team.length}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">Members logged today</p>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-medium text-slate-500">Avg On-Time Delivery</div>
          <div className="mt-1.5 text-2xl font-bold text-emerald-700 tabular-nums">
            {avgOnTime}%
          </div>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {totalCompleted} completed tasks tracked
          </p>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-medium text-slate-500">Team Load vs Capacity</div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {totalAllocated}h{" "}
            <span className="text-xs font-normal text-slate-500">/ {totalCapacity}h</span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {totalCapacity > 0 ? Math.round((totalAllocated / totalCapacity) * 100) : 0}% weekly utilization
          </p>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-medium text-slate-500">Overdue Assignments</div>
          <div
            className={cn(
              "mt-1.5 text-2xl font-bold tabular-nums",
              totalOverdue > 0 ? "text-rose-600" : "text-emerald-600"
            )}
          >
            {totalOverdue}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">Across active bid deliverables</p>
        </Card>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-slate-900">
            Active Workload vs Weekly Capacity (Hours)
          </h2>
          <p className="text-[11px] text-slate-500 mb-3">
            Near-term active bid hours allocated compared to individual weekly capacity
          </p>
          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#475569" }} axisLine={{ stroke: "#E2E8F0" }} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}h`} />
                <Tooltip
                  cursor={{ fill: "#F8FAFC" }}
                  contentStyle={{ borderRadius: "10px", border: "1px solid #E2E8F0", fontSize: "12px" }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Bar dataKey="allocated" name="Allocated Hours" fill="#2563EB" radius={[5, 5, 0, 0]} />
                <Bar dataKey="capacity" name="Weekly Capacity" fill="#CBD5E1" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="text-sm font-semibold text-slate-900">
            On-Time Task Completion Rate (%)
          </h2>
          <p className="text-[11px] text-slate-500 mb-3">
            Percentage of evaluated deliverables completed on or before due date
          </p>
          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#475569" }} axisLine={{ stroke: "#E2E8F0" }} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} />
                <Tooltip
                  cursor={{ fill: "#F8FAFC" }}
                  contentStyle={{ borderRadius: "10px", border: "1px solid #E2E8F0", fontSize: "12px" }}
                  formatter={(v) => [`${v}%`, "On-Time Rate"]}
                />
                <Bar dataKey="onTime" name="On-Time %" fill="#059669" radius={[5, 5, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* 6 Team Member Performance Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {team.map((m) => {
          const isExpanded = expandedId === m.id;
          const memberActiveTasks = tasks.filter(
            (t) => t.assigneeId === m.id && t.bidActive && t.status !== "Completed"
          );

          return (
            <Card key={m.id} className="flex flex-col overflow-hidden">
              <div className="p-5 flex-1 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar src={m.avatarUrl} name={m.name} size="lg" />
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-slate-900">
                        {m.name}
                      </h3>
                      <p className="truncate text-xs text-slate-500">{m.role}</p>
                      <div className="mt-1 flex items-center gap-1.5">
                        {m.checkedInToday ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            Checked in
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void quickCheckIn(m)}
                            className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-medium text-amber-700 hover:bg-amber-100"
                          >
                            <Clock className="h-2.5 w-2.5" />
                            Log check-in
                          </button>
                        )}
                        <span className="text-[10px] text-slate-400">
                          {m.bidsLedCount} bid{m.bidsLedCount === 1 ? "" : "s"} led
                        </span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEdit(m)}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                    title="Update daily note or capacity"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Daily Standup Note */}
                <div className="rounded-lg bg-slate-50 border border-slate-100 px-3 py-2">
                  <div className="flex items-center justify-between text-[10px] text-slate-400 mb-0.5">
                    <span className="inline-flex items-center gap-1 font-medium text-slate-500">
                      <MessageSquareText className="h-3 w-3" />
                      Daily Standup Update
                    </span>
                    <span>{formatDateTime(m.lastDailyCheckinAt)}</span>
                  </div>
                  <p className="text-[11px] text-slate-700 leading-relaxed line-clamp-2">
                    {m.dailyStandupNote || "No standup update logged today."}
                  </p>
                </div>

                {/* 4 Metric Tiles */}
                <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
                  <div className="rounded-lg border border-slate-100 bg-white py-2">
                    <div className="text-sm font-bold text-slate-900">{m.activeTasksCount}</div>
                    <div className="text-[10px] text-slate-500">Active</div>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-white py-2">
                    <div className="text-sm font-bold text-emerald-700">{m.completedTasksCount}</div>
                    <div className="text-[10px] text-slate-500">Done</div>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-white py-2">
                    <div
                      className={cn(
                        "text-sm font-bold",
                        m.overdueTasksCount > 0 ? "text-rose-600" : "text-slate-700"
                      )}
                    >
                      {m.overdueTasksCount}
                    </div>
                    <div className="text-[10px] text-slate-500">Overdue</div>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-white py-2">
                    <div className="text-sm font-bold text-blue-700">{m.onTimeRatePct}%</div>
                    <div className="text-[10px] text-slate-500">On-Time</div>
                  </div>
                </div>

                {/* Utilization Bar */}
                <div>
                  <div className="flex justify-between text-[11px] mb-1 tabular-nums">
                    <span className="text-slate-600">
                      Capacity: <strong>{m.allocatedActiveHours}h</strong> / {m.weeklyCapacityHours}h wk
                    </span>
                    <span
                      className={cn(
                        "font-semibold",
                        m.utilizationPct > 95
                          ? "text-rose-600"
                          : m.utilizationPct > 80
                            ? "text-amber-600"
                            : "text-slate-700"
                      )}
                    >
                      {m.utilizationPct}%
                    </span>
                  </div>
                  <ProgressBar
                    value={Math.min(100, m.utilizationPct)}
                    showLabel={false}
                    size="sm"
                    tone={
                      m.utilizationPct > 95
                        ? "rose"
                        : m.utilizationPct > 80
                          ? "amber"
                          : "blue"
                    }
                  />
                  <div className="mt-1.5 flex justify-between text-[10px] text-slate-400 tabular-nums">
                    <span>{m.loggedHoursTotal}h logged total</span>
                    <span>
                      {m.readinessVerifiedCount} gates verified · {m.openRisksCount} risks owned
                    </span>
                  </div>
                </div>
              </div>

              {/* Expandable Active Tasks Drawer */}
              <div className="border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : m.id)}
                  className="flex w-full items-center justify-between bg-slate-50/70 px-5 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100/70"
                >
                  <span>Active Deliverables ({memberActiveTasks.length})</span>
                  {isExpanded ? (
                    <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                  )}
                </button>
                {isExpanded && (
                  <div className="divide-y divide-slate-100 bg-white px-5 py-1">
                    {memberActiveTasks.length === 0 ? (
                      <p className="py-3 text-[11px] text-slate-400">No open active tasks.</p>
                    ) : (
                      memberActiveTasks.map((t) => (
                        <div key={t.id} className="py-2.5 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <Link
                              href={`/bids/${t.bidId}`}
                              className="font-mono text-[10px] font-semibold text-blue-700 hover:underline"
                            >
                              {t.bidCode}
                            </Link>
                            <CountdownBadge days={t.daysRemaining} />
                          </div>
                          <div className="text-xs font-medium text-slate-900 leading-snug">
                            {t.title}
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <TaskStatusBadge status={t.status} />
                            <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                              {t.progress}% · {t.estimatedHours}h
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      {/* Edit Daily Standup / Capacity Modal */}
      {editingMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <Avatar src={editingMember.avatarUrl} name={editingMember.name} size="sm" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{editingMember.name}</h3>
                  <p className="text-[11px] text-slate-500">{editingMember.role}</p>
                </div>
              </div>
              <button
                onClick={() => setEditingMember(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={(e) => void saveMemberUpdate(e, true)} className="p-5 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Member Name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Weekly Capacity (Hours)
                  </label>
                  <input
                    type="number"
                    min={8}
                    max={80}
                    value={editCapacity}
                    onChange={(e) => setEditCapacity(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                  >
                    <option value="Active">Active</option>
                    <option value="Busy">Busy</option>
                    <option value="On Leave">On Leave</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Daily Standup Note
                </label>
                <textarea
                  rows={3}
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  placeholder="Key focus, completed milestones, or blockers for today..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={(e) => void saveMemberUpdate(e, false)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Save Only
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                >
                  {saving ? "Saving..." : "Save & Check In"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
