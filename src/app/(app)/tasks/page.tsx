"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckSquare,
  Kanban,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
  MessageSquare,
} from "lucide-react";
import {
  Avatar,
  Card,
  CountdownBadge,
  EmptyState,
  PageSkeleton,
  PriorityBadge,
  ProgressBar,
  TaskStatusBadge,
} from "@/components/ui";
import { useWorkspace, type MemberLite } from "@/components/WorkspaceProvider";
import { PRIORITY_OPTIONS, TASK_PHASES, TASK_STATUSES } from "@/lib/constants";
import { cn, formatCompactDate, offsetDateIso, todayIso } from "@/lib/utils";

interface TaskItem {
  id: number;
  bidId: number;
  bidCode: string;
  bidTitle: string;
  bidActive: boolean;
  assigneeId: number | null;
  assignee: {
    id: number;
    name: string;
    role: string;
    avatarUrl: string;
    avatarInitials: string;
    colorHex: string;
  } | null;
  title: string;
  phase: string;
  description: string | null;
  status: string;
  priority: string;
  progress: number;
  estimatedHours: number;
  loggedHours: number;
  startDate: string;
  dueDate: string;
  daysRemaining: number;
  lastDailyUpdate: string | null;
  lastUpdatedAt: string;
}

interface BidOption {
  id: number;
  code: string;
  title: string;
  stage: string;
  isActive: boolean;
}

export default function TasksPage() {
  const { refreshVersion, bumpRefresh, notify } = useWorkspace();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [bids, setBids] = useState<BidOption[]>([]);
  const [members, setMembers] = useState<MemberLite[]>([]);
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState<"list" | "board">("list");
  const [quickFilter, setQuickFilter] = useState<"active" | "overdue" | "today" | "week" | "blocked" | "all">("active");
  const [assigneeFilter, setAssigneeFilter] = useState("all");
  const [bidFilter, setBidFilter] = useState("all");
  const [search, setSearch] = useState("");

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [formBidId, setFormBidId] = useState("");
  const [formAssigneeId, setFormAssigneeId] = useState("");
  const [formTitle, setFormTitle] = useState("");
  const [formPhase, setFormPhase] = useState<string>("Technical");
  const [formStatus, setFormStatus] = useState<string>("Not Started");
  const [formPriority, setFormPriority] = useState<string>("High");
  const [formProgress, setFormProgress] = useState("0");
  const [formEstHours, setFormEstHours] = useState("8");
  const [formLoggedHours, setFormLoggedHours] = useState("0");
  const [formStartDate, setFormStartDate] = useState(todayIso());
  const [formDueDate, setFormDueDate] = useState(offsetDateIso(3));
  const [formDesc, setFormDesc] = useState("");
  const [formDailyNote, setFormDailyNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/tasks", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data) => {
        if (!cancelled) {
          setTasks(data.tasks ?? []);
          setBids(data.bids ?? []);
          setMembers(data.members ?? []);
        }
      })
      .catch(() => {
        if (!cancelled) notify("Failed to load tasks.", "error");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [notify, refreshVersion]);

  function openCreate() {
    setEditingTask(null);
    const firstActive = bids.find((b) => b.isActive) ?? bids[0];
    setFormBidId(firstActive ? String(firstActive.id) : "");
    setFormAssigneeId(members[0] ? String(members[0].id) : "");
    setFormTitle("");
    setFormPhase("Technical");
    setFormStatus("In Progress");
    setFormPriority("High");
    setFormProgress("0");
    setFormEstHours("8");
    setFormLoggedHours("0");
    setFormStartDate(todayIso());
    setFormDueDate(offsetDateIso(3));
    setFormDesc("");
    setFormDailyNote("");
    setModalOpen(true);
  }

  function openEdit(t: TaskItem) {
    setEditingTask(t);
    setFormBidId(String(t.bidId));
    setFormAssigneeId(t.assigneeId ? String(t.assigneeId) : "");
    setFormTitle(t.title);
    setFormPhase(t.phase);
    setFormStatus(t.status);
    setFormPriority(t.priority);
    setFormProgress(String(t.progress));
    setFormEstHours(String(t.estimatedHours));
    setFormLoggedHours(String(t.loggedHours));
    setFormStartDate(t.startDate);
    setFormDueDate(t.dueDate);
    setFormDesc(t.description ?? "");
    setFormDailyNote(t.lastDailyUpdate ?? "");
    setModalOpen(true);
  }

  async function saveTask(e: React.FormEvent) {
    e.preventDefault();
    if (!formTitle.trim() || !formBidId) return;
    setSaving(true);
    try {
      const payload = {
        ...(editingTask ? {} : { bidId: Number(formBidId) }),
        assigneeId: formAssigneeId ? Number(formAssigneeId) : null,
        title: formTitle.trim(),
        phase: formPhase,
        status: formStatus,
        priority: formPriority,
        progress: Number(formProgress) || 0,
        estimatedHours: Number(formEstHours) || 4,
        loggedHours: Number(formLoggedHours) || 0,
        startDate: formStartDate,
        dueDate: formDueDate,
        description: formDesc.trim() || null,
        lastDailyUpdate: formDailyNote.trim() || null,
      };
      const res = await fetch(editingTask ? `/api/tasks/${editingTask.id}` : "/api/tasks", {
        method: editingTask ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error();
      notify(editingTask ? "Task updated & alerts refreshed." : "New task assigned.");
      setModalOpen(false);
      bumpRefresh();
    } catch {
      notify("Could not save task.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function patchTask(id: number, patch: Record<string, unknown>, message?: string) {
    try {
      const res = await fetch(`/api/tasks/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error();
      if (message) notify(message);
      bumpRefresh();
    } catch {
      notify("Failed to update task.", "error");
    }
  }

  async function deleteTask(t: TaskItem) {
    if (!window.confirm(`Delete task "${t.title}"?`)) return;
    const res = await fetch(`/api/tasks/${t.id}`, { method: "DELETE" });
    if (res.ok) {
      notify("Task removed.");
      bumpRefresh();
    }
  }

  const counts = useMemo(() => {
    const active = tasks.filter((t) => t.bidActive);
    return {
      active: active.length,
      overdue: active.filter((t) => t.status !== "Completed" && t.daysRemaining < 0).length,
      today: active.filter((t) => t.status !== "Completed" && t.daysRemaining === 0).length,
      week: active.filter((t) => t.status !== "Completed" && t.daysRemaining <= 7).length,
      blocked: active.filter((t) => t.status === "Blocked").length,
      all: tasks.length,
    };
  }, [tasks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (quickFilter === "active" && !t.bidActive) return false;
      if (quickFilter === "overdue" && !(t.bidActive && t.status !== "Completed" && t.daysRemaining < 0))
        return false;
      if (quickFilter === "today" && !(t.bidActive && t.status !== "Completed" && t.daysRemaining === 0))
        return false;
      if (quickFilter === "week" && !(t.bidActive && t.status !== "Completed" && t.daysRemaining <= 7))
        return false;
      if (quickFilter === "blocked" && !(t.bidActive && t.status === "Blocked")) return false;
      if (assigneeFilter !== "all" && String(t.assigneeId) !== assigneeFilter) return false;
      if (bidFilter !== "all" && String(t.bidId) !== bidFilter) return false;
      if (q) {
        return (
          t.title.toLowerCase().includes(q) ||
          t.bidCode.toLowerCase().includes(q) ||
          (t.assignee?.name ?? "").toLowerCase().includes(q) ||
          (t.lastDailyUpdate ?? "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [tasks, quickFilter, assigneeFilter, bidFilter, search]);

  if (loading) return <PageSkeleton />;

  return (
    <div className="space-y-4">
      {/* Daily Monitoring Filter Pills + View Switcher */}
      <Card className="p-3.5 space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: "active", label: "Active Bids", count: counts.active, tone: "slate" },
                { key: "overdue", label: "Overdue", count: counts.overdue, tone: "rose" },
                { key: "today", label: "Due Today", count: counts.today, tone: "amber" },
                { key: "week", label: "Due ≤ 7d", count: counts.week, tone: "blue" },
                { key: "blocked", label: "Blocked", count: counts.blocked, tone: "rose" },
                { key: "all", label: "All History", count: counts.all, tone: "slate" },
              ] as const
            ).map((f) => {
              const selected = quickFilter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setQuickFilter(f.key)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap",
                    selected
                      ? f.tone === "rose"
                        ? "border-rose-600 bg-rose-600 text-white"
                        : f.tone === "amber"
                          ? "border-amber-600 bg-amber-600 text-white"
                          : "border-blue-600 bg-blue-600 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  )}
                >
                  {f.label}
                  <span
                    className={cn(
                      "rounded-full px-1.5 text-[10px] tabular-nums",
                      selected ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                    )}
                  >
                    {f.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium",
                  viewMode === "list" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"
                )}
              >
                <List className="h-3.5 w-3.5" />
                List
              </button>
              <button
                type="button"
                onClick={() => setViewMode("board")}
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium",
                  viewMode === "board" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"
                )}
              >
                <Kanban className="h-3.5 w-3.5" />
                Board
              </button>
            </div>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Assign Task
            </button>
          </div>
        </div>

        {/* Second row: Member avatar strip + Bid & Search filters */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAssigneeFilter("all")}
              className={cn(
                "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                assigneeFilter === "all"
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              )}
            >
              All Team
            </button>
            {members.map((m) => {
              const selected = assigneeFilter === String(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setAssigneeFilter(selected ? "all" : String(m.id))}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border pl-1 pr-2.5 py-0.5 text-[11px] font-medium transition-colors",
                    selected
                      ? "border-blue-600 bg-blue-50 text-blue-800"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  )}
                >
                  <Avatar src={m.avatarUrl} name={m.name} size="xs" />
                  {m.name.split(" ")[0]}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <select
              value={bidFilter}
              onChange={(e) => setBidFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none max-w-[210px]"
            >
              <option value="all">All Bids</option>
              {bids.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {b.title.slice(0, 26)}
                </option>
              ))}
            </select>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tasks..."
                className="w-44 rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="h-5 w-5" />}
          title="No tasks match these filters"
          description="Try switching the daily monitoring tab or assign a new individual task."
        />
      ) : viewMode === "list" ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-3 pl-4 pr-3">Task & Daily Note</th>
                  <th className="px-3 py-3">Bid / Phase</th>
                  <th className="px-3 py-3">Assignee</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3 w-40">Progress</th>
                  <th className="px-3 py-3 text-right">Hours</th>
                  <th className="px-3 py-3">Due Date</th>
                  <th className="sticky right-0 bg-slate-50 py-3 pl-2 pr-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((t) => (
                  <tr key={t.id} className="group hover:bg-slate-50 transition-colors">
                    <td className="py-3 pl-4 pr-3 min-w-[220px] max-w-[300px]">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            "font-semibold",
                            t.status === "Completed" ? "text-slate-400 line-through" : "text-slate-900"
                          )}
                        >
                          {t.title}
                        </span>
                        <PriorityBadge priority={t.priority} />
                      </div>
                      {t.lastDailyUpdate && (
                        <div className="mt-1 flex items-start gap-1 text-[11px] text-slate-500">
                          <MessageSquare className="h-3 w-3 mt-0.5 shrink-0 text-slate-400" />
                          <span className="line-clamp-1">{t.lastDailyUpdate}</span>
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <Link
                        href={`/bids/${t.bidId}`}
                        className="font-mono text-[11px] font-semibold text-blue-700 hover:underline block"
                      >
                        {t.bidCode}
                      </Link>
                      <span className="text-[10px] text-slate-500">{t.phase}</span>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <select
                        value={t.assigneeId ?? ""}
                        onChange={(e) =>
                          void patchTask(
                            t.id,
                            { assigneeId: e.target.value ? Number(e.target.value) : null },
                            "Task reassigned."
                          )
                        }
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700 focus:border-blue-500 focus:outline-none"
                      >
                        <option value="">Unassigned</option>
                        {members.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <select
                        value={t.status}
                        onChange={(e) =>
                          void patchTask(t.id, { status: e.target.value }, `Status set to ${e.target.value}.`)
                        }
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
                      >
                        {TASK_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={t.progress}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setTasks((prev) =>
                              prev.map((row) => (row.id === t.id ? { ...row, progress: val } : row))
                            );
                          }}
                          onMouseUp={(e) =>
                            void patchTask(t.id, { progress: Number((e.target as HTMLInputElement).value) })
                          }
                          onTouchEnd={(e) =>
                            void patchTask(t.id, { progress: Number((e.target as HTMLInputElement).value) })
                          }
                          className="w-24 accent-blue-600 cursor-pointer"
                        />
                        <span className="text-[11px] font-mono font-medium text-slate-700 tabular-nums w-8 text-right">
                          {t.progress}%
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                      {t.loggedHours}/{t.estimatedHours}h
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <CountdownBadge days={t.daysRemaining} closed={t.status === "Completed"} />
                      <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                        {formatCompactDate(t.dueDate)}
                      </div>
                    </td>
                    <td className="sticky right-0 bg-white py-3 pl-2 pr-4 text-right whitespace-nowrap group-hover:bg-slate-50">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(t)}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                          title="Edit task / log daily update"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteTask(t)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Delete task"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        /* Kanban Board View */
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {TASK_STATUSES.map((col) => {
            const colTasks = filtered.filter((t) => t.status === col);
            return (
              <div
                key={col}
                className="flex flex-col rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 min-h-[380px]"
              >
                <div className="flex items-center justify-between px-1.5 py-1.5 mb-2">
                  <TaskStatusBadge status={col} />
                  <span className="text-xs font-semibold text-slate-500 tabular-nums">
                    {colTasks.length}
                  </span>
                </div>
                <div className="space-y-2 flex-1">
                  {colTasks.map((t) => (
                    <div
                      key={t.id}
                      onClick={() => openEdit(t)}
                      className="cursor-pointer rounded-lg border border-slate-200 bg-white p-3 shadow-2xs hover:border-blue-300 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-mono text-[10px] font-semibold text-blue-700">
                          {t.bidCode}
                        </span>
                        <PriorityBadge priority={t.priority} />
                      </div>
                      <p className="mt-1.5 text-xs font-semibold text-slate-900 leading-snug">
                        {t.title}
                      </p>
                      <div className="mt-2.5">
                        <ProgressBar value={t.progress} size="xs" />
                      </div>
                      <div className="mt-2.5 flex items-center justify-between">
                        {t.assignee ? (
                          <div className="flex items-center gap-1.5">
                            <Avatar src={t.assignee.avatarUrl} name={t.assignee.name} size="xs" />
                            <span className="text-[11px] text-slate-600">
                              {t.assignee.name.split(" ")[0]}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-400">Unassigned</span>
                        )}
                        <CountdownBadge days={t.daysRemaining} closed={t.status === "Completed"} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Task Create/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">
                {editingTask ? "Update Task & Daily Progress" : "Assign New Bid Task"}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={saveTask} className="p-5 space-y-3.5 max-h-[80vh] overflow-y-auto">
              {!editingTask && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Bid *</label>
                  <select
                    required
                    value={formBidId}
                    onChange={(e) => setFormBidId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    {bids.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} — {b.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Task Title *</label>
                <input
                  required
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. Complete Pricing Workbook Formula Audit"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Assignee</label>
                  <select
                    value={formAssigneeId}
                    onChange={(e) => setFormAssigneeId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                  >
                    <option value="">Unassigned</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Phase</label>
                  <select
                    value={formPhase}
                    onChange={(e) => setFormPhase(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                  >
                    {TASK_PHASES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={formStatus}
                    onChange={(e) => {
                      const s = e.target.value;
                      setFormStatus(s);
                      if (s === "Completed") setFormProgress("100");
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                  >
                    {TASK_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
                  <select
                    value={formPriority}
                    onChange={(e) => setFormPriority(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                  >
                    {PRIORITY_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Progress (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={formProgress}
                    onChange={(e) => setFormProgress(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Start</label>
                  <input
                    type="date"
                    required
                    value={formStartDate}
                    onChange={(e) => setFormStartDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Due Date</label>
                  <input
                    type="date"
                    required
                    value={formDueDate}
                    onChange={(e) => setFormDueDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Est. Hrs</label>
                  <input
                    type="number"
                    step={0.5}
                    min={0.5}
                    value={formEstHours}
                    onChange={(e) => setFormEstHours(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Logged</label>
                  <input
                    type="number"
                    step={0.5}
                    min={0}
                    value={formLoggedHours}
                    onChange={(e) => setFormLoggedHours(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Daily Progress Update Note
                </label>
                <textarea
                  rows={2}
                  value={formDailyNote}
                  onChange={(e) => setFormDailyNote(e.target.value)}
                  placeholder="Today's standup update, blockers, or next deliverable..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Deliverable Description
                </label>
                <textarea
                  rows={2}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="Optional acceptance criteria or section reference..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving ? "Saving..." : editingTask ? "Save Update" : "Create Task"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
