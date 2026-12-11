"use client";

import React, { useState } from "react";
import Image from "next/image";
import {
  cn,
  formatCountdownLabel,
  getCountdownBadgeClasses,
  getGoNoGoClasses,
  getPriorityClasses,
  getRiskStatusClasses,
  getTaskStatusClasses,
} from "@/lib/utils";
import { STAGE_COLORS } from "@/lib/constants";
import { Clock, AlertTriangle, CheckCircle2 } from "lucide-react";

export function Avatar({
  src,
  name,
  initials,
  colorHex = "#2563EB",
  size = "sm",
  className,
}: {
  src?: string | null;
  name?: string | null;
  initials?: string | null;
  colorHex?: string;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  const dims =
    size === "xs"
      ? "h-6 w-6 text-[10px]"
      : size === "sm"
        ? "h-7 w-7 text-[11px]"
        : size === "md"
          ? "h-9 w-9 text-xs"
          : "h-12 w-12 text-sm";

  const fallback =
    initials ||
    (name
      ? name
          .split(" ")
          .map((p) => p[0])
          .join("")
          .slice(0, 2)
          .toUpperCase()
      : "?");

  if (src && !imgFailed) {
    const px = size === "xs" ? 24 : size === "sm" ? 28 : size === "md" ? 36 : 48;
    return (
      <Image
        src={src}
        alt={name ?? "Team member"}
        width={px}
        height={px}
        onError={() => setImgFailed(true)}
        className={cn(
          dims,
          "rounded-full object-cover object-top ring-1 ring-slate-200/90 shrink-0 bg-slate-100",
          className
        )}
      />
    );
  }

  return (
    <span
      style={{ backgroundColor: colorHex }}
      className={cn(
        dims,
        "inline-flex items-center justify-center rounded-full font-semibold text-white shrink-0 ring-1 ring-black/5",
        className
      )}
    >
      {fallback}
    </span>
  );
}

export function StageBadge({ stage }: { stage: string }) {
  const cfg = STAGE_COLORS[stage] ?? {
    bar: "#64748B",
    bg: "bg-slate-100",
    text: "text-slate-700",
    border: "border-slate-200",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap",
        cfg.bg,
        cfg.text,
        cfg.border
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: cfg.bar }} />
      {stage}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        getPriorityClasses(priority)
      )}
    >
      {priority}
    </span>
  );
}

export function GoNoGoBadge({ value }: { value: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        getGoNoGoClasses(value)
      )}
    >
      {value}
    </span>
  );
}

export function TaskStatusBadge({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap",
        getTaskStatusClasses(status)
      )}
    >
      {status}
    </span>
  );
}

export function RiskStatusBadge({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap",
        getRiskStatusClasses(status)
      )}
    >
      {status}
    </span>
  );
}

export function CountdownBadge({
  days,
  closed = false,
  closedLabel = "Completed",
}: {
  days: number;
  closed?: boolean;
  closedLabel?: string;
}) {
  if (closed) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="h-3 w-3" />
        {closedLabel}
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium font-mono tabular-nums whitespace-nowrap",
        getCountdownBadgeClasses(days, false)
      )}
    >
      {days <= 3 ? (
        <AlertTriangle className="h-3 w-3 shrink-0" />
      ) : (
        <Clock className="h-3 w-3 shrink-0" />
      )}
      {formatCountdownLabel(days)}
    </span>
  );
}

export function ProgressBar({
  value,
  showLabel = true,
  size = "sm",
  tone = "auto",
  className,
}: {
  value: number;
  showLabel?: boolean;
  size?: "xs" | "sm" | "md";
  tone?: "auto" | "blue" | "emerald" | "amber" | "rose";
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const barColor =
    tone === "blue"
      ? "bg-blue-600"
      : tone === "emerald"
        ? "bg-emerald-600"
        : tone === "amber"
          ? "bg-amber-500"
          : tone === "rose"
            ? "bg-rose-600"
            : clamped >= 85
              ? "bg-emerald-600"
              : clamped >= 55
                ? "bg-blue-600"
                : clamped >= 30
                  ? "bg-amber-500"
                  : "bg-slate-400";

  const h = size === "xs" ? "h-1.5" : size === "sm" ? "h-2" : "h-2.5";

  return (
    <div className={cn("flex items-center gap-2 min-w-0", className)}>
      <div className={cn("w-full overflow-hidden rounded-full bg-slate-100", h)}>
        <div
          className={cn("h-full rounded-full transition-all duration-300", barColor)}
          style={{ width: `${clamped}%` }}
        />
      </div>
      {showLabel && (
        <span className="text-xs font-medium text-slate-700 tabular-nums w-9 text-right shrink-0">
          {clamped}%
        </span>
      )}
    </div>
  );
}

export function Card({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]",
        className
      )}
    >
      {children}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-slate-500">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="space-y-5 animate-pulse">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-xl border border-slate-200 bg-white p-5">
            <div className="h-3.5 w-24 rounded bg-slate-100" />
            <div className="mt-4 h-7 w-16 rounded bg-slate-200" />
            <div className="mt-3 h-3 w-32 rounded bg-slate-100" />
          </div>
        ))}
      </div>
      <div className="h-72 rounded-xl border border-slate-200 bg-white p-5">
        <div className="h-4 w-48 rounded bg-slate-100" />
        <div className="mt-4 space-y-3">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-10 w-full rounded bg-slate-50" />
          ))}
        </div>
      </div>
    </div>
  );
}
