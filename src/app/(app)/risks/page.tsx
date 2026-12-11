"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import {
  Avatar,
  Card,
  CountdownBadge,
  EmptyState,
  PageSkeleton,
  PriorityBadge,
} from "@/components/ui";
import { useWorkspace, type MemberLite } from "@/components/WorkspaceProvider";
import { RISK_SEVERITIES, RISK_STATUSES, RISK_TYPES } from "@/lib/constants";
import { cn, formatCompactDate, getRiskStatusClasses, offsetDateIso } from "@/lib/utils";

interface RiskRow {
  id: number;
  code: string;
  bidId: number;
  bidCode: string;
  bidTitle: string;
  bidActive: boolean;
  type: "Risk" | "Issue" | "Follow-Up";
  title: string;
  description: string;
  severity: string;
  probability: string;
  status: string;
  ownerId: number | null;
  owner: { id: number; name: string; avatarUrl: string } | null;
  mitigationPlan: string | null;
  followUpDate: string;
  daysRemaining: number;
}

interface BidOption {
  id: number;
  code: string;
  title: string;
  isActive: boolean;
}

export default function RisksRegisterPage() {
  const { refreshVersion, bumpRefresh, notify, activeUser } = useWorkspace();
  const [risks, setRisks] = useState<RiskRow[]>([]);
  const [bids, setBids] = useState<BidOption[]>([]);
  const [members, setMembers] = useState<MemberLite[]>([]);
  const [loading, setLoading] = useState(true);

  const [typeFilter, setTypeFilter] = useState("all");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("open_all");
  const [bidFilter, setBidFilter] = useState("all");
  const [search, setSearch] = useState("");

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RiskRow | null>(null);
  const [formBidId, setFormBidId] = useState("");
  const [formType, setFormType] = useState<string>("Risk");
  const [formTitle, setFormTitle] = useState("");
  const [formDesc, setFormDesc] = useState("");
  const [formSeverity, setFormSeverity] = useState<string>("High");
  const [formProb, setFormProb] = useState<string>("Medium");
  const [formStatus, setFormStatus] = useState<string>("Open");
  const [formOwnerId, setFormOwnerId] = useState("");
  const [formMitigation, setFormMitigation] = useState("");
  const [formFollowUp, setFormFollowUp] = useState(offsetDateIso(2));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/risks", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data) => {
        if (!cancelled) {
          setRisks(data.risks ?? []);
          setBids(data.bids ?? []);
          setMembers(data.members ?? []);
        }
      })
      .catch(() => {
        if (!cancelled) notify("Failed to load risk register.", "error");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [notify, refreshVersion]);

  function openCreate() {
    setEditing(null);
    const activeBid = bids.find((b) => b.isActive) ?? bids[0];
    setFormBidId(activeBid ? String(activeBid.id) : "");
    setFormType("Risk");
    setFormTitle("");
    setFormDesc("");
    setFormSeverity("High");
    setFormProb("Medium");
    setFormStatus("Open");
    setFormOwnerId(activeUser ? String(activeUser.id) : members[0] ? String(members[0].id) : "");
    setFormMitigation("");
    setFormFollowUp(offsetDateIso(2));
    setModalOpen(true);
  }

  function openEdit(r: RiskRow) {
    setEditing(r);
    setFormBidId(String(r.bidId));
    setFormType(r.type);
    setFormTitle(r.title);
    setFormDesc(r.description);
    setFormSeverity(r.severity);
    setFormProb(r.probability);
    setFormStatus(r.status);
    setFormOwnerId(r.ownerId ? String(r.ownerId) : "");
    setFormMitigation(r.mitigationPlan ?? "");
    setFormFollowUp(r.followUpDate);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!formTitle.trim() || !formDesc.trim() || !formBidId) return;
    setSaving(true);
    try {
      const payload = {
        bidId: Number(formBidId),
        type: formType,
        title: formTitle.trim(),
        description: formDesc.trim(),
        severity: formSeverity,
        probability: formProb,
        status: formStatus,
        ownerId: formOwnerId ? Number(formOwnerId) : null,
        mitigationPlan: formMitigation.trim() || null,
        followUpDate: formFollowUp,
      };
      const res = await fetch(editing ? `/api/risks/${editing.id}` : "/api/risks", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error();
      notify(editing ? `Updated ${editing.code}.` : "New register entry logged.");
      setModalOpen(false);
      bumpRefresh();
    } catch {
      notify("Failed to save register entry.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function patchStatus(id: number, status: string) {
    const res = await fetch(`/api/risks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      notify(`Status changed to "${status}".`);
      bumpRefresh();
    }
  }

  async function handleDelete(r: RiskRow) {
    if (!window.confirm(`Delete ${r.code} ("${r.title}")?`)) return;
    const res = await fetch(`/api/risks/${r.id}`, { method: "DELETE" });
    if (res.ok) {
      notify(`Deleted ${r.code}.`);
      bumpRefresh();
    }
  }

  const stats = useMemo(() => {
    const open = risks.filter((r) => r.status !== "Closed");
    return {
      openTotal: open.length,
      highCritical: open.filter((r) => r.severity === "Critical" || r.severity === "High").length,
      escalated: open.filter((r) => r.status === "Escalated").length,
      overdue: open.filter((r) => r.daysRemaining <= 0).length,
    };
  }, [risks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return risks.filter((r) => {
      if (typeFilter !== "all" && r.type !== typeFilter) return false;
      if (severityFilter !== "all" && r.severity !== severityFilter) return false;
      if (statusFilter === "open_all" && r.status === "Closed") return false;
      if (statusFilter !== "all" && statusFilter !== "open_all" && r.status !== statusFilter)
        return false;
      if (bidFilter !== "all" && String(r.bidId) !== bidFilter) return false;
      if (q) {
        return (
          r.code.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          r.bidCode.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [risks, typeFilter, severityFilter, statusFilter, bidFilter, search]);

  if (loading) return <PageSkeleton />;

  return (
    <div className="space-y-4">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="px-4 py-3">
          <div className="text-[11px] font-medium text-slate-500">Open Register Items</div>
          <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">{stats.openTotal}</div>
        </Card>
        <Card className="px-4 py-3">
          <div className="text-[11px] font-medium text-slate-500">Critical / High Severity</div>
          <div className="mt-1 text-xl font-bold text-amber-600 tabular-nums">{stats.highCritical}</div>
        </Card>
        <Card className="px-4 py-3">
          <div className="text-[11px] font-medium text-slate-500">Escalated Blockers</div>
          <div className="mt-1 text-xl font-bold text-rose-600 tabular-nums">{stats.escalated}</div>
        </Card>
        <Card className="px-4 py-3">
          <div className="text-[11px] font-medium text-slate-500">Follow-Ups Due / Overdue</div>
          <div className="mt-1 text-xl font-bold text-rose-600 tabular-nums">{stats.overdue}</div>
        </Card>
      </div>

      {/* Filters */}
      <Card className="p-3.5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              {["all", ...RISK_TYPES].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={cn(
                    "rounded-md px-2.5 py-1 font-medium transition-colors",
                    typeFilter === t
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  {t === "all" ? "All Types" : `${t}s`}
                </button>
              ))}
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              <option value="open_all">All Active (Not Closed)</option>
              <option value="all">All Including Closed</option>
              {RISK_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              <option value="all">Any Severity</option>
              {RISK_SEVERITIES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={bidFilter}
              onChange={(e) => setBidFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 max-w-[190px]"
            >
              <option value="all">All Bids</option>
              {bids.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {b.title.slice(0, 22)}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search register..."
                className="w-44 rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Log Issue / Risk
          </button>
        </div>
      </Card>

      {/* Register Table */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<ShieldAlert className="h-5 w-5" />}
          title="No matching issues, risks, or follow-ups"
          description="Adjust your filters or log a new item for daily escalation monitoring."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-3 pl-4 pr-3">ID / Type</th>
                  <th className="px-3 py-3">Item & Mitigation Plan</th>
                  <th className="px-3 py-3">Bid</th>
                  <th className="px-3 py-3">Severity</th>
                  <th className="px-3 py-3">Owner</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Follow-Up</th>
                  <th className="py-3 pl-2 pr-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70 transition-colors align-top">
                    <td className="py-3.5 pl-4 pr-3 whitespace-nowrap">
                      <div className="font-mono text-[11px] font-bold text-slate-700">{r.code}</div>
                      <span
                        className={cn(
                          "mt-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-medium",
                          r.type === "Issue"
                            ? "bg-rose-50 text-rose-700"
                            : r.type === "Risk"
                              ? "bg-amber-50 text-amber-700"
                              : "bg-indigo-50 text-indigo-700"
                        )}
                      >
                        {r.type}
                      </span>
                    </td>
                    <td className="px-3 py-3.5 min-w-[270px] max-w-[390px]">
                      <div className="font-semibold text-slate-900">{r.title}</div>
                      <p className="mt-0.5 text-[11px] text-slate-600 leading-relaxed">
                        {r.description}
                      </p>
                      {r.mitigationPlan && (
                        <p className="mt-1.5 rounded bg-slate-50 border border-slate-100 px-2 py-1 text-[11px] text-slate-600">
                          <strong className="text-slate-800">Action:</strong> {r.mitigationPlan}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      <Link
                        href={`/bids/${r.bidId}`}
                        className="font-mono text-[11px] font-semibold text-blue-700 hover:underline"
                      >
                        {r.bidCode}
                      </Link>
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      <PriorityBadge priority={r.severity} />
                      <div className="mt-1 text-[10px] text-slate-400">
                        Prob: {r.probability}
                      </div>
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      {r.owner ? (
                        <div className="flex items-center gap-1.5">
                          <Avatar src={r.owner.avatarUrl} name={r.owner.name} size="xs" />
                          <span className="text-slate-700">{r.owner.name.split(" ")[0]}</span>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      <select
                        value={r.status}
                        onChange={(e) => void patchStatus(r.id, e.target.value)}
                        className={cn(
                          "rounded-full border px-2.5 py-1 text-[11px] font-medium focus:outline-none cursor-pointer",
                          getRiskStatusClasses(r.status)
                        )}
                      >
                        {RISK_STATUSES.map((s) => (
                          <option key={s} value={s} className="bg-white text-slate-900">
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      <CountdownBadge
                        days={r.daysRemaining}
                        closed={r.status === "Closed"}
                        closedLabel="Closed"
                      />
                      <div className="mt-0.5 text-[10px] font-mono text-slate-400">
                        {formatCompactDate(r.followUpDate)}
                      </div>
                    </td>
                    <td className="py-3.5 pl-2 pr-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(r)}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                          title="Edit entry"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(r)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Delete entry"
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

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-slate-900">
                {editing ? `Edit ${editing.code}` : "Log Issue, Risk, or Follow-Up"}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-5 space-y-3.5 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                  >
                    {RISK_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Linked Bid *</label>
                  <select
                    required
                    value={formBidId}
                    onChange={(e) => setFormBidId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                  >
                    {bids.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} — {b.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Summary Title *</label>
                <input
                  required
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. Surety bond underwriting delay"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Description / Impact *</label>
                <textarea
                  required
                  rows={2}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="Detail the issue, impact on submission, or required clarification..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Severity</label>
                  <select
                    value={formSeverity}
                    onChange={(e) => setFormSeverity(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                  >
                    {RISK_SEVERITIES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Probability</label>
                  <select
                    value={formProb}
                    onChange={(e) => setFormProb(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                  >
                    {["High", "Medium", "Low"].map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                  >
                    {RISK_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Action Owner</label>
                  <select
                    value={formOwnerId}
                    onChange={(e) => setFormOwnerId(e.target.value)}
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Follow-Up Due Date *
                  </label>
                  <input
                    required
                    type="date"
                    value={formFollowUp}
                    onChange={(e) => setFormFollowUp(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Mitigation / Next Action Plan
                </label>
                <textarea
                  rows={2}
                  value={formMitigation}
                  onChange={(e) => setFormMitigation(e.target.value)}
                  placeholder="Concrete resolution steps, fallback plan, and escalation path..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                >
                  {saving ? "Saving..." : editing ? "Save Changes" : "Log Entry"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
