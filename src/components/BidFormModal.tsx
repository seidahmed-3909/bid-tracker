"use client";

import React, { useState } from "react";
import { X, Sparkles } from "lucide-react";
import {
  ALL_BID_STAGES,
  GO_NO_GO_OPTIONS,
  PRIORITY_OPTIONS,
  SECTOR_OPTIONS,
  SUBMISSION_METHODS,
} from "@/lib/constants";
import { offsetDateIso, todayIso } from "@/lib/utils";
import { useWorkspace } from "./WorkspaceProvider";
import type { EnrichedBid } from "@/lib/data-queries";

interface BidFormModalProps {
  open: boolean;
  onClose: () => void;
  existingBid?: EnrichedBid | null;
  onSaved?: (bidId?: number) => void;
}

export function BidFormModal({
  open,
  onClose,
  existingBid = null,
  onSaved,
}: BidFormModalProps) {
  if (!open) return null;
  return (
    <BidFormModalInner
      key={existingBid ? `edit-${existingBid.id}-${existingBid.updatedAt}` : "create"}
      onClose={onClose}
      existingBid={existingBid}
      onSaved={onSaved}
    />
  );
}

function BidFormModalInner({
  onClose,
  existingBid = null,
  onSaved,
}: Omit<BidFormModalProps, "open">) {
  const { members, bumpRefresh, notify } = useWorkspace();
  const isEdit = Boolean(existingBid);

  const [code, setCode] = useState(existingBid?.code ?? "");
  const [title, setTitle] = useState(existingBid?.title ?? "");
  const [client, setClient] = useState(existingBid?.client ?? "");
  const [sector, setSector] = useState<string>(existingBid?.sector ?? "Infrastructure");
  const [contractValue, setContractValue] = useState(
    existingBid ? String(existingBid.contractValue) : "2500000"
  );
  const [goNoGo, setGoNoGo] = useState<string>(existingBid?.goNoGo ?? "Go");
  const [stage, setStage] = useState<string>(existingBid?.stage ?? "Qualification");
  const [priority, setPriority] = useState<string>(existingBid?.priority ?? "High");
  const [winProbability, setWinProbability] = useState(
    existingBid ? String(existingBid.winProbability) : "60"
  );
  const [leadId, setLeadId] = useState<string>(
    existingBid
      ? existingBid.leadId
        ? String(existingBid.leadId)
        : ""
      : members[0]?.id
        ? String(members[0].id)
        : ""
  );
  const [startDate, setStartDate] = useState(existingBid?.startDate ?? todayIso());
  const [clarificationDate, setClarificationDate] = useState(
    existingBid ? existingBid.clarificationDate ?? "" : offsetDateIso(7)
  );
  const [reviewDate, setReviewDate] = useState(
    existingBid ? existingBid.reviewDate ?? "" : offsetDateIso(18)
  );
  const [submissionDate, setSubmissionDate] = useState(
    existingBid?.submissionDate ?? offsetDateIso(24)
  );
  const [submissionMethod, setSubmissionMethod] = useState<string>(
    existingBid?.submissionMethod ?? "e-Procurement Portal"
  );
  const [portalUrl, setPortalUrl] = useState(existingBid?.portalUrl ?? "");
  const [notes, setNotes] = useState(existingBid?.notes ?? "");
  const [autoGenerateChecklist, setAutoGenerateChecklist] = useState(true);
  const [autoGenerateStarterTasks, setAutoGenerateStarterTasks] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!title.trim() || !client.trim()) {
      setError("Bid title and client organization are required.");
      return;
    }
    if (submissionDate < startDate) {
      setError("Submission deadline must be on or after the start date.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...(code.trim() ? { code: code.trim().toUpperCase() } : {}),
        title: title.trim(),
        client: client.trim(),
        sector,
        contractValue: Number(contractValue) || 0,
        goNoGo,
        stage,
        priority,
        winProbability: Number(winProbability) || 50,
        leadId: leadId ? Number(leadId) : null,
        startDate,
        clarificationDate: clarificationDate || null,
        reviewDate: reviewDate || null,
        submissionDate,
        submissionMethod,
        portalUrl: portalUrl.trim() || null,
        notes: notes.trim() || null,
        ...(isEdit ? {} : { autoGenerateChecklist, autoGenerateStarterTasks }),
      };

      const url = isEdit ? `/api/bids/${existingBid!.id}` : "/api/bids";
      const method = isEdit ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to save bid.");
        return;
      }

      notify(
        isEdit
          ? `Updated ${data.bid.code} and re-evaluated deadline alerts.`
          : `Created ${data.bid.code}${autoGenerateChecklist ? " with 12-item readiness checklist" : ""}.`
      );
      bumpRefresh();
      onSaved?.(data.bid.id);
      onClose();
    } catch {
      setError("Network error while saving bid.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-2xl my-8 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isEdit ? `Edit ${existingBid?.code}` : "Register New Bid Opportunity"}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isEdit
                ? "Update master tracker details, stage, or key submission milestones."
                : "Adds to the master tracker, 12-week Gantt timeline, and automatic deadline scanner."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="max-h-[78vh] overflow-y-auto px-6 py-5 space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Bid Code {isEdit ? "" : "(auto if blank)"}
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="BID-2026-049"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Bid / Tender Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. National Smart Grid Metering Rollout"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Client Organization *
              </label>
              <input
                type="text"
                required
                value={client}
                onChange={(e) => setClient(e.target.value)}
                placeholder="e.g. Metro Power & Utilities Authority"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Sector</label>
              <select
                value={sector}
                onChange={(e) => setSector(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                {SECTOR_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Est. Value (USD)
              </label>
              <input
                type="number"
                min={0}
                step={10000}
                value={contractValue}
                onChange={(e) => setContractValue(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Win Prob (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={winProbability}
                onChange={(e) => setWinProbability(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Go / No-Go</label>
              <select
                value={goNoGo}
                onChange={(e) => setGoNoGo(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                {GO_NO_GO_OPTIONS.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                {PRIORITY_OPTIONS.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Stage</label>
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                {ALL_BID_STAGES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Bid Lead</label>
              <select
                value={leadId}
                onChange={(e) => setLeadId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.role})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Submission Channel
              </label>
              <select
                value={submissionMethod}
                onChange={(e) => setSubmissionMethod(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                {SUBMISSION_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Start Date *
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Q&A Cutoff
              </label>
              <input
                type="date"
                value={clarificationDate}
                onChange={(e) => setClarificationDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Red Team Date
              </label>
              <input
                type="date"
                value={reviewDate}
                onChange={(e) => setReviewDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-rose-700 mb-1">
                Submission Due *
              </label>
              <input
                type="date"
                required
                value={submissionDate}
                onChange={(e) => setSubmissionDate(e.target.value)}
                className="w-full rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs font-mono focus:border-rose-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Portal URL (optional)
            </label>
            <input
              type="text"
              value={portalUrl}
              onChange={(e) => setPortalUrl(e.target.value)}
              placeholder="https://procurement.client.example/rfp"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Executive Notes & Win Strategy
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Key evaluation criteria, teaming notes, or submission constraints..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          {!isEdit && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-900">
                <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                Automated Bid Provisioning
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoGenerateChecklist}
                  onChange={(e) => setAutoGenerateChecklist(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                Auto-create 12-item standard submission readiness checklist across 5 gates
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoGenerateStarterTasks}
                  onChange={(e) => setAutoGenerateStarterTasks(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                Auto-assign 5 starter phase tasks mapped across the 12-week Gantt timeline
              </label>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {submitting ? "Saving..." : isEdit ? "Save Changes" : "Create Bid"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
