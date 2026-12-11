"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";

export interface MemberLite {
  id: number;
  name: string;
  role: string;
  department: string;
  email: string;
  avatarUrl: string;
  avatarInitials: string;
  colorHex: string;
  weeklyCapacityHours: number;
  status: string;
}

export interface AlertItem {
  id: number;
  ruleKey: string;
  dedupeKey: string;
  entityType: string;
  entityId: number;
  bidId: number | null;
  bidCode: string | null;
  bidTitle: string | null;
  ownerId: number | null;
  ownerName: string | null;
  ownerAvatar: string | null;
  severity: "Critical" | "Warning" | "Info";
  title: string;
  message: string;
  dueDate: string;
  daysRemaining: number;
  status: "Active" | "Acknowledged" | "Snoozed" | "Resolved";
  snoozedUntil: string | null;
  acknowledgedByName?: string | null;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  updatedAt: string;
}

export interface AlertSummary {
  activeCount: number;
  criticalCount: number;
  warningCount: number;
  infoCount: number;
  acknowledgedCount: number;
  snoozedCount: number;
  resolvedCount: number;
}

interface Toast {
  id: number;
  message: string;
  tone: "success" | "error" | "info";
}

interface WorkspaceContextValue {
  members: MemberLite[];
  activeUser: MemberLite | null;
  setActiveUserId: (id: number) => void;
  alertSummary: AlertSummary;
  activeAlerts: AlertItem[];
  lastScanAt: string | null;
  scanning: boolean;
  runAlertScan: () => Promise<void>;
  refreshGlobal: () => Promise<void>;
  refreshVersion: number;
  bumpRefresh: () => void;
  notify: (message: string, tone?: "success" | "error" | "info") => void;
  newBidModalOpen: boolean;
  setNewBidModalOpen: (v: boolean) => void;
  alertsDrawerOpen: boolean;
  setAlertsDrawerOpen: (v: boolean) => void;
}

const defaultSummary: AlertSummary = {
  activeCount: 0,
  criticalCount: 0,
  warningCount: 0,
  infoCount: 0,
  acknowledgedCount: 0,
  snoozedCount: 0,
  resolvedCount: 0,
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [members, setMembers] = useState<MemberLite[]>([]);
  const [activeUserId, setActiveUserIdState] = useState<number | null>(null);
  const [alertSummary, setAlertSummary] = useState<AlertSummary>(defaultSummary);
  const [activeAlerts, setActiveAlerts] = useState<AlertItem[]>([]);
  const [lastScanAt, setLastScanAt] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [newBidModalOpen, setNewBidModalOpen] = useState(false);
  const [alertsDrawerOpen, setAlertsDrawerOpen] = useState(false);

  const notify = useCallback((message: string, tone: "success" | "error" | "info" = "success") => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const setActiveUserId = useCallback((id: number) => {
    setActiveUserIdState(id);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("bidpulse_active_user", String(id));
    }
  }, []);

  const refreshGlobal = useCallback(async () => {
    try {
      const res = await fetch("/api/alerts?status=Active", { cache: "no-store" });
      if (res.status === 401) {
        // Session expired: reload so the sign-in check sends us to /login.
        window.location.reload();
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      if (data.summary) setAlertSummary(data.summary);
      if (Array.isArray(data.alerts)) setActiveAlerts(data.alerts);
      if (Array.isArray(data.members) && data.members.length > 0) {
        setMembers(data.members);
        setActiveUserIdState((prev) => {
          if (prev && data.members.some((m: MemberLite) => m.id === prev)) return prev;
          if (typeof window !== "undefined") {
            const saved = Number(window.localStorage.getItem("bidpulse_active_user"));
            if (saved && data.members.some((m: MemberLite) => m.id === saved)) return saved;
          }
          return data.members[0].id;
        });
      }
      if (Array.isArray(data.logs) && data.logs[0]?.scannedAt) {
        setLastScanAt(data.logs[0].scannedAt);
      }
    } catch {
      // ignore transient network error
    }
  }, []);

  const bumpRefresh = useCallback(() => {
    setRefreshVersion((v) => v + 1);
    void refreshGlobal();
  }, [refreshGlobal]);

  const runAlertScan = useCallback(async () => {
    setScanning(true);
    try {
      const res = await fetch("/api/alerts/scan", { method: "POST" });
      if (!res.ok) throw new Error("Scan failed");
      const data = await res.json();
      const r = data.result;
      await refreshGlobal();
      setRefreshVersion((v) => v + 1);
      notify(
        `Daily alert scan complete: ${r.activeTotal} active (${r.criticalTotal} critical) · ${r.alertsCreated} new, ${r.alertsResolved} auto-resolved.`,
        r.criticalTotal > 0 ? "info" : "success"
      );
    } catch {
      notify("Failed to run automatic deadline alert scan.", "error");
    } finally {
      setScanning(false);
    }
  }, [notify, refreshGlobal]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/alerts?status=Active", { cache: "no-store" })
      .then((res) => {
        if (res.status === 401) {
          window.location.reload();
          return null;
        }
        return res.ok ? res.json() : null;
      })
      .then((data) => {
        if (cancelled || !data) return;
        if (data.summary) setAlertSummary(data.summary);
        if (Array.isArray(data.alerts)) setActiveAlerts(data.alerts);
        if (Array.isArray(data.members) && data.members.length > 0) {
          setMembers(data.members);
          setActiveUserIdState((prev) => {
            if (prev && data.members.some((m: MemberLite) => m.id === prev)) return prev;
            if (typeof window !== "undefined") {
              const saved = Number(window.localStorage.getItem("bidpulse_active_user"));
              if (saved && data.members.some((m: MemberLite) => m.id === saved)) return saved;
            }
            return data.members[0].id;
          });
        }
        if (Array.isArray(data.logs) && data.logs[0]?.scannedAt) {
          setLastScanAt(data.logs[0].scannedAt);
        }
      })
      .catch(() => {});

    // Subtle background daily-monitoring pulse every 5 minutes
    const timer = setInterval(() => {
      void refreshGlobal();
    }, 300_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [refreshGlobal]);

  const activeUser =
    members.find((m) => m.id === activeUserId) ?? members[0] ?? null;

  return (
    <WorkspaceContext.Provider
      value={{
        members,
        activeUser,
        setActiveUserId,
        alertSummary,
        activeAlerts,
        lastScanAt,
        scanning,
        runAlertScan,
        refreshGlobal,
        refreshVersion,
        bumpRefresh,
        notify,
        newBidModalOpen,
        setNewBidModalOpen,
        alertsDrawerOpen,
        setAlertsDrawerOpen,
      }}
    >
      {children}

      {/* Toast stack */}
      <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 max-w-sm pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="pointer-events-auto flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-800 shadow-lg"
          >
            {toast.tone === "success" ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : toast.tone === "error" ? (
              <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
            ) : (
              <Info className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
            )}
            <span className="leading-relaxed flex-1">{toast.message}</span>
            <button
              onClick={() => setToasts((p) => p.filter((t) => t.id !== toast.id))}
              className="text-slate-400 hover:text-slate-600"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return ctx;
}
