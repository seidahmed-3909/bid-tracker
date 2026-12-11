"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  X,
  Bell,
  RefreshCw,
  AlertTriangle,
  Clock,
  Info,
  Check,
  AlarmClock,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import { useWorkspace } from "./WorkspaceProvider";
import { cn, formatDateTime, formatCountdownLabel, offsetDateIso } from "@/lib/utils";
import { Avatar } from "./ui";

export function AlertsDrawer() {
  const {
    alertsDrawerOpen,
    setAlertsDrawerOpen,
    activeAlerts,
    alertSummary,
    lastScanAt,
    scanning,
    runAlertScan,
    activeUser,
    bumpRefresh,
    notify,
  } = useWorkspace();

  const [busyId, setBusyId] = useState<number | null>(null);

  if (!alertsDrawerOpen) return null;

  async function updateAlert(id: number, status: "Acknowledged" | "Snoozed" | "Resolved") {
    setBusyId(id);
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
      notify(
        status === "Acknowledged"
          ? "Alert acknowledged."
          : status === "Snoozed"
            ? "Alert snoozed for 24 hours."
            : "Alert marked resolved."
      );
      bumpRefresh();
    } catch {
      notify("Could not update alert status.", "error");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[1px]">
      <div
        className="flex-1"
        onClick={() => setAlertsDrawerOpen(false)}
        aria-hidden="true"
      />
      <aside className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
              <Bell className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Automatic Deadline Alerts
              </h2>
              <p className="text-[11px] text-slate-500">
                Last daily check: {formatDateTime(lastScanAt)}
              </p>
            </div>
          </div>
          <button
            onClick={() => setAlertsDrawerOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 font-medium text-rose-700 tabular-nums">
              {alertSummary.criticalCount} Critical
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 font-medium text-amber-700 tabular-nums">
              {alertSummary.warningCount} Warning
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-2 py-0.5 font-medium text-blue-700 tabular-nums">
              {alertSummary.infoCount} Info
            </span>
          </div>
          <button
            onClick={() => void runAlertScan()}
            disabled={scanning}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={cn("h-3 w-3", scanning && "animate-spin")} />
            {scanning ? "Scanning" : "Re-scan"}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {activeAlerts.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <CheckCircle2 className="h-10 w-10 text-emerald-500 mb-2" />
              <p className="text-sm font-medium text-slate-900">All caught up!</p>
              <p className="text-xs text-slate-500 mt-1">
                No active unacknowledged deadline alerts right now.
              </p>
            </div>
          ) : (
            activeAlerts.map((alert) => {
              const isCrit = alert.severity === "Critical";
              const isWarn = alert.severity === "Warning";
              return (
                <div key={alert.id} className="p-4 hover:bg-slate-50/70 transition-colors">
                  <div className="flex items-start gap-2.5">
                    <span
                      className={cn(
                        "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
                        isCrit
                          ? "bg-rose-100 text-rose-600"
                          : isWarn
                            ? "bg-amber-100 text-amber-600"
                            : "bg-blue-100 text-blue-600"
                      )}
                    >
                      {isCrit ? (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      ) : isWarn ? (
                        <Clock className="h-3.5 w-3.5" />
                      ) : (
                        <Info className="h-3.5 w-3.5" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono font-medium text-slate-500">
                          {alert.entityType} {alert.bidCode ? `· ${alert.bidCode}` : ""}
                        </span>
                        <span
                          className={cn(
                            "text-[10px] font-mono font-semibold uppercase tracking-wide",
                            isCrit
                              ? "text-rose-700"
                              : isWarn
                                ? "text-amber-700"
                                : "text-blue-700"
                          )}
                        >
                          {formatCountdownLabel(alert.daysRemaining)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs font-semibold text-slate-900 leading-snug">
                        {alert.title}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-600 leading-relaxed">
                        {alert.message}
                      </p>
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {alert.ownerName && (
                            <>
                              <Avatar
                                src={alert.ownerAvatar}
                                name={alert.ownerName}
                                size="xs"
                              />
                              <span className="text-[11px] text-slate-500 truncate">
                                {alert.ownerName}
                              </span>
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            disabled={busyId === alert.id}
                            onClick={() => void updateAlert(alert.id, "Snoozed")}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                            title="Snooze for 24 hours"
                          >
                            <AlarmClock className="h-3 w-3" />
                            1d
                          </button>
                          <button
                            disabled={busyId === alert.id}
                            onClick={() => void updateAlert(alert.id, "Acknowledged")}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200"
                          >
                            <Check className="h-3 w-3" />
                            Ack
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="border-t border-slate-200 bg-slate-50 px-5 py-3">
          <Link
            href="/alerts"
            onClick={() => setAlertsDrawerOpen(false)}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            Open Alert Center & Automation Rules
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </aside>
    </div>
  );
}
