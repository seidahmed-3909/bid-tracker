"use client";

import React, { useState } from "react";
import { AlertTriangle, Lock } from "lucide-react";

function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return "/";
  return raw;
}

export function LoginForm({ setupRequired }: { setupRequired: boolean }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!password) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const data: { error?: string } | null = await res.json().catch(() => null);
        setError(data?.error ?? "Could not sign in. Try again.");
        setSubmitting(false);
        return;
      }
      // Full page load so the new session cookie is used for everything.
      const next = safeNextPath(new URLSearchParams(window.location.search).get("next"));
      window.location.replace(next);
    } catch {
      setError("Network error. Check your connection and try again.");
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2.5">
          <svg viewBox="0 0 28 28" fill="none" className="h-8 w-8" aria-hidden="true">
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
          <div>
            <div className="text-base font-semibold leading-none tracking-tight text-slate-900">
              BidPulse
            </div>
            <div className="mt-1 text-[11px] font-medium leading-none text-slate-500">
              Daily Bid Monitoring
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          {setupRequired ? (
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Password not set up yet
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                This deployment is locked until a team password is set. In Vercel, open the
                project, go to Settings, then Environment Variables, add{" "}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] text-slate-800">
                  APP_PASSWORD
                </code>{" "}
                and redeploy.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <h1 className="text-sm font-semibold text-slate-900">Sign in</h1>
                <p className="mt-1 text-xs text-slate-500">
                  Enter the team password to open the bid workspace.
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
                >
                  {error}
                </div>
              )}

              <div>
                <label htmlFor="password" className="mb-1 block text-xs font-medium text-slate-700">
                  Team password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    id="password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    autoFocus
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || !password}
                className="w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {submitting ? "Signing in..." : "Sign in"}
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
