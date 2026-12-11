"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Download,
  ExternalLink,
  FolderKanban,
  Pencil,
  Plus,
  Search,
  Trash2,
  AlertTriangle,
} from "lucide-react";
import {
  Avatar,
  Card,
  CountdownBadge,
  EmptyState,
  GoNoGoBadge,
  PageSkeleton,
  PriorityBadge,
  ProgressBar,
} from "@/components/ui";
import { BidFormModal } from "@/components/BidFormModal";
import { useWorkspace } from "@/components/WorkspaceProvider";
import type { EnrichedBid } from "@/lib/data-queries";
import { ALL_BID_STAGES, GO_NO_GO_OPTIONS } from "@/lib/constants";
import { formatCompactDate, formatCurrency } from "@/lib/utils";

function MasterTrackerContent() {
  const searchParams = useSearchParams();
  const initialSearch = searchParams.get("search") ?? "";
  const { members, refreshVersion, bumpRefresh, notify, setNewBidModalOpen } = useWorkspace();

  const [bids, setBids] = useState<EnrichedBid[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(initialSearch);
  const [prevInitialSearch, setPrevInitialSearch] = useState(initialSearch);
  if (initialSearch !== prevInitialSearch) {
    setPrevInitialSearch(initialSearch);
    setSearch(initialSearch);
  }
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "closed">("active");
  const [stageFilter, setStageFilter] = useState("all");
  const [leadFilter, setLeadFilter] = useState("all");
  const [goNoGoFilter, setGoNoGoFilter] = useState("all");
  const [dueFilter, setDueFilter] = useState("all");
  const [editingBid, setEditingBid] = useState<EnrichedBid | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/bids", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data) => {
        if (!cancelled) setBids(data.bids ?? []);
      })
      .catch(() => {
        if (!cancelled) notify("Failed to load bid tracker.", "error");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [notify, refreshVersion]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bids.filter((b) => {
      if (statusFilter === "active" && !b.isActive) return false;
      if (statusFilter === "closed" && b.isActive) return false;
      if (stageFilter !== "all" && b.stage !== stageFilter) return false;
      if (leadFilter !== "all" && String(b.leadId) !== leadFilter) return false;
      if (goNoGoFilter !== "all" && b.goNoGo !== goNoGoFilter) return false;
      if (dueFilter !== "all") {
        const n = Number(dueFilter);
        if (!b.isActive || b.daysRemaining > n) return false;
      }
      if (q) {
        return (
          b.code.toLowerCase().includes(q) ||
          b.title.toLowerCase().includes(q) ||
          b.client.toLowerCase().includes(q) ||
          b.sector.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [bids, search, statusFilter, stageFilter, leadFilter, goNoGoFilter, dueFilter]);

  const metrics = useMemo(() => {
    const active = bids.filter((b) => b.isActive);
    const totalVal = filtered.reduce((s, b) => s + b.contractValue, 0);
    const avgReady =
      filtered.length > 0
        ? Math.round(filtered.reduce((s, b) => s + b.mandatoryReadinessPct, 0) / filtered.length)
        : 0;
    const critical = active.filter((b) => b.daysRemaining <= 3).length;
    return {
      activeCount: active.length,
      closedCount: bids.length - active.length,
      totalVal,
      avgReady,
      critical,
    };
  }, [bids, filtered]);

  async function handleInlineStageChange(bidId: number, stage: string) {
    try {
      const res = await fetch(`/api/bids/${bidId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage }),
      });
      if (!res.ok) throw new Error();
      notify(`Bid stage updated to "${stage}".`);
      bumpRefresh();
    } catch {
      notify("Failed to update stage.", "error");
    }
  }

  async function handleDelete(bid: EnrichedBid) {
    if (!window.confirm(`Delete ${bid.code} ("${bid.title}")? This will also remove its tasks, checklist, and alerts.`)) {
      return;
    }
    try {
      const res = await fetch(`/api/bids/${bid.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      notify(`Deleted ${bid.code}.`);
      bumpRefresh();
    } catch {
      notify("Failed to delete bid.", "error");
    }
  }

  async function handleExportCsv() {
    try {
      const res = await fetch("/api/bids/export", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "bidpulse-master-tracker.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      notify("Exported bidpulse-master-tracker.csv.");
    } catch {
      notify("Failed to export CSV.", "error");
    }
  }

  if (loading) return <PageSkeleton />;

  return (
    <div className="space-y-4">
      {/* Compact Stats Bar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="px-4 py-3">
          <div className="text-[11px] font-medium text-slate-500">Showing Bids</div>
          <div className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
            {filtered.length}{" "}
            <span className="text-xs font-normal text-slate-500">
              of {bids.length} total
            </span>
          </div>
        </Card>
        <Card className="px-4 py-3">
          <div className="text-[11px] font-medium text-slate-500">Filtered Pipeline Value</div>
          <div className="mt-1 text-lg font-bold text-slate-900 font-mono tabular-nums">
            {formatCurrency(metrics.totalVal, true)}
          </div>
        </Card>
        <Card className="px-4 py-3">
          <div className="text-[11px] font-medium text-slate-500">Avg Mandatory Readiness</div>
          <div className="mt-1 text-lg font-bold text-emerald-700 tabular-nums">
            {metrics.avgReady}%
          </div>
        </Card>
        <Card className="px-4 py-3">
          <div className="text-[11px] font-medium text-slate-500">Critical (≤ 3 Days)</div>
          <div className="mt-1 text-lg font-bold text-rose-600 tabular-nums">
            {metrics.critical}
          </div>
        </Card>
      </div>

      {/* Toolbar */}
      <Card className="p-3.5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {/* Status tabs */}
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              {(
                [
                  { key: "active", label: `Active (${metrics.activeCount})` },
                  { key: "all", label: `All (${bids.length})` },
                  { key: "closed", label: `Submitted/Closed (${metrics.closedCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                    statusFilter === tab.key
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter code, title, client..."
                className="w-52 rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>

            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              <option value="all">All Stages</option>
              {ALL_BID_STAGES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={leadFilter}
              onChange={(e) => setLeadFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              <option value="all">All Leads</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>

            <select
              value={goNoGoFilter}
              onChange={(e) => setGoNoGoFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              <option value="all">Go / No-Go</option>
              {GO_NO_GO_OPTIONS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>

            <select
              value={dueFilter}
              onChange={(e) => setDueFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              <option value="all">Any Deadline</option>
              <option value="3">Due ≤ 3 days</option>
              <option value="7">Due ≤ 7 days</option>
              <option value="14">Due ≤ 14 days</option>
              <option value="30">Due ≤ 30 days</option>
            </select>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleExportCsv()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => setNewBidModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              New Bid
            </button>
          </div>
        </div>
      </Card>

      {/* Master Tracker Table */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="h-5 w-5" />}
          title="No bids match these filters"
          description="Adjust your search or stage filters, or register a new bid opportunity to track."
          action={
            <button
              onClick={() => {
                setSearch("");
                setStatusFilter("all");
                setStageFilter("all");
                setLeadFilter("all");
                setGoNoGoFilter("all");
                setDueFilter("all");
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Clear all filters
            </button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-3 pl-4 pr-3">Bid / Client</th>
                  <th className="px-3 py-3">Submission</th>
                  <th className="px-3 py-3">Stage</th>
                  <th className="px-3 py-3">Lead</th>
                  <th className="px-3 py-3 text-right">Value / P(Win)</th>
                  <th className="px-3 py-3 w-24">Tasks</th>
                  <th className="px-3 py-3 w-24">Readiness</th>
                  <th className="px-2 py-3 text-center">Risks</th>
                  <th className="sticky right-0 bg-slate-50 py-3 pl-2 pr-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((bid) => (
                  <tr key={bid.id} className="group hover:bg-slate-50 transition-colors">
                    <td className="py-3 pl-4 pr-3 min-w-[210px] max-w-[230px]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          href={`/bids/${bid.id}`}
                          className="font-mono text-[11px] font-semibold text-blue-700 hover:underline"
                        >
                          {bid.code}
                        </Link>
                        <PriorityBadge priority={bid.priority} />
                        <span title="Go / No-Go decision">
                          <GoNoGoBadge value={bid.goNoGo} />
                        </span>
                      </div>
                      <Link
                        href={`/bids/${bid.id}`}
                        className="mt-0.5 block font-semibold text-slate-900 hover:text-blue-700 truncate"
                      >
                        {bid.title}
                      </Link>
                      <div className="text-[11px] text-slate-500 truncate">
                        {bid.client} · {bid.sector}
                      </div>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <CountdownBadge
                        days={bid.daysRemaining}
                        closed={!bid.isActive}
                        closedLabel={bid.stage}
                      />
                      <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                        {formatCompactDate(bid.submissionDate)}
                      </div>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <select
                        value={bid.stage}
                        onChange={(e) => void handleInlineStageChange(bid.id, e.target.value)}
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
                      >
                        {ALL_BID_STAGES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {bid.lead ? (
                        <div className="flex items-center gap-2" title={bid.lead.name}>
                          <Avatar src={bid.lead.avatarUrl} name={bid.lead.name} size="xs" />
                          <span className="text-slate-700 font-medium">
                            {bid.lead.name.split(" ")[0]}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-400">Unassigned</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums">
                      <div className="font-mono font-semibold text-slate-900">
                        {formatCurrency(bid.contractValue, true)}
                      </div>
                      <div className="text-[10px] text-slate-500">{bid.winProbability}% win prob</div>
                    </td>
                    <td className="px-3 py-3">
                      <ProgressBar value={bid.taskProgressPct} size="xs" tone="blue" />
                      <div className="mt-0.5 text-[10px] text-slate-400 tabular-nums">
                        {bid.completedTaskCount}/{bid.taskCount} done
                        {bid.overdueTaskCount > 0 ? ` · ${bid.overdueTaskCount} late` : ""}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <ProgressBar
                        value={bid.mandatoryReadinessPct}
                        size="xs"
                        tone={
                          bid.isActive && bid.daysRemaining <= 5 && bid.mandatoryReadinessPct < 80
                            ? "rose"
                            : "auto"
                        }
                      />
                      <div className="mt-0.5 text-[10px] text-slate-400 tabular-nums">
                        {bid.mandatoryCompleted}/{bid.mandatoryTotal} mandatory
                      </div>
                    </td>
                    <td className="px-2 py-3 text-center whitespace-nowrap">
                      {bid.openRisksCount > 0 ? (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums ${
                            bid.criticalRisksCount > 0
                              ? "border-rose-200 bg-rose-50 text-rose-700"
                              : "border-amber-200 bg-amber-50 text-amber-700"
                          }`}
                        >
                          {bid.criticalRisksCount > 0 && <AlertTriangle className="h-3 w-3" />}
                          {bid.openRisksCount}
                        </span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>
                    {/* Pinned to the right edge so Open / Edit / Delete stay reachable on narrow screens. */}
                    <td className="sticky right-0 bg-white py-3 pl-2 pr-4 text-right whitespace-nowrap group-hover:bg-slate-50">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          href={`/bids/${bid.id}`}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                          title="Open bid workspace"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setEditingBid(bid)}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                          title="Edit bid"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(bid)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Delete bid"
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
      )}

      <BidFormModal
        open={Boolean(editingBid)}
        existingBid={editingBid}
        onClose={() => setEditingBid(null)}
      />
    </div>
  );
}

export default function MasterTrackerPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MasterTrackerContent />
    </Suspense>
  );
}
