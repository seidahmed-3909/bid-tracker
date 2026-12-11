"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  addDays,
  addWeeks,
  differenceInCalendarDays,
  format,
  parseISO,
  startOfDay,
  startOfWeek,
} from "date-fns";
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  X,
} from "lucide-react";
import { Avatar, Card, PageSkeleton } from "@/components/ui";
import { useWorkspace, type MemberLite } from "@/components/WorkspaceProvider";
import type { EnrichedBid } from "@/lib/data-queries";
import { ACTIVE_BID_STAGES, STAGE_COLORS } from "@/lib/constants";
import { cn, formatCompactDate, formatCurrency, formatShortDate } from "@/lib/utils";

interface TimelineTask {
  id: number;
  bidId: number;
  title: string;
  phase: string;
  status: string;
  priority: string;
  progress: number;
  startDate: string;
  dueDate: string;
  estimatedHours: number;
  daysRemaining: number;
  assignee: {
    id: number;
    name: string;
    avatarUrl: string;
    avatarInitials: string;
    colorHex: string;
  } | null;
}

interface TimelineBid extends EnrichedBid {
  tasks: TimelineTask[];
}

const TOTAL_WEEKS = 12;
const TOTAL_DAYS = TOTAL_WEEKS * 7; // 84 days

export default function TwelveWeekGanttPage() {
  const { refreshVersion, bumpRefresh, notify } = useWorkspace();
  const [bids, setBids] = useState<TimelineBid[]>([]);
  const [members, setMembers] = useState<MemberLite[]>([]);
  const [loading, setLoading] = useState(true);

  const [weekOffset, setWeekOffset] = useState(-1); // Start 1 week before current Monday so active work & full 12-week horizon shine
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const [leadFilter, setLeadFilter] = useState("all");
  const [stageFilter, setStageFilter] = useState("all");
  const [showClosed, setShowClosed] = useState(false);

  // Reschedule modal
  const [rescheduleBid, setRescheduleBid] = useState<TimelineBid | null>(null);
  const [editStart, setEditStart] = useState("");
  const [editClarification, setEditClarification] = useState("");
  const [editReview, setEditReview] = useState("");
  const [editSubmission, setEditSubmission] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/timeline", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        const loaded: TimelineBid[] = data.bids ?? [];
        setBids(loaded);
        setMembers(data.members ?? []);
        setExpandedIds((prev) => {
          if (prev.size > 0) return prev;
          const firstTwo = loaded.filter((b) => b.isActive).slice(0, 2).map((b) => b.id);
          return new Set(firstTwo);
        });
      })
      .catch(() => {
        if (!cancelled) notify("Failed to load 12-week Gantt timeline.", "error");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [notify, refreshVersion]);

  const today = useMemo(() => startOfDay(new Date()), []);
  const windowStart = useMemo(() => {
    const baseMonday = startOfWeek(today, { weekStartsOn: 1 });
    return addWeeks(baseMonday, weekOffset);
  }, [today, weekOffset]);

  const windowEnd = useMemo(() => addDays(windowStart, TOTAL_DAYS - 1), [windowStart]);

  const weeks = useMemo(() => {
    return Array.from({ length: TOTAL_WEEKS }, (_, idx) => {
      const start = addDays(windowStart, idx * 7);
      const end = addDays(start, 6);
      const isCurrentWeek =
        differenceInCalendarDays(today, start) >= 0 &&
        differenceInCalendarDays(today, end) <= 0;
      return {
        index: idx,
        label: `W${idx + 1}`,
        dateLabel: format(start, "MMM d"),
        monthLabel: format(start, "MMM yyyy"),
        start,
        isCurrentWeek,
      };
    });
  }, [windowStart, today]);

  const todayOffsetDays = differenceInCalendarDays(today, windowStart);
  const todayPct = ((todayOffsetDays + 0.5) / TOTAL_DAYS) * 100;
  const showTodayLine = todayOffsetDays >= 0 && todayOffsetDays < TOTAL_DAYS;

  const visibleBids = useMemo(() => {
    return bids.filter((b) => {
      if (!showClosed && !b.isActive) return false;
      if (leadFilter !== "all" && String(b.leadId) !== leadFilter) return false;
      if (stageFilter !== "all" && b.stage !== stageFilter) return false;
      return true;
    });
  }, [bids, showClosed, leadFilter, stageFilter]);

  function toggleExpand(id: number) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function getBarPosition(startIso: string, endIso: string) {
    const s = differenceInCalendarDays(parseISO(startIso), windowStart);
    const e = differenceInCalendarDays(parseISO(endIso), windowStart) + 1;
    const clampedStart = Math.max(0, s);
    const clampedEnd = Math.min(TOTAL_DAYS, e);
    if (clampedEnd <= 0 || clampedStart >= TOTAL_DAYS) {
      return null;
    }
    const leftPct = (clampedStart / TOTAL_DAYS) * 100;
    const widthPct = Math.max(1.2, ((clampedEnd - clampedStart) / TOTAL_DAYS) * 100);
    return {
      leftPct,
      widthPct,
      clippedLeft: s < 0,
      clippedRight: e > TOTAL_DAYS,
    };
  }

  function getMarkerPct(iso: string | null): number | null {
    if (!iso) return null;
    const d = differenceInCalendarDays(parseISO(iso), windowStart);
    if (d < 0 || d >= TOTAL_DAYS) return null;
    return ((d + 0.5) / TOTAL_DAYS) * 100;
  }

  function openReschedule(bid: TimelineBid) {
    setRescheduleBid(bid);
    setEditStart(bid.startDate);
    setEditClarification(bid.clarificationDate ?? "");
    setEditReview(bid.reviewDate ?? "");
    setEditSubmission(bid.submissionDate);
  }

  async function saveReschedule(e: React.FormEvent) {
    e.preventDefault();
    if (!rescheduleBid) return;
    if (editSubmission < editStart) {
      notify("Submission date cannot be before start date.", "error");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/bids/${rescheduleBid.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startDate: editStart,
          clarificationDate: editClarification || null,
          reviewDate: editReview || null,
          submissionDate: editSubmission,
        }),
      });
      if (!res.ok) throw new Error();
      notify(`Rescheduled ${rescheduleBid.code} — deadline alerts recalculated.`);
      setRescheduleBid(null);
      bumpRefresh();
    } catch {
      notify("Failed to update bid schedule.", "error");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <PageSkeleton />;

  return (
    <div className="space-y-4">
      {/* Controls Bar */}
      <Card className="p-3.5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white">
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w - 4)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 border-r border-slate-200"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev 4W
              </button>
              <button
                type="button"
                onClick={() => setWeekOffset(-1)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50 border-r border-slate-200"
              >
                <Calendar className="h-3.5 w-3.5" />
                Today
              </button>
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w + 4)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Next 4W
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <span className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-mono font-medium text-slate-700 whitespace-nowrap">
              {format(windowStart, "MMM d")} – {format(windowEnd, "MMM d, yyyy")}
            </span>

            <select
              value={leadFilter}
              onChange={(e) => setLeadFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              <option value="all">All Bid Leads</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>

            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              <option value="all">All Stages</option>
              {ACTIVE_BID_STAGES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer ml-1">
              <input
                type="checkbox"
                checked={showClosed}
                onChange={(e) => setShowClosed(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              Include submitted
            </label>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setExpandedIds(new Set(visibleBids.map((b) => b.id)))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <ChevronsUpDown className="h-3.5 w-3.5" />
              Expand All
            </button>
            <button
              type="button"
              onClick={() => setExpandedIds(new Set())}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <ChevronsDownUp className="h-3.5 w-3.5" />
              Collapse
            </button>
          </div>
        </div>

        {/* Legend */}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-100 pt-2.5 text-[11px] text-slate-600">
          {ACTIVE_BID_STAGES.map((st) => (
            <span key={st} className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-xs"
                style={{ backgroundColor: STAGE_COLORS[st]?.bar }}
              />
              {st}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5 ml-auto">
            <span className="inline-block h-2.5 w-2.5 rotate-45 bg-amber-400 ring-1 ring-amber-700/40" />
            Q&A Cutoff
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rotate-45 bg-rose-600 ring-1 ring-white" />
            Submission Due
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-600 font-medium">
            <span className="inline-block h-3 w-0.5 bg-rose-500" />
            Today
          </span>
        </div>
      </Card>

      {/* 12-Week Gantt Grid */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <div className="min-w-[1120px]">
            {/* Header Row */}
            <div className="flex border-b border-slate-200 bg-slate-50/90">
              <div className="sticky left-0 z-20 w-[280px] shrink-0 border-r border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center justify-between">
                <span>Bid / Assigned Tasks</span>
                <span className="font-mono text-[10px] text-slate-400">{visibleBids.length} bids</span>
              </div>
              <div className="relative flex-1 grid grid-cols-12">
                {weeks.map((wk) => (
                  <div
                    key={wk.index}
                    className={cn(
                      "border-r border-slate-200/80 last:border-r-0 px-1.5 py-2 text-center",
                      wk.isCurrentWeek ? "bg-blue-50/70" : ""
                    )}
                  >
                    <div
                      className={cn(
                        "text-[11px] font-bold font-mono",
                        wk.isCurrentWeek ? "text-blue-700" : "text-slate-700"
                      )}
                    >
                      {wk.label}
                    </div>
                    <div className="text-[10px] text-slate-500">{wk.dateLabel}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Body Rows */}
            <div className="relative divide-y divide-slate-100">
              {visibleBids.map((bid) => {
                const expanded = expandedIds.has(bid.id);
                const bar = getBarPosition(bid.startDate, bid.submissionDate);
                const qaPct = getMarkerPct(bid.clarificationDate);
                const subPct = getMarkerPct(bid.submissionDate);
                const stageColor = STAGE_COLORS[bid.stage]?.bar ?? "#2563EB";

                return (
                  <React.Fragment key={bid.id}>
                    {/* Bid Summary Row */}
                    <div className="flex hover:bg-slate-50/70 transition-colors">
                      <div className="sticky left-0 z-10 flex w-[280px] shrink-0 items-center gap-2 border-r border-slate-200 bg-white px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => toggleExpand(bid.id)}
                          className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 shrink-0"
                          aria-label={expanded ? "Collapse tasks" : "Expand tasks"}
                        >
                          {expanded ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                        </button>
                        {bid.lead && (
                          <Avatar src={bid.lead.avatarUrl} name={bid.lead.name} size="xs" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <Link
                              href={`/bids/${bid.id}`}
                              className="font-mono text-[10px] font-bold text-blue-700 hover:underline"
                            >
                              {bid.code}
                            </Link>
                            <span className="text-[10px] text-slate-400 font-mono tabular-nums">
                              {formatCurrency(bid.contractValue, true)}
                            </span>
                          </div>
                          <div className="truncate text-xs font-medium text-slate-900">
                            {bid.title}
                          </div>
                        </div>
                        <span className="text-[10px] font-mono font-semibold text-slate-500 tabular-nums shrink-0">
                          {bid.taskProgressPct}%
                        </span>
                      </div>

                      <div className="relative flex-1 h-[54px]">
                        {/* 12-week background vertical gridlines */}
                        <div className="absolute inset-0 grid grid-cols-12 pointer-events-none">
                          {weeks.map((wk) => (
                            <div
                              key={wk.index}
                              className={cn(
                                "border-r border-slate-100 last:border-r-0 h-full",
                                wk.isCurrentWeek ? "bg-blue-50/25" : ""
                              )}
                            />
                          ))}
                        </div>

                        {/* Vertical TODAY line */}
                        {showTodayLine && (
                          <div
                            className="absolute inset-y-0 z-10 w-[2px] bg-rose-500/80 pointer-events-none"
                            style={{ left: `${todayPct}%` }}
                          />
                        )}

                        {/* Bid Gantt Bar */}
                        {bar && (
                          <button
                            type="button"
                            onClick={() => openReschedule(bid)}
                            title={`${bid.code}: ${bid.title}\n${formatShortDate(bid.startDate)} → ${formatShortDate(bid.submissionDate)}\nStage: ${bid.stage} · Readiness: ${bid.mandatoryReadinessPct}%\nClick to reschedule dates`}
                            style={{
                              left: `${bar.leftPct}%`,
                              width: `${bar.widthPct}%`,
                              backgroundColor: `${stageColor}26`,
                              borderColor: stageColor,
                            }}
                            className={cn(
                              "group absolute top-1/2 -translate-y-1/2 h-7 rounded-md border overflow-hidden text-left transition-shadow hover:shadow-md cursor-pointer z-[5]",
                              bar.clippedLeft && "rounded-l-none border-l-0",
                              bar.clippedRight && "rounded-r-none border-r-0"
                            )}
                          >
                            {/* Progress fill inside bar */}
                            <div
                              style={{
                                width: `${bid.taskProgressPct}%`,
                                backgroundColor: stageColor,
                              }}
                              className="h-full opacity-90 transition-all"
                            />
                            <span
                              className={cn(
                                "absolute inset-0 flex items-center px-2 text-[10px] font-semibold truncate",
                                bid.taskProgressPct > 45 ? "text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]" : "text-slate-800"
                              )}
                            >
                              {bid.code} · {bid.stage}
                            </span>
                          </button>
                        )}

                        {/* Q&A Clarification Milestone Diamond */}
                        {qaPct !== null && (
                          <div
                            title={`Q&A Clarification Cutoff: ${formatShortDate(bid.clarificationDate)}`}
                            style={{ left: `${qaPct}%` }}
                            className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-[12] h-2.5 w-2.5 rotate-45 bg-amber-400 ring-2 ring-white shadow-xs"
                          />
                        )}

                        {/* Submission Deadline Milestone Diamond */}
                        {subPct !== null && (
                          <div
                            title={`Submission Deadline: ${formatShortDate(bid.submissionDate)}`}
                            style={{ left: `${subPct}%` }}
                            className={cn(
                              "absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-[13] h-3 w-3 rotate-45 ring-2 ring-white shadow-sm",
                              bid.isActive ? "bg-rose-600" : "bg-emerald-600"
                            )}
                          />
                        )}
                      </div>
                    </div>

                    {/* Expanded Child Task Rows */}
                    {expanded &&
                      bid.tasks.map((t) => {
                        const tBar = getBarPosition(t.startDate, t.dueDate);
                        const taskColor =
                          t.status === "Completed"
                            ? "#059669"
                            : t.status === "Blocked" || (t.daysRemaining < 0 && bid.isActive)
                              ? "#DC2626"
                              : t.status === "In Review"
                                ? "#4F46E5"
                                : "#3B82F6";

                        return (
                          <div
                            key={t.id}
                            className="flex bg-slate-50/45 hover:bg-slate-50 transition-colors"
                          >
                            <div className="sticky left-0 z-10 flex w-[280px] shrink-0 items-center gap-2 border-r border-slate-200 bg-slate-50/90 pl-9 pr-3 py-1.5">
                              {t.assignee ? (
                                <Avatar
                                  src={t.assignee.avatarUrl}
                                  name={t.assignee.name}
                                  size="xs"
                                  className="h-5 w-5"
                                />
                              ) : (
                                <span className="h-5 w-5 rounded-full bg-slate-200 shrink-0" />
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-[11px] text-slate-700">
                                  {t.title}
                                </div>
                                <div className="text-[9px] text-slate-400">
                                  {t.phase} · {formatCompactDate(t.dueDate)}
                                </div>
                              </div>
                              <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                                {t.progress}%
                              </span>
                            </div>

                            <div className="relative flex-1 h-[38px]">
                              <div className="absolute inset-0 grid grid-cols-12 pointer-events-none">
                                {weeks.map((wk) => (
                                  <div
                                    key={wk.index}
                                    className={cn(
                                      "border-r border-slate-100 last:border-r-0 h-full",
                                      wk.isCurrentWeek ? "bg-blue-50/20" : ""
                                    )}
                                  />
                                ))}
                              </div>

                              {showTodayLine && (
                                <div
                                  className="absolute inset-y-0 z-10 w-[2px] bg-rose-500/70 pointer-events-none"
                                  style={{ left: `${todayPct}%` }}
                                />
                              )}

                              {tBar && (
                                <div
                                  title={`${t.title} (${t.assignee?.name ?? "Unassigned"})\n${t.status} · ${t.progress}%\n${formatShortDate(t.startDate)} → ${formatShortDate(t.dueDate)}`}
                                  style={{
                                    left: `${tBar.leftPct}%`,
                                    width: `${tBar.widthPct}%`,
                                    backgroundColor: `${taskColor}22`,
                                    borderColor: `${taskColor}88`,
                                  }}
                                  className="absolute top-1/2 -translate-y-1/2 h-4 rounded border overflow-hidden z-[4]"
                                >
                                  <div
                                    style={{
                                      width: `${Math.max(6, t.progress)}%`,
                                      backgroundColor: taskColor,
                                    }}
                                    className="h-full"
                                  />
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </div>
        <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2 text-[11px] text-slate-500 flex items-center justify-between">
          <span>Tip: Click any bid bar on the 12-week timeline to reschedule milestones and re-run automatic deadline alerts.</span>
          <span className="font-mono">84-day rolling window (W1–W12)</span>
        </div>
      </Card>

      {/* Reschedule Bid Modal */}
      {rescheduleBid && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Reschedule {rescheduleBid.code}
                </h3>
                <p className="text-[11px] text-slate-500 truncate max-w-[320px]">
                  {rescheduleBid.title}
                </p>
              </div>
              <button
                onClick={() => setRescheduleBid(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={saveReschedule} className="p-5 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Start Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={editStart}
                    onChange={(e) => setEditStart(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Q&A Cutoff
                  </label>
                  <input
                    type="date"
                    value={editClarification}
                    onChange={(e) => setEditClarification(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Red Team Review
                  </label>
                  <input
                    type="date"
                    value={editReview}
                    onChange={(e) => setEditReview(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-rose-700 mb-1">
                    Submission Due *
                  </label>
                  <input
                    type="date"
                    required
                    value={editSubmission}
                    onChange={(e) => setEditSubmission(e.target.value)}
                    className="w-full rounded-lg border border-rose-300 px-2.5 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 text-[11px]">
                <span className="text-slate-500">Quick shift submission:</span>
                {[-3, 3, 7].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() =>
                      setEditSubmission(format(addDays(parseISO(editSubmission), d), "yyyy-MM-dd"))
                    }
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono font-medium text-slate-700 hover:bg-slate-100"
                  >
                    {d > 0 ? `+${d}d` : `${d}d`}
                  </button>
                ))}
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setRescheduleBid(null)}
                  className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving ? "Saving..." : "Update Schedule"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
