"use client";

import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Bot,
  CheckCircle2,
  FileSearch,
  Lock,
  Radio,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Store,
  Users,
} from "lucide-react";
import { AdminShell } from "@/components/layout/AdminShell";
import { useAdminAuthStore } from "@/stores/adminAuthStore";

const ROADMAP_MODULES = [
  {
    phase: "Phase A1",
    title: "Admin Shell & RBAC Gate",
    status: "Active",
    href: "/",
    description:
      "Standalone Next.js control plane (:3001), JWT refresh client, require_admin verification, dark/light tokens.",
    icon: ShieldCheck,
    color: "text-[#16A34A]",
  },
  {
    phase: "Phase A2",
    title: "Executive Command Center",
    status: "Planned",
    href: "/",
    description:
      "Platform KPIs, 9-bot fleet adoption matrix, live /ws/console & /signals/live stream.",
    icon: Activity,
    color: "text-[#FF5416]",
  },
  {
    phase: "Phase A3",
    title: "Platform Config & OAuth Registry",
    status: "Planned",
    href: "/platform-config",
    description:
      "Global max_stake ($5,000), maintenance_mode kill banner, DerivApp OAuth registry, announcements CMS.",
    icon: SlidersHorizontal,
    color: "text-[#EC4899]",
  },
  {
    phase: "Phase A4",
    title: "Bot Catalog & Store Presets CMS",
    status: "Planned",
    href: "/catalog",
    description:
      "Enable/disable & sort all 9 bots, edit badges & risk tags, curate /api/v1/store/presets.",
    icon: Store,
    color: "text-[#F43F5E]",
  },
  {
    phase: "Phase A5",
    title: "Traders & Deriv Accounts",
    status: "Planned",
    href: "/users",
    description:
      "Trader directory, Real vs Demo login_id inspector, token health monitor (zero token exposure).",
    icon: Users,
    color: "text-[#8B5CF6]",
  },
  {
    phase: "Phase A6",
    title: "Bot Fleet & Trade Surveillance",
    status: "Planned",
    href: "/bots",
    description:
      "Monitor concurrent BotSessions, emergency Pause/Stop kill-switch, and TradeLog risk anomalies.",
    icon: Bot,
    color: "text-[#10B981]",
  },
  {
    phase: "Phase A7",
    title: "Copy Trading & Signal Studio",
    status: "Planned",
    href: "/copy-trading",
    description:
      "Master strategy leaderboard management and live TickHub signal broadcast studio.",
    icon: Radio,
    color: "text-[#F59E0B]",
  },
  {
    phase: "Phase A8",
    title: "Immutable Audit Logs & Ops",
    status: "Planned",
    href: "/audit-logs",
    description:
      "Security audit log viewer, JSON detail inspector, CSV compliance export, dual-port CORS check.",
    icon: FileSearch,
    color: "text-[#3B82F6]",
  },
];

export default function AdminHomePage() {
  const { rbacVerified, adminSub, isPreviewMode } = useAdminAuthStore();

  return (
    <AdminShell>
      {({ health, bootstrap }) => (
        <div className="space-y-6">
          {/* Header Banner */}
          <section
            className="rounded-2xl border p-6"
            style={{
              backgroundColor: "var(--ti-bg-surface)",
              borderColor: "var(--ti-border-subtle)",
              boxShadow: "var(--ti-shadow-card)",
            }}
          >
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5416]/15 px-2.5 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wider text-[#FF5416]">
                    Phase A1 Ready
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                      rbacVerified
                        ? "bg-[#16A34A]/15 text-[var(--ti-profit)]"
                        : "bg-[#F59E0B]/15 text-[var(--ti-warning)]"
                    }`}
                  >
                    {rbacVerified ? (
                      <>
                        <CheckCircle2 className="h-3 w-3" />
                        <span>RBAC Verified ({adminSub ?? "admin"})</span>
                      </>
                    ) : (
                      <>
                        <Lock className="h-3 w-3" />
                        <span>{isPreviewMode ? "Local UI Preview" : "Unverified"}</span>
                      </>
                    )}
                  </span>
                </div>
                <h1 className="text-2xl font-extrabold tracking-tight">
                  Trade Insight Command Center
                </h1>
                <p className="max-w-2xl text-xs leading-relaxed text-[var(--ti-text-secondary)]">
                  Admin Control Plane scaffolded in <code>Trade-Insight-Admin/</code> and
                  connected to existing <code>Trade-Insight-Backend</code> telemetry without
                  modifying backend routes.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  href="/platform-config"
                  className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition hover:border-[var(--ti-border-strong)]"
                  style={{
                    borderColor: "var(--ti-border-subtle)",
                    backgroundColor: "var(--ti-bg-elevated)",
                  }}
                >
                  <span>Platform Config</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/catalog"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF5416] to-[#E11D48] px-3.5 py-2 text-xs font-extrabold text-white shadow-sm"
                >
                  <span>Inspect 9 Bots</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </section>

          {/* Live Backend Telemetry Row */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div
              className="rounded-2xl border p-4"
              style={{
                backgroundColor: "var(--ti-bg-surface)",
                borderColor: "var(--ti-border-subtle)",
                boxShadow: "var(--ti-shadow-card)",
              }}
            >
              <div className="flex items-center justify-between text-xs font-bold text-[var(--ti-text-secondary)]">
                <span>Backend API (/health)</span>
                <Server className="h-4 w-4 text-[#16A34A]" />
              </div>
              <p className="mt-2 font-mono-num text-xl font-extrabold">
                {health?.status === "ok" ? "ONLINE" : "OFFLINE"}
              </p>
              <p className="mt-1 text-[11px] text-[var(--ti-text-muted)]">
                {health
                  ? `${health.environment} · ${health.latencyMs ?? "--"}ms`
                  : "Start Trade-Insight-Backend on :8000"}
              </p>
            </div>

            <div
              className="rounded-2xl border p-4"
              style={{
                backgroundColor: "var(--ti-bg-surface)",
                borderColor: "var(--ti-border-subtle)",
                boxShadow: "var(--ti-shadow-card)",
              }}
            >
              <div className="flex items-center justify-between text-xs font-bold text-[var(--ti-text-secondary)]">
                <span>Enabled Bots (/bootstrap)</span>
                <Bot className="h-4 w-4 text-[#FF5416]" />
              </div>
              <p className="mt-2 font-mono-num text-xl font-extrabold">
                {bootstrap ? bootstrap.tools.length : "--"}
              </p>
              <p className="mt-1 text-[11px] text-[var(--ti-text-muted)]">
                Catalog items returned live by FastAPI
              </p>
            </div>

            <div
              className="rounded-2xl border p-4"
              style={{
                backgroundColor: "var(--ti-bg-surface)",
                borderColor: "var(--ti-border-subtle)",
                boxShadow: "var(--ti-shadow-card)",
              }}
            >
              <div className="flex items-center justify-between text-xs font-bold text-[var(--ti-text-secondary)]">
                <span>Max Stake Guardrail</span>
                <SlidersHorizontal className="h-4 w-4 text-[#8B5CF6]" />
              </div>
              <p className="mt-2 font-mono-num text-xl font-extrabold">
                {bootstrap ? `$${bootstrap.max_stake.toLocaleString()}` : "--"}
              </p>
              <p className="mt-1 text-[11px] text-[var(--ti-text-muted)]">
                Default Stake: {bootstrap ? `$${bootstrap.default_stake.toFixed(2)}` : "--"}
              </p>
            </div>

            <div
              className="rounded-2xl border p-4"
              style={{
                backgroundColor: "var(--ti-bg-surface)",
                borderColor: "var(--ti-border-subtle)",
                boxShadow: "var(--ti-shadow-card)",
              }}
            >
              <div className="flex items-center justify-between text-xs font-bold text-[var(--ti-text-secondary)]">
                <span>Maintenance Switch</span>
                <ShieldCheck className="h-4 w-4 text-[#06B6D4]" />
              </div>
              <p className="mt-2 font-mono-num text-xl font-extrabold">
                {bootstrap
                  ? bootstrap.maintenance_mode
                    ? "ENABLED"
                    : "OPERATIONAL"
                  : "--"}
              </p>
              <p className="mt-1 text-[11px] text-[var(--ti-text-muted)]">
                Active announcements: {bootstrap ? bootstrap.announcements.length : "--"}
              </p>
            </div>
          </section>

          {/* Phase A1-A8 Roadmap Matrix */}
          <section className="space-y-3">
            <div>
              <h2 className="text-base font-extrabold tracking-tight">
                Admin Control Plane Modules (Phases A1 – A8)
              </h2>
              <p className="text-xs text-[var(--ti-text-secondary)]">
                Navigation routes scaffolded cleanly inside Phase A1; each module unlocks
                full interactive operations across Phases A2–A8.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              {ROADMAP_MODULES.map((mod) => {
                const Icon = mod.icon;
                const isActive = mod.status === "Active";
                return (
                  <Link
                    key={mod.phase}
                    href={mod.href}
                    className="group flex flex-col justify-between rounded-2xl border p-4 transition hover:-translate-y-0.5 hover:border-[var(--ti-border-strong)]"
                    style={{
                      backgroundColor: "var(--ti-bg-surface)",
                      borderColor: "var(--ti-border-subtle)",
                      boxShadow: "var(--ti-shadow-card)",
                    }}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--ti-bg-elevated)]">
                          <Icon className={`h-4.5 w-4.5 ${mod.color}`} />
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono-num text-[10px] font-bold ${
                            isActive
                              ? "bg-[#16A34A] text-white"
                              : "bg-[var(--ti-bg-elevated)] text-[var(--ti-text-muted)]"
                          }`}
                        >
                          {mod.phase} &bull; {mod.status}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-sm font-extrabold tracking-tight group-hover:text-[#FF5416] transition-colors">
                          {mod.title}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--ti-text-secondary)]">
                          {mod.description}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t pt-2.5 text-[11px] font-bold text-[var(--ti-text-muted)] group-hover:text-[#FF5416]"
                      style={{ borderColor: "var(--ti-border-subtle)" }}
                    >
                      <span>Open Route</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </AdminShell>
  );
}
