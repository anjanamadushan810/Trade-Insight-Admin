"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Bell,
  Bot,
  CheckCircle2,
  Copy,
  Download,
  KeyRound,
  Layers,
  Megaphone,
  Radio,
  RefreshCw,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  Trash2,
  TrendingUp,
} from "lucide-react";
import {
  FALLBACK_BOT_CATALOG,
  REMOVED_BOT_SLUGS,
  SUPPORTED_MARKETS,
} from "@/lib/adminCatalog";
import {
  broadcastLiveSignals,
  downloadAdminTradesCsv,
  fetchCommandCenterSnapshot,
  fetchLiveSignals,
  type CommandCenterSnapshot,
} from "@/services/adminApi";
import {
  AdminConsoleChannel,
  type AdminConsoleEvent,
  type WsConnectionState,
} from "@/services/adminSocket";
import { useAdminAuthStore } from "@/stores/adminAuthStore";
import type { BackendHealth, PlatformBootstrapDto } from "@/types/admin";

interface CommandCenterViewProps {
  shellHealth: BackendHealth | null;
  shellBootstrap: PlatformBootstrapDto | null;
  onRefreshShell: () => Promise<void>;
}

export function CommandCenterView({
  shellHealth,
  shellBootstrap,
  onRefreshShell,
}: CommandCenterViewProps) {
  const { rbacVerified, isPreviewMode, adminSub } = useAdminAuthStore();

  const [snapshot, setSnapshot] = useState<CommandCenterSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [signalMarket, setSignalMarket] = useState("ALL");
  const [signalBusy, setSignalBusy] = useState(false);
  const [broadcastFeedback, setBroadcastFeedback] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const [wsState, setWsState] = useState<WsConnectionState>("disconnected");
  const [consoleFilter, setConsoleFilter] = useState<"all" | "signals" | "trades" | "system">("all");
  const [logs, setLogs] = useState<AdminConsoleEvent[]>([
    {
      id: "boot-1",
      timestamp: new Date().toLocaleTimeString([], { hour12: false }),
      level: "info",
      category: "system",
      message: "Admin Command Center initialized. Polling Trade-Insight-Backend telemetry.",
    },
  ]);

  const channelRef = useRef<AdminConsoleChannel | null>(null);

  const appendLog = useCallback((ev: AdminConsoleEvent) => {
    setLogs((prev) => [ev, ...prev].slice(0, 120));
  }, []);

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    try {
      const next = await fetchCommandCenterSnapshot(signalMarket);
      setSnapshot(next);
    } finally {
      setLoading(false);
    }
  }, [signalMarket]);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  useEffect(() => {
    const channel = new AdminConsoleChannel(appendLog, setWsState);
    channelRef.current = channel;
    channel.start();
    return () => {
      channel.stop();
      channelRef.current = null;
    };
  }, [appendLog]);

  async function handleRefreshAll() {
    await Promise.all([loadSnapshot(), onRefreshShell()]);
  }

  async function handleMarketSignalChange(nextMarket: string) {
    setSignalMarket(nextMarket);
    setSignalBusy(true);
    try {
      const nextSignals = await fetchLiveSignals(nextMarket);
      setSnapshot((prev) => (prev ? { ...prev, signals: nextSignals } : prev));
    } catch {
      // ignore offline error cleanly
    } finally {
      setSignalBusy(false);
    }
  }

  async function handleBroadcastSignals() {
    if (!rbacVerified || isPreviewMode) {
      setBroadcastFeedback("Broadcast requires a live RBAC Admin JWT (not Preview mode).");
      return;
    }
    setSignalBusy(true);
    setBroadcastFeedback(null);
    try {
      const res = await broadcastLiveSignals(80);
      setBroadcastFeedback(`Broadcasted ${res.broadcasted} signal(s) >=80% to /ws/console.`);
      appendLog({
        id: `bcast-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString([], { hour12: false }),
        level: "success",
        category: "signals",
        message: `Admin triggered /signals/broadcast (>=80%): ${res.broadcasted} pushed.`,
      });
    } catch (err) {
      setBroadcastFeedback(
        err instanceof Error ? err.message : "Failed to trigger signal broadcast."
      );
    } finally {
      setSignalBusy(false);
    }
  }

  async function handleExportCsv() {
    setExportError(null);
    try {
      await downloadAdminTradesCsv();
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "CSV export failed.");
    }
  }

  const health = snapshot?.health ?? shellHealth;
  const bootstrap = snapshot?.bootstrap ?? shellBootstrap;

  const activeCatalog = useMemo(() => {
    const source = bootstrap !== null ? bootstrap.tools : FALLBACK_BOT_CATALOG;
    return source.filter((item) => !REMOVED_BOT_SLUGS.has(item.slug));
  }, [bootstrap]);

  const statsBySlug = useMemo(() => {
    const map = new Map<string, (typeof snapshot extends null ? never : NonNullable<typeof snapshot>["botStats"][number])>();
    for (const b of snapshot?.botStats ?? []) {
      map.set(b.bot_slug, b);
    }
    return map;
  }, [snapshot?.botStats]);

  const activeSessionBySlug = useMemo(() => {
    const map = new Map<string, NonNullable<typeof snapshot>["activeBots"][number]>();
    for (const sess of snapshot?.activeBots ?? []) {
      if (!map.has(sess.bot_slug)) {
        map.set(sess.bot_slug, sess);
      }
    }
    return map;
  }, [snapshot?.activeBots]);

  const filteredLogs = useMemo(() => {
    if (consoleFilter === "all") return logs;
    return logs.filter((l) => l.category === consoleFilter);
  }, [logs, consoleFilter]);

  const avgStrategyWinRate = useMemo(() => {
    const list = snapshot?.strategies ?? [];
    if (list.length === 0) return null;
    const sum = list.reduce((acc, s) => acc + s.win_rate, 0);
    return (sum / list.length).toFixed(1);
  }, [snapshot?.strategies]);

  return (
    <div className="space-y-6">
      {/* Executive Obsidian Control Banner */}
      <section
        className="relative overflow-hidden rounded-2xl border p-5 sm:p-6 text-white"
        style={{
          background: "linear-gradient(135deg, #130b0e 0%, #241013 52%, #3a140d 100%)",
          borderColor: "rgba(255, 84, 22, 0.36)",
          boxShadow: "0 20px 50px -18px rgba(15, 23, 42, 0.36)",
        }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-16 h-64 w-64 rounded-full bg-[#FF5416]/20 blur-3xl"
        />

        <div className="relative z-10 flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FF5416]/45 bg-[#FF5416]/18 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-[#FF7A45]">
                <Sparkles className="h-3 w-3" />
                Executive Command Center
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                  rbacVerified
                    ? "bg-[#16A34A] text-white"
                    : "bg-[#D97706] text-white"
                }`}
              >
                <ShieldCheck className="h-3 w-3" />
                {rbacVerified ? `RBAC Verified (${adminSub ?? "admin"})` : "Local UI Preview"}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                  wsState === "live"
                    ? "bg-white/15 text-[#4ADE80]"
                    : "bg-white/10 text-slate-300"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    wsState === "live" ? "bg-[#22C55E] animate-pulse" : "bg-slate-400"
                  }`}
                />
                WS Console: {wsState.toUpperCase()}
              </span>
            </div>

            <h1 className="text-2xl font-extrabold tracking-tight sm:text-[26px]">
              Trade Insight Operations &amp; Risk Telemetry
            </h1>
            <p className="max-w-2xl text-xs leading-relaxed text-slate-300">
              Live oversight of FastAPI system health, TickHub confidence signals, all{" "}
              {activeCatalog.length} active trading engines, copy-trading master strategies,
              and Deriv OAuth infrastructure.
            </p>
          </div>

          {/* Quick Actions */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleRefreshAll()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/18 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>{loading ? "Syncing..." : "Sync Telemetry"}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleExportCsv()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/18"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>

            <Link
              href="/platform-config"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF5416] to-[#E11D48] px-4 py-2 text-xs font-extrabold text-white shadow-[0_10px_24px_-6px_rgba(255,84,22,0.55)] transition hover:brightness-110"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Guardrails</span>
            </Link>
          </div>
        </div>

        {exportError && (
          <div className="relative z-10 mt-3 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/15 px-3 py-2 text-xs text-amber-200">
            {exportError}
          </div>
        )}
      </section>

      {/* Top 6 KPI Telemetry Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div
          className="rounded-2xl border p-4"
          style={{
            backgroundColor: "var(--ti-bg-surface)",
            borderColor: "var(--ti-border-subtle)",
            boxShadow: "var(--ti-shadow-card)",
          }}
        >
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--ti-text-muted)]">
            <span>API Health</span>
            <Server className="h-4 w-4 text-[#16A34A]" />
          </div>
          <p className="mt-2 font-mono-num text-xl font-extrabold">
            {health?.status === "ok" ? "ONLINE" : "OFFLINE"}
          </p>
          <p className="mt-1 text-[11px] text-[var(--ti-text-secondary)]">
            {health ? `${health.environment} · ${health.latencyMs ?? "--"}ms` : "No backend response"}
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
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--ti-text-muted)]">
            <span>Bot Suite</span>
            <Layers className="h-4 w-4 text-[#FF5416]" />
          </div>
          <p className="mt-2 font-mono-num text-xl font-extrabold">{activeCatalog.length}</p>
          <p className="mt-1 text-[11px] text-[var(--ti-text-secondary)]">
            Presets: {snapshot ? snapshot.presets.length : "--"} curated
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
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--ti-text-muted)]">
            <span>Active Sessions</span>
            <Bot className="h-4 w-4 text-[#10B981]" />
          </div>
          <p className="mt-2 font-mono-num text-xl font-extrabold">
            {snapshot?.authenticatedTelemetry
              ? snapshot.overview
                ? snapshot.overview.running_sessions + snapshot.overview.paused_sessions
                : snapshot.activeBots.length
              : "--"}
          </p>
          <p className="mt-1 text-[11px] text-[var(--ti-text-secondary)]">
            {snapshot?.authenticatedTelemetry
              ? snapshot.overview
                ? `${snapshot.overview.running_sessions} running · ${snapshot.overview.paused_sessions} paused`
                : `Recent logs: ${snapshot.recentSessions.length}`
              : "Requires Admin JWT"}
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
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--ti-text-muted)]">
            <span>Tracked Trades</span>
            <TrendingUp className="h-4 w-4 text-[#06B6D4]" />
          </div>
          <p className="mt-2 font-mono-num text-xl font-extrabold">
            {snapshot?.tradeSummary ? snapshot.tradeSummary.total_trades : "--"}
          </p>
          <p className="mt-1 text-[11px] text-[var(--ti-text-secondary)]">
            {snapshot?.tradeSummary
              ? `WR ${snapshot.tradeSummary.win_rate.toFixed(1)}% · Net ${
                  snapshot.tradeSummary.net_pnl >= 0 ? "+" : ""
                }$${snapshot.tradeSummary.net_pnl.toFixed(2)}`
              : "Requires Admin JWT"}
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
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--ti-text-muted)]">
            <span>Copy Leaders</span>
            <Copy className="h-4 w-4 text-[#8B5CF6]" />
          </div>
          <p className="mt-2 font-mono-num text-xl font-extrabold">
            {snapshot ? snapshot.strategies.length : "--"}
          </p>
          <p className="mt-1 text-[11px] text-[var(--ti-text-secondary)]">
            {avgStrategyWinRate ? `Avg WR: ${avgStrategyWinRate}%` : "Public leaderboard"}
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
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--ti-text-muted)]">
            <span>Stake Cap</span>
            <KeyRound className="h-4 w-4 text-[#F59E0B]" />
          </div>
          <p className="mt-2 font-mono-num text-xl font-extrabold">
            {bootstrap ? `$${bootstrap.max_stake.toLocaleString()}` : "$5,000"}
          </p>
          <p className="mt-1 text-[11px] text-[var(--ti-text-secondary)]">
            OAuth Apps: {snapshot ? snapshot.derivApps.length : "--"}
          </p>
        </div>
      </section>

      {/* 9-Bot Fleet Matrix */}
      <section
        className="rounded-2xl border p-5"
        style={{
          backgroundColor: "var(--ti-bg-surface)",
          borderColor: "var(--ti-border-subtle)",
          boxShadow: "var(--ti-shadow-card)",
        }}
      >
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-extrabold tracking-tight">
                9-Bot Fleet Telemetry Matrix
              </h2>
              <span className="rounded-full bg-[#FF5416]/15 px-2 py-0.5 font-mono-num text-[10.5px] font-bold text-[#FF5416]">
                {activeCatalog.length} Active
              </span>
            </div>
            <p className="text-xs text-[var(--ti-text-secondary)]">
              Catalog synced from <code>/api/v1/platform/bootstrap</code>; session status &amp;
              P/L hydrated when RBAC verified.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/catalog"
              className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold transition hover:border-[var(--ti-border-strong)]"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-elevated)",
              }}
            >
              <span>Manage Catalog</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/bots"
              className="inline-flex items-center gap-1 rounded-xl bg-[#FF5416]/14 px-3 py-1.5 text-xs font-bold text-[#FF5416] hover:bg-[#FF5416]/22 transition"
            >
              <span>Fleet Control</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead>
              <tr
                className="border-b text-[10.5px] font-bold uppercase tracking-wider text-[var(--ti-text-muted)]"
                style={{ borderColor: "var(--ti-border-subtle)" }}
              >
                <th className="py-2.5 pr-3">Bot Name</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Contract</th>
                <th className="py-2.5 px-3">Risk</th>
                <th className="py-2.5 px-3">Live Session</th>
                <th className="py-2.5 px-3 text-right">Trades</th>
                <th className="py-2.5 px-3 text-right">Win Rate</th>
                <th className="py-2.5 pl-3 text-right">Net P/L</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--ti-border-subtle)" }}>
              {activeCatalog.map((bot) => {
                const stats = statsBySlug.get(bot.slug);
                const sess = activeSessionBySlug.get(bot.slug);
                const pnl = stats?.net_pnl ?? 0;
                return (
                  <tr key={bot.slug} className="hover:bg-[var(--ti-bg-elevated)]/60 transition">
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-[var(--ti-text-primary)]">
                          {bot.name}
                        </span>
                        {bot.badge && (
                          <span className="rounded-md bg-[#FF5416]/12 px-1.5 py-0.5 text-[9.5px] font-bold text-[#FF5416]">
                            {bot.badge}
                          </span>
                        )}
                      </div>
                      <span className="font-mono-num text-[10px] text-[var(--ti-text-muted)]">
                        {bot.slug}
                      </span>
                    </td>
                    <td className="py-3 px-3 capitalize text-[var(--ti-text-secondary)]">
                      {bot.category}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className="rounded border px-2 py-0.5 font-mono-num text-[10px] font-bold"
                        style={{
                          borderColor: "var(--ti-border-subtle)",
                          backgroundColor: "var(--ti-bg-elevated)",
                        }}
                      >
                        {bot.contract_type}
                      </span>
                    </td>
                    <td className="py-3 px-3 capitalize">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          bot.risk_level === "low"
                            ? "bg-[#16A34A]/14 text-[var(--ti-profit)]"
                            : bot.risk_level === "high"
                              ? "bg-[#FF5416]/14 text-[#FF5416]"
                              : "bg-[#F59E0B]/14 text-[var(--ti-warning)]"
                        }`}
                      >
                        {bot.risk_level}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      {sess ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#16A34A]/15 px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--ti-profit)]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A] animate-pulse" />
                          {sess.status} ({sess.market})
                        </span>
                      ) : (
                        <span className="text-[11px] text-[var(--ti-text-muted)]">Standby</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num">
                      {stats ? stats.trades_count : "—"}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num">
                      {stats ? `${stats.win_rate.toFixed(1)}%` : "—"}
                    </td>
                    <td
                      className={`py-3 pl-3 text-right font-mono-num font-bold ${
                        !stats
                          ? "text-[var(--ti-text-muted)]"
                          : pnl >= 0
                            ? "text-[var(--ti-profit)]"
                            : "text-[var(--ti-danger)]"
                      }`}
                    >
                      {stats ? `${pnl >= 0 ? "+" : ""}$${pnl.toFixed(2)}` : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Dual Live Operations Panels: Signals + WS Console */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Live TickHub Signals */}
        <div
          className="rounded-2xl border p-5 lg:col-span-6 space-y-4"
          style={{
            backgroundColor: "var(--ti-bg-surface)",
            borderColor: "var(--ti-border-subtle)",
            boxShadow: "var(--ti-shadow-card)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Radio className="h-4 w-4 text-[#F59E0B]" />
              <h2 className="text-sm font-extrabold tracking-tight">
                Live Signal Radar (/api/v1/signals/live)
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={signalMarket}
                onChange={(e) => void handleMarketSignalChange(e.target.value)}
                aria-label="Filter signals by market"
                className="rounded-xl border px-2.5 py-1.5 text-xs font-semibold outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-elevated)",
                }}
              >
                <option value="ALL">All 17 Markets</option>
                {SUPPORTED_MARKETS.map((m) => (
                  <option key={m.symbol} value={m.symbol}>
                    {m.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={signalBusy}
                onClick={() => void handleBroadcastSignals()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF5416] px-3 py-1.5 text-xs font-extrabold text-white transition hover:brightness-110 disabled:opacity-50"
              >
                <Megaphone className="h-3.5 w-3.5" />
                <span>Broadcast &ge;80%</span>
              </button>
            </div>
          </div>

          {broadcastFeedback && (
            <div className="rounded-xl border border-[#FF5416]/35 bg-[#FF5416]/10 px-3 py-2 text-xs text-[#FF5416]">
              {broadcastFeedback}
            </div>
          )}

          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {!snapshot || snapshot.signals.length === 0 ? (
              <div
                className="rounded-xl border p-6 text-center text-xs text-[var(--ti-text-muted)]"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-elevated)",
                }}
              >
                No live signal data returned. Start <code>Trade-Insight-Backend</code> to
                inspect <code>/api/v1/signals/live</code>.
              </div>
            ) : (
              snapshot.signals.slice(0, 6).map((sig) => (
                <div
                  key={sig.id}
                  className="rounded-xl border p-3 space-y-1.5"
                  style={{
                    borderColor: "var(--ti-border-subtle)",
                    backgroundColor: "var(--ti-bg-elevated)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold">{sig.market_label}</span>
                      <span className="rounded bg-[#FF5416]/15 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-[#FF5416]">
                        {sig.contract_type}
                        {sig.barrier ? ` ${sig.barrier}` : ""}
                      </span>
                      <span className="text-[10px] font-semibold text-[var(--ti-text-muted)]">
                        {sig.timeframe}
                      </span>
                    </div>
                    <span
                      className={`font-mono-num text-xs font-extrabold ${
                        sig.confidence >= 80
                          ? "text-[var(--ti-profit)]"
                          : "text-[var(--ti-warning)]"
                      }`}
                    >
                      {sig.confidence}%
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--ti-text-secondary)]">
                    {sig.rationale}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right: Obsidian /ws/console Stream */}
        <div
          className="overflow-hidden rounded-2xl border lg:col-span-6 flex flex-col"
          style={{
            backgroundColor: "var(--ti-bg-console)",
            borderColor: "var(--ti-console-border)",
            boxShadow: "var(--ti-shadow-card)",
          }}
        >
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3"
            style={{ borderColor: "var(--ti-console-border)" }}
          >
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-[#FF5416]" />
              <span
                className="text-xs font-extrabold tracking-tight"
                style={{ color: "var(--ti-console-text)" }}
              >
                Admin /ws/console Stream
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold text-white ${
                  wsState === "live" ? "bg-[#16A34A]" : "bg-[#D97706]"
                }`}
              >
                {wsState.toUpperCase()}
              </span>
            </div>

            <div className="flex items-center gap-1">
              {(["all", "signals", "trades", "system"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setConsoleFilter(tab)}
                  className={`rounded-lg px-2 py-1 text-[10.5px] font-bold capitalize transition ${
                    consoleFilter === tab
                      ? "bg-[#FF5416] text-white"
                      : "text-[var(--ti-console-muted)] hover:text-white"
                  }`}
                >
                  {tab}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setLogs([])}
                className="ml-1 rounded-lg p-1.5 text-[var(--ti-console-muted)] hover:bg-white/10 hover:text-white"
                aria-label="Clear admin console"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div
            className="flex-1 min-h-72 max-h-80 overflow-y-auto px-4 py-3 font-mono-num text-xs space-y-1.5"
            style={{ backgroundColor: "var(--ti-console-body)" }}
          >
            {filteredLogs.length === 0 ? (
              <p style={{ color: "var(--ti-console-muted)" }}>
                Waiting for WebSocket events...
              </p>
            ) : (
              filteredLogs.map((ev) => {
                const lvl = ev.level.toLowerCase();
                const tone =
                  lvl === "success"
                    ? "text-[#4ADE80]"
                    : lvl === "error"
                      ? "text-[#F87171]"
                      : lvl === "warn" || lvl === "warning"
                        ? "text-[#FB923C]"
                        : "text-[var(--ti-console-text)]";
                return (
                  <div key={ev.id} className="flex items-start gap-2 leading-relaxed">
                    <span
                      className="shrink-0 text-[10.5px]"
                      style={{ color: "var(--ti-console-muted)" }}
                    >
                      [{ev.timestamp}]
                    </span>
                    <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-slate-300">
                      {ev.category}
                    </span>
                    <span className={tone}>{ev.message}</span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* Bottom Governance Snapshot Row: Announcements & Deriv OAuth Apps */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div
          className="rounded-2xl border p-5 space-y-3"
          style={{
            backgroundColor: "var(--ti-bg-surface)",
            borderColor: "var(--ti-border-subtle)",
            boxShadow: "var(--ti-shadow-card)",
          }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#FF5416]" />
              <h2 className="text-sm font-extrabold">
                Active Topbar Announcements ({bootstrap?.announcements.length ?? 0})
              </h2>
            </div>
            <Link
              href="/platform-config"
              className="text-xs font-bold text-[#FF5416] hover:underline"
            >
              Manage &rarr;
            </Link>
          </div>

          <div className="space-y-2">
            {(bootstrap?.announcements ?? []).slice(0, 4).map((ann) => (
              <div
                key={ann.id}
                className="flex items-start justify-between gap-3 rounded-xl border p-3"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-elevated)",
                }}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold">{ann.title}</span>
                    <span className="rounded bg-[#FF5416]/15 px-1.5 py-0.5 text-[9.5px] font-bold text-[#FF5416]">
                      {ann.tag}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[var(--ti-text-secondary)]">
                    {ann.summary}
                  </p>
                </div>
                <span className="font-mono-num text-[10px] text-[var(--ti-text-muted)]">
                  {ann.target_route}
                </span>
              </div>
            ))}
            {(!bootstrap || bootstrap.announcements.length === 0) && (
              <p className="text-xs text-[var(--ti-text-muted)]">
                No active announcements loaded.
              </p>
            )}
          </div>
        </div>

        <div
          className="rounded-2xl border p-5 space-y-3"
          style={{
            backgroundColor: "var(--ti-bg-surface)",
            borderColor: "var(--ti-border-subtle)",
            boxShadow: "var(--ti-shadow-card)",
          }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#8B5CF6]" />
              <h2 className="text-sm font-extrabold">
                Registered Deriv OAuth Apps ({snapshot?.derivApps.length ?? 0})
              </h2>
            </div>
            <Link
              href="/platform-config"
              className="text-xs font-bold text-[#FF5416] hover:underline"
            >
              Inspect &rarr;
            </Link>
          </div>

          <div className="space-y-2">
            {(snapshot?.derivApps ?? []).map((app) => (
              <div
                key={app.app_key}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-elevated)",
                }}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold">{app.name}</span>
                    {app.is_default && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#16A34A]/15 px-2 py-0.5 text-[9.5px] font-bold text-[var(--ti-profit)]">
                        <CheckCircle2 className="h-3 w-3" />
                        Default
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 font-mono-num text-[10.5px] text-[var(--ti-text-muted)]">
                    App ID: {app.app_id} &bull; Scopes: {app.scopes}
                  </p>
                </div>
                <span className="font-mono-num text-[10.5px] text-[var(--ti-text-secondary)]">
                  {app.redirect_uri}
                </span>
              </div>
            ))}
            {(!snapshot || snapshot.derivApps.length === 0) && (
              <p className="text-xs text-[var(--ti-text-muted)]">
                Connect Trade-Insight-Backend to view registered <code>DerivApp</code> entries.
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
