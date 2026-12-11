"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  FolderKanban,
  CheckSquare,
  ClipboardCheck,
  GanttChart,
  Users,
  ShieldAlert,
  BellRing,
  Plus,
  RefreshCw,
  Search,
  Menu,
  X,
  ChevronDown,
  LogOut,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import { cn, getAppTimeZoneInfo, todayIso } from "@/lib/utils";
import { useWorkspace } from "./WorkspaceProvider";
import { Avatar } from "./ui";
import { BidFormModal } from "./BidFormModal";
import { AlertsDrawer } from "./AlertsDrawer";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: "alerts";
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/bids", label: "Master Tracker", icon: FolderKanban },
  { href: "/tasks", label: "Tasks & Progress", icon: CheckSquare },
  { href: "/readiness", label: "Readiness Checklist", icon: ClipboardCheck },
  { href: "/timeline", label: "12-Week Gantt", icon: GanttChart },
  { href: "/team", label: "Team Performance", icon: Users },
  { href: "/risks", label: "Risks & Follow-Ups", icon: ShieldAlert },
  { href: "/alerts", label: "Deadline Alerts", icon: BellRing, badge: "alerts" },
];

const PAGE_TITLES: Record<string, { title: string; subtitle: string }> = {
  "/": {
    title: "Management Dashboard",
    subtitle: "Daily bid participation health, readiness, and deadline alerts",
  },
  "/bids": {
    title: "Bid Participation Master Tracker",
    subtitle: "All active and historical tender opportunities with live progress",
  },
  "/tasks": {
    title: "Individual Tasks & Daily Progress",
    subtitle: "Daily assignment monitoring across 6 bid team members",
  },
  "/readiness": {
    title: "Submission Readiness Checklist",
    subtitle: "Pre-submission compliance gates and mandatory sign-off audit",
  },
  "/timeline": {
    title: "12-Week Gantt Timeline",
    subtitle: "Rolling 12-week schedule across bids, phases, and submission cutoffs",
  },
  "/team": {
    title: "Team Member Performance",
    subtitle: "Capacity utilization, on-time completion, and daily standup log",
  },
  "/risks": {
    title: "Issues, Risks & Follow-Up Register",
    subtitle: "Active blockers, mitigation plans, and escalation tracking",
  },
  "/alerts": {
    title: "Automatic Deadline Alerts",
    subtitle: "Live alert queue, automation rules engine, and daily scan history",
  },
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    members,
    activeUser,
    setActiveUserId,
    alertSummary,
    scanning,
    runAlertScan,
    newBidModalOpen,
    setNewBidModalOpen,
    setAlertsDrawerOpen,
  } = useWorkspace();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [authProtected, setAuthProtected] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/status", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { mode?: string } | null) => {
        if (!cancelled && data?.mode === "protected") setAuthProtected(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSignOut() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      // Reloading sends the browser through the sign-in check again.
      window.location.reload();
    }
  }

  const timeZone = getAppTimeZoneInfo();
  const timeZoneLabel = !timeZone.configured
    ? "Not set"
    : timeZone.valid
      ? timeZone.configured
      : `Invalid: ${timeZone.configured}`;
  const timeZoneHint = !timeZone.configured
    ? "Deadlines use each device's own clock (UTC on a hosted server). Set NEXT_PUBLIC_APP_TIMEZONE to pin one zone."
    : timeZone.valid
      ? `Today and all deadline countdowns are computed in ${timeZone.configured}.`
      : "NEXT_PUBLIC_APP_TIMEZONE is not a recognised zone name, so it is being ignored.";

  const meta =
    PAGE_TITLES[pathname] ??
    (pathname.startsWith("/bids/")
      ? { title: "Bid Workspace Detail", subtitle: "Unified tracker, tasks, readiness gates & risks" }
      : PAGE_TITLES["/"]);

  const todayLabel = format(parseISO(todayIso()), "EEE, MMM d, yyyy");

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q) {
      router.push(`/bids?search=${encodeURIComponent(q)}`);
    } else {
      router.push("/bids");
    }
  }

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#0F172A]">
      {/* Mobile overlay */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-[244px] flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:sticky lg:top-0 lg:bottom-auto lg:h-screen lg:self-start lg:translate-x-0 shrink-0",
          mobileNavOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {/* Brand */}
        <div className="flex h-[60px] items-center justify-between border-b border-slate-100 px-5">
          <Link href="/" className="flex items-center gap-2.5 min-w-0">
            <svg
              viewBox="0 0 28 28"
              fill="none"
              className="h-7 w-7 shrink-0"
              aria-hidden="true"
            >
              <rect width="28" height="28" rx="7" fill="#0F172A" />
              <path
                d="M6.5 15.5H10.5L12.5 10L15.5 18.5L17.8 13.5H21.5"
                stroke="#38BDF8"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="21.5" cy="13.5" r="2" fill="#2563EB" />
            </svg>
            <div className="min-w-0">
              <div className="text-sm font-semibold tracking-tight text-slate-900 leading-none">
                BidPulse
              </div>
              <div className="text-[10px] font-medium text-slate-500 mt-1 leading-none">
                Daily Bid Monitoring
              </div>
            </div>
          </Link>
          <button
            onClick={() => setMobileNavOpen(false)}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
          <div className="px-2.5 pb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Workspace
          </div>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileNavOpen(false)}
                className={cn(
                  "flex items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors whitespace-nowrap",
                  active
                    ? "bg-blue-50 text-blue-700"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                )}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      active ? "text-blue-600" : "text-slate-400"
                    )}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge === "alerts" && alertSummary.activeCount > 0 && (
                  <span
                    className={cn(
                      "inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
                      alertSummary.criticalCount > 0
                        ? "bg-rose-600 text-white"
                        : "bg-amber-100 text-amber-800"
                    )}
                  >
                    {alertSummary.activeCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Daily status pill & Active operator switcher */}
        <div className="border-t border-slate-100 p-3 space-y-2.5">
          <div className="rounded-lg bg-slate-50 border border-slate-200/70 px-3 py-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-500">Cadence</span>
              <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Daily Auto-Scan
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
              <span>Team Capacity</span>
              <span className="font-medium text-slate-700">{members.length || 6} Members</span>
            </div>
            <div
              className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500"
              title={timeZoneHint}
            >
              <span className="shrink-0">Time zone</span>
              <span
                className={cn(
                  "truncate font-medium",
                  timeZone.valid ? "text-slate-700" : "text-rose-600"
                )}
              >
                {timeZoneLabel}
              </span>
            </div>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setUserMenuOpen((o) => !o)}
              className="flex w-full items-center gap-2.5 rounded-lg border border-transparent px-2 py-1.5 text-left hover:bg-slate-50 hover:border-slate-200 transition-colors"
            >
              <Avatar
                src={activeUser?.avatarUrl}
                name={activeUser?.name ?? "Elena Rostova"}
                initials={activeUser?.avatarInitials}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-slate-900">
                  {activeUser?.name ?? "Elena Rostova"}
                </div>
                <div className="truncate text-[11px] text-slate-500">
                  {activeUser?.role ?? "Bid Manager"}
                </div>
              </div>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            </button>

            {userMenuOpen && members.length > 0 && (
              <div className="absolute bottom-full left-0 right-0 mb-1.5 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl z-50">
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Active Team Member (Sign-Off)
                </div>
                {members.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setActiveUserId(m.id);
                      setUserMenuOpen(false);
                    }}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors",
                      activeUser?.id === m.id
                        ? "bg-blue-50 text-blue-700 font-medium"
                        : "text-slate-700 hover:bg-slate-50"
                    )}
                  >
                    <Avatar src={m.avatarUrl} name={m.name} size="xs" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{m.name}</div>
                      <div className="truncate text-[10px] text-slate-400">{m.role}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {authProtected && (
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            >
              <LogOut className="h-3.5 w-3.5 text-slate-400" />
              Sign out
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Sticky Header */}
        <header className="sticky top-0 z-30 flex h-[60px] items-center justify-between gap-4 border-b border-slate-200 bg-white/95 backdrop-blur-sm px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-semibold text-slate-900 leading-tight">
                {meta.title}
              </h1>
              <p className="hidden sm:block truncate text-[11px] text-slate-500 mt-0.5">
                {/* The page shell is prebuilt, so the date is filled in by the browser. */}
                <span suppressHydrationWarning>{todayLabel}</span> · {meta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <form onSubmit={handleSearchSubmit} className="hidden xl:block relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search bids or clients..."
                className="w-52 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </form>

            <button
              type="button"
              onClick={() => void runAlertScan()}
              disabled={scanning}
              className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap disabled:opacity-60"
              title="Evaluate automatic deadline rules against all active bids, tasks, checklists & risks"
            >
              <RefreshCw className={cn("h-3.5 w-3.5 text-slate-500", scanning && "animate-spin text-blue-600")} />
              {scanning ? "Scanning..." : "Run Alert Scan"}
            </button>

            <button
              type="button"
              onClick={() => setAlertsDrawerOpen(true)}
              className="relative inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              aria-label="Open automatic deadline alerts"
            >
              <BellRing
                className={cn(
                  "h-4 w-4",
                  alertSummary.criticalCount > 0 ? "text-rose-600" : "text-slate-600"
                )}
              />
              {alertSummary.activeCount > 0 && (
                <span
                  className={cn(
                    "inline-flex min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold text-white tabular-nums",
                    alertSummary.criticalCount > 0 ? "bg-rose-600" : "bg-amber-500"
                  )}
                >
                  {alertSummary.activeCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setNewBidModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shadow-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              New Bid
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 py-5 sm:px-6 lg:px-7 max-w-[1520px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Global Create Bid Modal & Alerts Drawer */}
      <BidFormModal
        open={newBidModalOpen}
        onClose={() => setNewBidModalOpen(false)}
      />
      <AlertsDrawer />
    </div>
  );
}
