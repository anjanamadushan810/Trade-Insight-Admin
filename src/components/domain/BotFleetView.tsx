"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Bot,
  ChevronDown,
  ChevronRight,
  OctagonAlert,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Square,
} from "lucide-react";
import { ConfirmDangerModal } from "@/components/ui/ConfirmDangerModal";
import { FALLBACK_BOT_CATALOG, SUPPORTED_MARKETS } from "@/lib/adminCatalog";
import {
  clearAdminFleetDraft,
  controlBotSession,
  fetchBotFleetBundle,
  triggerAdminKillSwitch,
  type FleetSessionRecord,
} from "@/services/adminApi";
import { useAdminAuthStore } from "@/stores/adminAuthStore";

export function BotFleetView() {
  const [sessions, setSessions] = useState<FleetSessionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [liveConnected, setLiveConnected] = useState(false);
  const [hasDraft, setHasDraft] = useState(false);
  const [autoPoll, setAutoPoll] = useState(false);

  const [query, setQuery] = useState("");
  const [botFilter, setBotFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [marketFilter, setMarketFilter] = useState("all");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const [busyId, setBusyId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorFeedback, setErrorFeedback] = useState<string | null>(null);
  const [killSwitchOpen, setKillSwitchOpen] = useState(false);

  const loadFleet = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetchBotFleetBundle();
      setSessions(res.sessions);
      setLiveConnected(res.liveConnected);
      setHasDraft(res.hasDraft);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFleet();
  }, [loadFleet]);

  useEffect(() => {
    if (!autoPoll) return;
    const timer = setInterval(() => {
      void loadFleet(true);
    }, 5000);
    return () => clearInterval(timer);
  }, [autoPoll, loadFleet]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sessions.filter((s) => {
      const botOk = botFilter === "all" || s.bot_slug === botFilter;
      const stOk =
        statusFilter === "all" ||
        (statusFilter === "stopped"
          ? s.status.startsWith("stopped")
          : s.status === statusFilter);
      const mOk = marketFilter === "all" || s.market === marketFilter;
      const qOk =
        !q ||
        String(s.id).includes(q) ||
        s.account_login_id.toLowerCase().includes(q) ||
        s.bot_slug.toLowerCase().includes(q) ||
        (s.user_display_name ?? "").toLowerCase().includes(q) ||
        (s.user_deriv_id ?? "").toLowerCase().includes(q) ||
        String(s.user_id ?? "").includes(q);
      return botOk && stOk && mOk && qOk;
    });
  }, [sessions, query, botFilter, statusFilter, marketFilter]);

  const stats = useMemo(() => {
    const activeStatuses = new Set(["running", "analyzing", "open_trade"]);
    const running = sessions.filter((s) => activeStatuses.has(s.status)).length;
    const paused = sessions.filter((s) => s.status === "paused").length;
    const netPnl = sessions.reduce((acc, s) => acc + s.net_pnl, 0);
    return { total: sessions.length, running, paused, netPnl };
  }, [sessions]);

  async function handleControl(
    sess: FleetSessionRecord,
    action: "pause" | "resume" | "stop"
  ) {
    setBusyId(sess.id);
    setFeedback(null);
    setErrorFeedback(null);
    try {
      const res = await controlBotSession(sess, action);
      setFeedback(
        `Session #${sess.id} (${sess.bot_slug}) -> '${action}' executed (${
          res.mode === "live_api" ? "Live API" : "Adapter Preview"
        }).`
      );
      await loadFleet();
    } catch (err) {
      setErrorFeedback(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleKillSwitch(reason: string) {
    const { accessToken, rbacVerified, isPreviewMode } = useAdminAuthStore.getState();
    const isLiveAdmin = Boolean(accessToken && rbacVerified && !isPreviewMode);
    setKillSwitchOpen(false);
    setFeedback(null);
    setErrorFeedback(null);

    if (isLiveAdmin) {
      try {
        const res = await triggerAdminKillSwitch(reason);
        setFeedback(
          `Global Kill-Switch executed on backend: ${res.stopped_count} session(s) halted (Reason: "${reason}").`
        );
        await loadFleet();
        return;
      } catch (err) {
        setErrorFeedback(err instanceof Error ? err.message : "Kill-switch failed.");
        return;
      }
    }

    const activeOnes = sessions.filter(
      (s) =>
        s.status === "running" ||
        s.status === "analyzing" ||
        s.status === "open_trade" ||
        s.status === "paused"
    );
    for (const s of activeOnes) {
      try {
        await controlBotSession(s, "stop", reason);
      } catch {
        // continue stopping remaining sessions
      }
    }
    setFeedback(
      `Global Kill-Switch executed across ${activeOnes.length} active session(s) (Reason: "${reason}").`
    );
    await loadFleet();
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <section
        className="rounded-2xl border p-5 sm:p-6 space-y-4"
        style={{
          backgroundColor: "var(--ti-bg-surface)",
          borderColor: "var(--ti-border-subtle)",
          boxShadow: "var(--ti-shadow-card)",
        }}
      >
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#10B981]/15 px-2.5 py-0.5 font-mono-num text-[10px] font-bold uppercase text-[#10B981]">
                Phase A6 · Bot Fleet
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  liveConnected
                    ? "bg-[#16A34A]/15 text-[var(--ti-profit)]"
                    : "bg-[#F59E0B]/15 text-[var(--ti-warning)]"
                }`}
              >
                {liveConnected ? "Live /admin/bots/sessions" : "Adapter Preview"}
              </span>
            </div>
            <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              Live Bot Fleet &amp; Emergency Kill-Switch
            </h1>
            <p className="max-w-3xl text-xs text-[var(--ti-text-secondary)]">
              Monitor concurrent running <code>BotSession</code>s, cumulative recovery
              steps, and stop or pause individual or all active runners.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoPoll((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                autoPoll
                  ? "border-[#16A34A]/45 bg-[#16A34A]/12 text-[var(--ti-profit)]"
                  : "text-[var(--ti-text-secondary)]"
              }`}
              style={
                autoPoll
                  ? undefined
                  : {
                      borderColor: "var(--ti-border-subtle)",
                      backgroundColor: "var(--ti-bg-elevated)",
                    }
              }
            >
              <Activity className={`h-3.5 w-3.5 ${autoPoll ? "animate-pulse" : ""}`} />
              <span>{autoPoll ? "Auto-Poll (5s)" : "Auto-Poll Off"}</span>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => void loadFleet()}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-elevated)",
              }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Sync Fleet</span>
            </button>

            {hasDraft && (
              <button
                type="button"
                onClick={() => {
                  clearAdminFleetDraft();
                  void loadFleet();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/12 px-3 py-2 text-xs font-bold text-[var(--ti-warning)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Drafts</span>
              </button>
            )}

            <button
              type="button"
              disabled={stats.running + stats.paused === 0}
              onClick={() => setKillSwitchOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC2626] px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#B91C1C] disabled:opacity-45"
            >
              <OctagonAlert className="h-4 w-4" />
              <span>Emergency Kill-Switch</span>
            </button>
          </div>
        </div>

        {feedback && (
          <div className="rounded-xl border border-[#16A34A]/35 bg-[#16A34A]/12 px-3.5 py-2 text-xs text-[var(--ti-profit)]">
            {feedback}
          </div>
        )}
        {errorFeedback && (
          <div className="rounded-xl border border-[#DC2626]/40 bg-[#DC2626]/12 px-3.5 py-2 text-xs text-[var(--ti-danger)]">
            {errorFeedback}
          </div>
        )}
      </section>

      {/* KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div
          className="rounded-2xl border p-4"
          style={{
            backgroundColor: "var(--ti-bg-surface)",
            borderColor: "var(--ti-border-subtle)",
            boxShadow: "var(--ti-shadow-card)",
          }}
        >
          <span className="text-[11px] font-bold uppercase text-[var(--ti-text-muted)]">
            Tracked Sessions
          </span>
          <p className="mt-2 font-mono-num text-xl font-extrabold">{stats.total}</p>
        </div>

        <div
          className="rounded-2xl border p-4"
          style={{
            backgroundColor: "var(--ti-bg-surface)",
            borderColor: "var(--ti-border-subtle)",
            boxShadow: "var(--ti-shadow-card)",
          }}
        >
          <span className="text-[11px] font-bold uppercase text-[var(--ti-text-muted)]">
            Running Now
          </span>
          <p className="mt-2 font-mono-num text-xl font-extrabold text-[var(--ti-profit)]">
            {stats.running}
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
          <span className="text-[11px] font-bold uppercase text-[var(--ti-text-muted)]">
            Paused Sessions
          </span>
          <p className="mt-2 font-mono-num text-xl font-extrabold text-[var(--ti-warning)]">
            {stats.paused}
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
          <span className="text-[11px] font-bold uppercase text-[var(--ti-text-muted)]">
            Combined Fleet Net P/L
          </span>
          <p
            className={`mt-2 font-mono-num text-xl font-extrabold ${
              stats.netPnl >= 0 ? "text-[var(--ti-profit)]" : "text-[var(--ti-danger)]"
            }`}
          >
            {stats.netPnl >= 0 ? "+" : ""}${stats.netPnl.toFixed(2)}
          </p>
        </div>
      </section>

      {/* Filters + Fleet Table */}
      <section
        className="rounded-2xl border p-5 space-y-4"
        style={{
          backgroundColor: "var(--ti-bg-surface)",
          borderColor: "var(--ti-border-subtle)",
          boxShadow: "var(--ti-shadow-card)",
        }}
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            className="flex items-center gap-2 rounded-xl border px-3 py-2 lg:w-72"
            style={{
              borderColor: "var(--ti-border-subtle)",
              backgroundColor: "var(--ti-bg-elevated)",
            }}
          >
            <Search className="h-4 w-4 text-[var(--ti-text-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search session ID, login_id..."
              className="w-full bg-transparent text-xs outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={botFilter}
              onChange={(e) => setBotFilter(e.target.value)}
              aria-label="Filter by bot"
              className="rounded-xl border px-3 py-1.5 font-bold outline-none"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-elevated)",
              }}
            >
              <option value="all">All 9 Bots</option>
              {FALLBACK_BOT_CATALOG.map((b) => (
                <option key={b.slug} value={b.slug}>
                  {b.name}
                </option>
              ))}
            </select>

            <select
              value={marketFilter}
              onChange={(e) => setMarketFilter(e.target.value)}
              aria-label="Filter by market"
              className="rounded-xl border px-3 py-1.5 font-bold outline-none"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-elevated)",
              }}
            >
              <option value="all">All 17 Markets</option>
              {SUPPORTED_MARKETS.map((m) => (
                <option key={m.symbol} value={m.symbol}>
                  {m.label}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="rounded-xl border px-3 py-1.5 font-bold outline-none"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-elevated)",
              }}
            >
              <option value="all">All Statuses</option>
              <option value="running">Running</option>
              <option value="analyzing">Analyzing</option>
              <option value="open_trade">Open Trade</option>
              <option value="paused">Paused</option>
              <option value="stopped">Stopped</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-xs">
            <thead>
              <tr
                className="border-b text-[10.5px] font-bold uppercase tracking-wider text-[var(--ti-text-muted)]"
                style={{ borderColor: "var(--ti-border-subtle)" }}
              >
                <th className="py-2.5 pr-3">Session / Bot</th>
                <th className="py-2.5 px-3">Trader</th>
                <th className="py-2.5 px-3">Account</th>
                <th className="py-2.5 px-3">Market</th>
                <th className="py-2.5 px-3">Stake &rarr; Current</th>
                <th className="py-2.5 px-3">Recovery</th>
                <th className="py-2.5 px-3">W / T</th>
                <th className="py-2.5 px-3 text-right">Net P/L</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 pl-3 text-right">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--ti-border-subtle)" }}>
              {filtered.map((s) => {
                const isRunning =
                  s.status === "running" ||
                  s.status === "analyzing" ||
                  s.status === "open_trade";
                const isPaused = s.status === "paused";
                const isExpanded = expandedId === s.id;
                const traderLabel =
                  s.user_display_name ||
                  s.user_deriv_id ||
                  (s.user_id ? `Trader #${s.user_id}` : "—");
                return (
                  <Fragment key={s.id}>
                    <tr className="hover:bg-[var(--ti-bg-elevated)]/60">
                      <td className="py-3 pr-3">
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : s.id)}
                          className="flex items-center gap-1.5 text-left font-extrabold hover:text-[#FF5416]"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                          <span>
                            #{s.id} &bull; {s.bot_name || s.bot_slug}
                          </span>
                        </button>
                        <div className="pl-5 text-[10px] text-[var(--ti-text-muted)]">
                          {s.mode} &bull;{" "}
                          {s.source === "live_api" ? "Live API" : "Adapter Preview"}
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        {s.user_id ? (
                          <Link
                            href={`/users/${s.user_id}`}
                            className="font-bold text-[#FF5416] hover:underline"
                          >
                            {traderLabel}
                          </Link>
                        ) : (
                          <span>{traderLabel}</span>
                        )}
                      </td>

                      <td className="py-3 px-3 font-mono-num">{s.account_login_id}</td>
                      <td className="py-3 px-3 font-mono-num font-bold">{s.market}</td>
                      <td className="py-3 px-3 font-mono-num">
                        ${s.stake.toFixed(2)} &rarr;{" "}
                        <span className="font-bold">
                          ${(s.current_stake ?? s.stake).toFixed(2)}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono-num">
                        Step {s.step} (Loss ${s.cum_loss.toFixed(2)})
                      </td>
                      <td className="py-3 px-3 font-mono-num">
                        {s.wins_count} / {s.trades_count}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono-num font-bold ${
                          s.net_pnl >= 0 ? "text-[var(--ti-profit)]" : "text-[var(--ti-danger)]"
                        }`}
                      >
                        {s.net_pnl >= 0 ? "+" : ""}${s.net_pnl.toFixed(2)}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            isRunning
                              ? "bg-[#16A34A]/15 text-[var(--ti-profit)]"
                              : isPaused
                                ? "bg-[#F59E0B]/15 text-[var(--ti-warning)]"
                                : "bg-slate-500/15 text-[var(--ti-text-muted)]"
                          }`}
                        >
                          <Bot className="h-3 w-3" />
                          {s.status}
                        </span>
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {isRunning && (
                            <button
                              type="button"
                              disabled={busyId === s.id}
                              onClick={() => void handleControl(s, "pause")}
                              className="rounded-lg border p-1.5 text-[var(--ti-warning)] hover:bg-[#F59E0B]/15"
                              style={{ borderColor: "var(--ti-border-subtle)" }}
                              aria-label={`Pause session ${s.id}`}
                              title="Pause session"
                            >
                              <Pause className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {isPaused && (
                            <button
                              type="button"
                              disabled={busyId === s.id}
                              onClick={() => void handleControl(s, "resume")}
                              className="rounded-lg border p-1.5 text-[var(--ti-profit)] hover:bg-[#16A34A]/15"
                              style={{ borderColor: "var(--ti-border-subtle)" }}
                              aria-label={`Resume session ${s.id}`}
                              title="Resume session"
                            >
                              <Play className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {(isRunning || isPaused) && (
                            <button
                              type="button"
                              disabled={busyId === s.id}
                              onClick={() => void handleControl(s, "stop")}
                              className="rounded-lg border p-1.5 text-[var(--ti-danger)] hover:bg-[var(--ti-danger-soft)]"
                              style={{ borderColor: "rgba(220, 38, 38, 0.25)" }}
                              aria-label={`Stop session ${s.id}`}
                              title="Emergency stop session"
                            >
                              <Square className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr>
                        <td colSpan={9} className="pb-3 pt-1">
                          <div
                            className="rounded-xl border p-3 font-mono-num text-[11px]"
                            style={{
                              borderColor: "var(--ti-border-subtle)",
                              backgroundColor: "var(--ti-bg-elevated)",
                            }}
                          >
                            <div className="mb-1 text-[10px] font-bold uppercase text-[var(--ti-text-muted)]">
                              Session Config &amp; Guardrails (TP ${s.take_profit} / SL ${s.stop_loss})
                            </div>
                            <pre className="overflow-x-auto text-[11px] text-[var(--ti-text-secondary)]">
                              {JSON.stringify(s.config, null, 2)}
                            </pre>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}

              {filtered.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-xs text-[var(--ti-text-muted)]">
                    No bot sessions match current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmDangerModal
        open={killSwitchOpen}
        title="Trigger Global Emergency Kill-Switch?"
        description={`Stops all ${stats.running + stats.paused} active/paused bot sessions visible in Fleet Control.`}
        confirmPhrase="KILLSWITCH"
        confirmButtonLabel="Stop All Active Bots"
        requireReason
        tone="danger"
        onCancel={() => setKillSwitchOpen(false)}
        onConfirm={(reason) => void handleKillSwitch(reason)}
      />
    </div>
  );
}
