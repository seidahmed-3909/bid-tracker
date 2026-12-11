"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  Send,
  Trash2,
  X,
} from "lucide-react";
import {
  Avatar,
  Card,
  CountdownBadge,
  PageSkeleton,
  ProgressBar,
  StageBadge,
} from "@/components/ui";
import { useWorkspace, type MemberLite } from "@/components/WorkspaceProvider";
import type { EnrichedBid } from "@/lib/data-queries";
import { READINESS_CATEGORIES } from "@/lib/constants";
import { cn, formatDateTime, formatShortDate } from "@/lib/utils";

interface ReadinessRow {
  id: number;
  bidId: number;
  category: string;
  itemTitle: string;
  description: string | null;
  isMandatory: boolean;
  status: "Pending" | "In Progress" | "Verified" | "Not Applicable";
  isCompleted: boolean;
  ownerId: number | null;
  owner: { id: number; name: string; avatarUrl: string } | null;
  verifiedBy: { id: number; name: string } | null;
  verifiedAt: string | null;
  evidenceNote: string | null;
}

export default function ReadinessChecklistPage() {
  const { refreshVersion, bumpRefresh, activeUser, notify } = useWorkspace();
  const [bids, setBids] = useState<EnrichedBid[]>([]);
  const [items, setItems] = useState<ReadinessRow[]>([]);
  const [members, setMembers] = useState<MemberLite[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedBidId, setSelectedBidId] = useState<number | null>(null);
  const [showClosed, setShowClosed] = useState(false);

  // Add item modal
  const [addOpen, setAddOpen] = useState(false);
  const [newCategory, setNewCategory] = useState<string>("Technical");
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newMandatory, setNewMandatory] = useState(true);
  const [newOwnerId, setNewOwnerId] = useState("");
  const [savingNoteId, setSavingNoteId] = useState<number | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>({});

  useEffect(() => {
    let cancelled = false;
    fetch("/api/readiness", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        const fetchedBids: EnrichedBid[] = data.bids ?? [];
        setBids(fetchedBids);
        setItems(data.items ?? []);
        setMembers(data.members ?? []);
        setSelectedBidId((prev) => {
          if (prev && fetchedBids.some((b) => b.id === prev)) return prev;
          const active = fetchedBids.filter((b) => b.isActive);
          return active[0]?.id ?? fetchedBids[0]?.id ?? null;
        });
      })
      .catch(() => {
        if (!cancelled) notify("Failed to load submission readiness checklist.", "error");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [notify, refreshVersion]);

  const visibleBids = useMemo(
    () => (showClosed ? bids : bids.filter((b) => b.isActive)),
    [bids, showClosed]
  );

  const selectedBid = useMemo(
    () => bids.find((b) => b.id === selectedBidId) ?? visibleBids[0] ?? null,
    [bids, selectedBidId, visibleBids]
  );

  const selectedItems = useMemo(
    () => (selectedBid ? items.filter((i) => i.bidId === selectedBid.id) : []),
    [items, selectedBid]
  );

  async function updateItem(id: number, patch: Record<string, unknown>, msg?: string) {
    try {
      const res = await fetch(`/api/readiness/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error();
      if (msg) notify(msg);
      bumpRefresh();
    } catch {
      notify("Failed to update checklist item.", "error");
    }
  }

  async function saveEvidence(item: ReadinessRow) {
    const draft = noteDrafts[item.id];
    if (draft === undefined || draft === (item.evidenceNote ?? "")) return;
    setSavingNoteId(item.id);
    await updateItem(item.id, { evidenceNote: draft.trim() || null }, "Evidence note saved.");
    setSavingNoteId(null);
  }

  async function createItem(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBid || !newTitle.trim()) return;
    const res = await fetch("/api/readiness", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bidId: selectedBid.id,
        category: newCategory,
        itemTitle: newTitle.trim(),
        description: newDesc.trim() || null,
        isMandatory: newMandatory,
        ownerId: newOwnerId ? Number(newOwnerId) : activeUser?.id ?? null,
      }),
    });
    if (res.ok) {
      notify("Checklist requirement added.");
      setNewTitle("");
      setNewDesc("");
      setAddOpen(false);
      bumpRefresh();
    } else {
      notify("Failed to add checklist item.", "error");
    }
  }

  async function deleteItem(id: number) {
    if (!window.confirm("Remove this checklist item?")) return;
    const res = await fetch(`/api/readiness/${id}`, { method: "DELETE" });
    if (res.ok) {
      notify("Checklist item deleted.");
      bumpRefresh();
    }
  }

  async function markBidSubmitted() {
    if (!selectedBid) return;
    if (!window.confirm(`Mark ${selectedBid.code} as Submitted?`)) return;
    const res = await fetch(`/api/bids/${selectedBid.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage: "Submitted" }),
    });
    if (res.ok) {
      notify(`${selectedBid.code} released & marked Submitted.`);
      bumpRefresh();
    }
  }

  if (loading) return <PageSkeleton />;

  const pct = selectedBid?.mandatoryReadinessPct ?? 0;
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference * (1 - pct / 100);
  const ringColor =
    pct === 100
      ? "#059669"
      : selectedBid && selectedBid.daysRemaining <= 5 && pct < 80
        ? "#DC2626"
        : pct >= 75
          ? "#2563EB"
          : "#D97706";

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      {/* Left Bid Selector Column */}
      <div className="xl:col-span-4 space-y-3">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Select Bid Gate
              </h2>
              <p className="text-[11px] text-slate-500">{visibleBids.length} bids shown</p>
            </div>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={showClosed}
                onChange={(e) => setShowClosed(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              Show submitted
            </label>
          </div>
          <div className="divide-y divide-slate-100 max-h-[72vh] overflow-y-auto">
            {visibleBids.map((b) => {
              const isSelected = selectedBid?.id === b.id;
              const isGap = b.isActive && b.daysRemaining <= 5 && b.mandatoryReadinessPct < 80;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSelectedBidId(b.id)}
                  className={cn(
                    "w-full text-left px-4 py-3.5 transition-colors",
                    isSelected
                      ? "bg-blue-50/70 border-l-[3px] border-l-blue-600"
                      : "hover:bg-slate-50 border-l-[3px] border-l-transparent"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-blue-700">
                      {b.code}
                    </span>
                    <CountdownBadge days={b.daysRemaining} closed={!b.isActive} closedLabel={b.stage} />
                  </div>
                  <div className="mt-1 text-xs font-semibold text-slate-900 line-clamp-1">
                    {b.title}
                  </div>
                  <div className="mt-2">
                    <ProgressBar
                      value={b.mandatoryReadinessPct}
                      size="xs"
                      tone={isGap ? "rose" : b.mandatoryReadinessPct === 100 ? "emerald" : "auto"}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500">
                    <span>
                      {b.mandatoryCompleted}/{b.mandatoryTotal} mandatory verified
                    </span>
                    {b.isSubmissionReady ? (
                      <span className="font-semibold text-emerald-700">Gate Ready</span>
                    ) : isGap ? (
                      <span className="font-semibold text-rose-600">Readiness Gap</span>
                    ) : (
                      <span>{b.stage}</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Right Categorized Checklist Panel */}
      <div className="xl:col-span-8 space-y-4">
        {selectedBid ? (
          <>
            <Card className="p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                  {/* Readiness Circular Gauge */}
                  <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
                    <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80">
                      <circle
                        cx="40"
                        cy="40"
                        r={radius}
                        stroke="#E2E8F0"
                        strokeWidth="7"
                        fill="none"
                      />
                      <circle
                        cx="40"
                        cy="40"
                        r={radius}
                        stroke={ringColor}
                        strokeWidth="7"
                        strokeLinecap="round"
                        fill="none"
                        strokeDasharray={circumference}
                        strokeDashoffset={strokeOffset}
                        className="transition-all duration-500"
                      />
                    </svg>
                    <span className="absolute text-sm font-bold text-slate-900 tabular-nums">
                      {pct}%
                    </span>
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/bids/${selectedBid.id}`}
                        className="font-mono text-xs font-bold text-blue-700 hover:underline"
                      >
                        {selectedBid.code}
                      </Link>
                      <StageBadge stage={selectedBid.stage} />
                      {selectedBid.isSubmissionReady ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" />
                          Ready to Submit
                        </span>
                      ) : selectedBid.isActive &&
                        selectedBid.daysRemaining <= 5 &&
                        selectedBid.mandatoryReadinessPct < 80 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                          <AlertTriangle className="h-3 w-3" />
                          Critical Readiness Gap
                        </span>
                      ) : null}
                    </div>
                    <h2 className="mt-1 text-base font-bold text-slate-900 leading-snug">
                      {selectedBid.title}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      Due {formatShortDate(selectedBid.submissionDate)} ·{" "}
                      {selectedBid.mandatoryCompleted} of {selectedBid.mandatoryTotal} mandatory
                      gates verified ({selectedBid.readinessCompleted}/{selectedBid.readinessTotal} total)
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setNewOwnerId(activeUser ? String(activeUser.id) : "");
                      setAddOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Gate Item
                  </button>
                  {selectedBid.isActive && selectedBid.mandatoryReadinessPct === 100 && (
                    <button
                      type="button"
                      onClick={() => void markBidSubmitted()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Release & Submit
                    </button>
                  )}
                </div>
              </div>
            </Card>

            {/* Categorized Readiness Gates */}
            {READINESS_CATEGORIES.map((category) => {
              const group = selectedItems.filter((i) => i.category === category);
              if (group.length === 0) return null;
              const applicable = group.filter((i) => i.status !== "Not Applicable");
              const verified = applicable.filter((i) => i.isCompleted).length;
              const complete = applicable.length > 0 && verified === applicable.length;

              return (
                <Card key={category} className="overflow-hidden">
                  <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-5 py-2.5">
                    <div className="flex items-center gap-2">
                      <ClipboardCheck
                        className={cn(
                          "h-4 w-4",
                          complete ? "text-emerald-600" : "text-slate-400"
                        )}
                      />
                      <span className="text-xs font-semibold text-slate-900">{category}</span>
                    </div>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[11px] font-mono font-medium",
                        complete
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-200/70 text-slate-700"
                      )}
                    >
                      {verified}/{applicable.length} verified
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {group.map((item) => {
                      const draftValue =
                        noteDrafts[item.id] !== undefined
                          ? noteDrafts[item.id]
                          : item.evidenceNote ?? "";
                      return (
                        <div key={item.id} className="px-5 py-3.5 hover:bg-slate-50/60 transition-colors">
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                            <div className="flex items-start gap-3 flex-1 min-w-0">
                              <button
                                type="button"
                                disabled={item.status === "Not Applicable"}
                                onClick={() =>
                                  void updateItem(
                                    item.id,
                                    {
                                      isCompleted: !item.isCompleted,
                                      verifiedById: !item.isCompleted
                                        ? activeUser?.id ?? null
                                        : null,
                                    },
                                    !item.isCompleted
                                      ? `Verified "${item.itemTitle}"`
                                      : `Reopened "${item.itemTitle}"`
                                  )
                                }
                                className={cn(
                                  "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors",
                                  item.isCompleted
                                    ? "border-emerald-600 bg-emerald-600 text-white"
                                    : item.status === "Not Applicable"
                                      ? "border-slate-200 bg-slate-100 cursor-not-allowed"
                                      : "border-slate-300 bg-white hover:border-blue-500"
                                )}
                                aria-label={`Toggle verification for ${item.itemTitle}`}
                              >
                                {item.isCompleted && <Check className="h-3.5 w-3.5" />}
                              </button>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={cn(
                                      "text-xs font-semibold",
                                      item.isCompleted
                                        ? "text-slate-500 line-through"
                                        : item.status === "Not Applicable"
                                          ? "text-slate-400"
                                          : "text-slate-900"
                                    )}
                                  >
                                    {item.itemTitle}
                                  </span>
                                  {item.isMandatory ? (
                                    <span className="rounded bg-rose-50 border border-rose-200 px-1.5 py-0.5 text-[10px] font-medium text-rose-700 leading-none">
                                      Mandatory
                                    </span>
                                  ) : (
                                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 leading-none">
                                      Optional
                                    </span>
                                  )}
                                </div>
                                {item.description && (
                                  <p className="mt-0.5 text-[11px] text-slate-500">
                                    {item.description}
                                  </p>
                                )}
                                <div className="mt-2 flex flex-wrap items-center gap-2">
                                  <input
                                    type="text"
                                    value={draftValue}
                                    onChange={(e) =>
                                      setNoteDrafts((p) => ({
                                        ...p,
                                        [item.id]: e.target.value,
                                      }))
                                    }
                                    onBlur={() => void saveEvidence(item)}
                                    placeholder="Add evidence link or sign-off note..."
                                    className="w-full max-w-md rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-700 placeholder:text-slate-400 focus:border-blue-400 focus:outline-none"
                                  />
                                  {savingNoteId === item.id && (
                                    <span className="text-[10px] text-blue-600">Saving...</span>
                                  )}
                                  {item.isCompleted && item.verifiedBy && (
                                    <span className="text-[10px] text-emerald-700">
                                      Verified by {item.verifiedBy.name} ·{" "}
                                      {formatDateTime(item.verifiedAt)}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0 pl-8 sm:pl-0">
                              {item.owner && (
                                <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                                  <Avatar
                                    src={item.owner.avatarUrl}
                                    name={item.owner.name}
                                    size="xs"
                                  />
                                  <span className="hidden md:inline">
                                    {item.owner.name.split(" ")[0]}
                                  </span>
                                </div>
                              )}
                              <select
                                value={item.status}
                                onChange={(e) =>
                                  void updateItem(
                                    item.id,
                                    {
                                      status: e.target.value,
                                      verifiedById:
                                        e.target.value === "Verified"
                                          ? activeUser?.id ?? null
                                          : null,
                                    },
                                    `Gate status set to ${e.target.value}.`
                                  )
                                }
                                className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700"
                              >
                                <option value="Pending">Pending</option>
                                <option value="In Progress">In Progress</option>
                                <option value="Verified">Verified</option>
                                <option value="Not Applicable">N/A</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => void deleteItem(item.id)}
                                className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                title="Delete item"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </Card>
              );
            })}
          </>
        ) : (
          <Card className="p-10 text-center text-xs text-slate-500">
            Select a bid from the left list to inspect its submission readiness checklist.
          </Card>
        )}
      </div>

      {/* Add Custom Gate Item Modal */}
      {addOpen && selectedBid && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-slate-900">
                Add Readiness Gate · {selectedBid.code}
              </h3>
              <button
                onClick={() => setAddOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={createItem} className="p-5 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                  >
                    {READINESS_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Owner</label>
                  <select
                    value={newOwnerId}
                    onChange={(e) => setNewOwnerId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Requirement Title *
                </label>
                <input
                  required
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Subcontractor Letter of Commitment Signed"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Verification standard or document requirement..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newMandatory}
                  onChange={(e) => setNewMandatory(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                Mandatory submission gate (blocks &ldquo;Ready to Submit&rdquo; status)
              </label>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                >
                  Add Item
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
