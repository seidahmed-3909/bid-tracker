import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { differenceInCalendarDays, format, parseISO, addDays } from "date-fns";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * The team's working time zone (IANA name, e.g. "Asia/Dubai").
 * When set, "today" and every deadline countdown are computed in this zone on
 * both the server and the browser. When unset, each side uses its own clock,
 * which on a hosted server such as Vercel means UTC.
 */
export function getAppTimeZoneInfo(): { configured: string | null; valid: boolean } {
  const configured = process.env.NEXT_PUBLIC_APP_TIMEZONE?.trim() || null;
  if (!configured) return { configured: null, valid: true };
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: configured });
    return { configured, valid: true };
  } catch {
    return { configured, valid: false };
  }
}

/** Calendar date (YYYY-MM-DD) of an instant, in the team's working time zone. */
export function isoDateInAppZone(value: Date | string = new Date()): string {
  const instant = typeof value === "string" ? new Date(value) : value;
  const zone = getAppTimeZoneInfo();
  if (zone.configured && zone.valid) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: zone.configured,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(instant);
    const pick = (type: string) => parts.find((p) => p.type === type)?.value;
    const year = pick("year");
    const month = pick("month");
    const day = pick("day");
    if (year && month && day) return `${year}-${month}-${day}`;
  }
  return format(instant, "yyyy-MM-dd");
}

export function todayIso(): string {
  return isoDateInAppZone(new Date());
}

export function offsetDateIso(daysOffset: number): string {
  return format(addDays(parseISO(todayIso()), daysOffset), "yyyy-MM-dd");
}

export function daysUntil(isoDate: string): number {
  return differenceInCalendarDays(parseISO(isoDate), parseISO(todayIso()));
}

export function formatShortDate(isoDate: string | null | undefined): string {
  if (!isoDate) return "—";
  try {
    return format(parseISO(isoDate), "MMM d, yyyy");
  } catch {
    return isoDate;
  }
}

export function formatCompactDate(isoDate: string | null | undefined): string {
  if (!isoDate) return "—";
  try {
    return format(parseISO(isoDate), "MMM d");
  } catch {
    return isoDate;
  }
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "Never";
  try {
    const d = typeof value === "string" ? new Date(value) : value;
    return format(d, "MMM d, h:mm a");
  } catch {
    return "—";
  }
}

export function formatCurrency(amount: number, compact = false, currency = "USD"): string {
  if (compact) {
    if (amount >= 1_000_000) {
      return `$${(amount / 1_000_000).toFixed(amount >= 10_000_000 ? 1 : 2)}M`;
    }
    if (amount >= 1_000) {
      return `$${Math.round(amount / 1_000)}K`;
    }
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatCountdownLabel(days: number): string {
  if (days < 0) return `${Math.abs(days)}d overdue`;
  if (days === 0) return "Due today";
  if (days === 1) return "Due in 1d";
  return `Due in ${days}d`;
}

export function getCountdownBadgeClasses(days: number, isCompletedOrClosed = false): string {
  if (isCompletedOrClosed) {
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
  if (days < 0) {
    return "bg-rose-100 text-rose-800 border-rose-300";
  }
  if (days <= 3) {
    return "bg-rose-50 text-rose-700 border-rose-200";
  }
  if (days <= 7) {
    return "bg-amber-50 text-amber-700 border-amber-200";
  }
  if (days <= 14) {
    return "bg-blue-50 text-blue-700 border-blue-200";
  }
  return "bg-slate-100 text-slate-600 border-slate-200";
}

export function getPriorityClasses(priority: string): string {
  switch (priority) {
    case "Critical":
      return "bg-rose-50 text-rose-700 border-rose-200";
    case "High":
      return "bg-amber-50 text-amber-700 border-amber-200";
    case "Medium":
      return "bg-blue-50 text-blue-700 border-blue-200";
    default:
      return "bg-slate-100 text-slate-600 border-slate-200";
  }
}

export function getTaskStatusClasses(status: string): string {
  switch (status) {
    case "Completed":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "In Progress":
      return "bg-blue-50 text-blue-700 border-blue-200";
    case "In Review":
      return "bg-indigo-50 text-indigo-700 border-indigo-200";
    case "Blocked":
      return "bg-rose-50 text-rose-700 border-rose-200";
    default:
      return "bg-slate-100 text-slate-600 border-slate-200";
  }
}

export function getRiskStatusClasses(status: string): string {
  switch (status) {
    case "Closed":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "Escalated":
      return "bg-rose-50 text-rose-700 border-rose-200";
    case "Mitigating":
      return "bg-amber-50 text-amber-700 border-amber-200";
    default:
      return "bg-blue-50 text-blue-700 border-blue-200";
  }
}

export function getGoNoGoClasses(value: string): string {
  switch (value) {
    case "Go":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "Conditional":
      return "bg-amber-50 text-amber-700 border-amber-200";
    case "No-Go":
      return "bg-rose-50 text-rose-700 border-rose-200";
    default:
      return "bg-slate-100 text-slate-600 border-slate-200";
  }
}

export function getSeverityRank(severity: string): number {
  switch (severity) {
    case "Critical":
      return 3;
    case "Warning":
    case "High":
      return 2;
    case "Info":
    case "Medium":
      return 1;
    default:
      return 0;
  }
}

export function csvEscape(val: unknown): string {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}
