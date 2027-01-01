"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Megaphone,
  Radio,
  RefreshCw,
  Terminal,
  Trash2,
} from "lucide-react";
import { SUPPORTED_MARKETS } from "@/lib/adminCatalog";
import { broadcastLiveSignals, fetchLiveSignals } from "@/services/adminApi";
import {
  AdminConsoleChannel,
  type AdminConsoleEvent,
  type WsConnectionState,
} from "@/services/adminSocket";
import { useAdminAuthStore } from "@/stores/adminAuthStore";
import type { SignalDto } from "@/types/admin";

const TICK_WINDOWS = [50, 100, 250, 500, 1000] as const;

export function SignalStudioView() {
  const { rbacVerified, isPreviewMode } = useAdminAuthStore();

  const [market, setMarket] = useState("ALL");
  const [windowSize, setWindowSize] = useState<number>(100);
  const [minConfidence, setMinConfidence] = useState<number>(80);

  const [signals, setSignals] = useState<SignalDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [broadcasting, setBroadcasting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorNote, setErrorNote] = useState<string | null>(null);

  const [wsState, setWsState] = useState<WsConnectionState>("disconnected");
  const [consoleEvents, setConsoleEvents] = useState<AdminConsoleEvent[]>([]);

  const loadSignals = useCallback(async () => {
    setLoading(true);
    setErrorNote(null);
    try {
      const rows = await fetchLiveSignals(market, windowSize);
      setSignals(rows);
    } catch (err) {
      setSignals([]);
      setErrorNote(err instanceof Error ? err.message : "Failed to load signals from TickHub.");
    } finally {
      setLoading(false);
    }
  }, [market, windowSize]);

  useEffect(() => {
    void loadSignals();
  }, [loadSignals]);

  useEffect(() => {
    const channel = new AdminConsoleChannel(
      (ev) => setConsoleEvents((prev) => [ev, ...prev].slice(0, 80)),
      setWsState
    );
    channel.start();
    return () => channel.stop();
  }, []);

  const eligibleSignals = useMemo(
    () => signals.filter((s) => s.confidence >= minConfidence),
    [signals, minConfidence]
  );

  async function handleBroadcast() {
    setFeedback(null);
    setErrorNote(null);
    if (!rbacVerified || isPreviewMode) {
      setErrorNote("Broadcasting requires a live RBAC Admin JWT (not Preview mode).");
      return;
    }
    setBroadcasting(true);
    try {
      const res = await broadcastLiveSignals(minConfidence, market, windowSize);
      setFeedback(
        `Broadcasted ${res.broadcasted} live signal(s) >= ${minConfidence}% to ${res.recipients ?? 0} connected console(s).`
      );
    } catch (err) {
      setErrorNote(err instanceof Error ? err.message : "Broadcast failed.");
    } finally {
      setBroadcasting(false);
    }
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
              <span className="rounded-full bg-[#F59E0B]/15 px-2.5 py-0.5 font-mono-num text-[10px] font-bold uppercase text-[#D97706]">
                Phase A7 · Signal Studio
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  wsState === "live"
                    ? "bg-[#16A34A]/15 text-[var(--ti-profit)]"
                    : "bg-[#F59E0B]/15 text-[var(--ti-warning)]"
                }`}
              >
                WS Console: {wsState.toUpperCase()}
              </span>
            </div>
            <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              TickHub Signal Engine &amp; Broadcast Studio
            </h1>
            <p className="max-w-3xl text-xs text-[var(--ti-text-secondary)]">
              Inspect live confidence-scored signals from <code>GET /api/v1/signals/live</code>{" "}
              across all 17 markets and push high-confidence alerts via{" "}
              <code>POST /api/v1/signals/broadcast</code>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadSignals()}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-elevated)",
              }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Scan Ticks</span>
            </button>

            <button
              type="button"
              disabled={broadcasting}
              onClick={() => void handleBroadcast()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF5416] to-[#E11D48] px-4 py-2 text-xs font-extrabold text-white shadow-sm disabled:opacity-50"
            >
              <Megaphone className="h-3.5 w-3.5" />
              <span>
                {broadcasting
                  ? "Broadcasting..."
                  : `Broadcast >= ${minConfidence}% (${eligibleSignals.length})`}
              </span>
            </button>
          </div>
        </div>

        {/* Controls Bar */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs"
          style={{
            borderColor: "var(--ti-border-subtle)",
            backgroundColor: "var(--ti-bg-elevated)",
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={market}
              onChange={(e) => setMarket(e.target.value)}
              aria-label="Select signal market"
              className="rounded-xl border px-3 py-1.5 font-bold outline-none"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-surface)",
              }}
            >
              <option value="ALL">All 17 Markets</option>
              {SUPPORTED_MARKETS.map((m) => (
                <option key={m.symbol} value={m.symbol}>
                  {m.label}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1">
              {TICK_WINDOWS.map((win) => (
                <button
                  key={win}
                  type="button"
                  onClick={() => setWindowSize(win)}
                  className={`rounded-lg px-2.5 py-1 font-mono-num text-[11px] font-bold transition ${
                    windowSize === win
                      ? "bg-[#FF5416] text-white"
                      : "bg-[var(--ti-bg-surface)] text-[var(--ti-text-secondary)]"
                  }`}
                >
                  {win}T
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="font-bold text-[var(--ti-text-secondary)]">
              Min Broadcast Confidence:
            </span>
            <input
              type="range"
              min={50}
              max={95}
              step={5}
              value={minConfidence}
              onChange={(e) => setMinConfidence(Number(e.target.value))}
              className="accent-[#FF5416]"
            />
            <span className="w-10 font-mono-num font-extrabold text-[#FF5416]">
              {minConfidence}%
            </span>
          </div>
        </div>

        {feedback && (
          <div className="flex items-center gap-2 rounded-xl border border-[#16A34A]/35 bg-[#16A34A]/12 px-3.5 py-2 text-xs text-[var(--ti-profit)]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}
        {errorNote && (
          <div className="rounded-xl border border-[#DC2626]/40 bg-[#DC2626]/12 px-3.5 py-2 text-xs text-[var(--ti-danger)]">
            {errorNote}
          </div>
        )}
      </section>

      {/* Dual View: Live Signal Cards + /ws/console Stream */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div
          className="rounded-2xl border p-5 lg:col-span-7 space-y-3"
          style={{
            backgroundColor: "var(--ti-bg-surface)",
            borderColor: "var(--ti-border-subtle)",
            boxShadow: "var(--ti-shadow-card)",
          }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Radio className="h-4 w-4 text-[#F59E0B]" />
              <h2 className="text-sm font-extrabold">
                Live Signal Candidates ({signals.length})
              </h2>
            </div>
            <span className="text-[11px] font-bold text-[var(--ti-text-muted)]">
              Eligible (&ge;{minConfidence}%): {eligibleSignals.length}
            </span>
          </div>

          <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
            {signals.map((sig) => {
              const passes = sig.confidence >= minConfidence;
              return (
                <div
                  key={sig.id}
                  className="rounded-xl border p-3.5 space-y-2"
                  style={{
                    borderColor: passes
                      ? "rgba(22, 163, 74, 0.35)"
                      : "var(--ti-border-subtle)",
                    backgroundColor: "var(--ti-bg-elevated)",
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold">{sig.market_label}</span>
                      <span className="rounded bg-[#FF5416]/15 px-2 py-0.5 font-mono-num text-[10px] font-bold text-[#FF5416]">
                        {sig.contract_type}
                        {sig.barrier ? ` (${sig.barrier})` : ""}
                      </span>
                      <span className="rounded bg-[var(--ti-bg-surface)] px-1.5 py-0.5 font-mono-num text-[10px] text-[var(--ti-text-muted)]">
                        {sig.source}
                      </span>
                    </div>
                    <span
                      className={`font-mono-num text-xs font-extrabold ${
                        passes ? "text-[var(--ti-profit)]" : "text-[var(--ti-warning)]"
                      }`}
                    >
                      {sig.confidence}%
                    </span>
                  </div>

                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/15">
                    <div
                      className={`h-full rounded-full ${
                        passes ? "bg-[#16A34A]" : "bg-[#F59E0B]"
                      }`}
                      style={{ width: `${Math.min(100, sig.confidence)}%` }}
                    />
                  </div>

                  <p className="text-xs leading-relaxed text-[var(--ti-text-secondary)]">
                    {sig.rationale}
                  </p>
                </div>
              );
            })}
            {signals.length === 0 && (
              <p className="py-8 text-center text-xs text-[var(--ti-text-muted)]">
                No signals returned. Ensure <code>Trade-Insight-Backend</code> is running on
                port 8000.
              </p>
            )}
          </div>
        </div>

        {/* /ws/console Stream Verification */}
        <div
          className="flex flex-col overflow-hidden rounded-2xl border lg:col-span-5"
          style={{
            backgroundColor: "var(--ti-bg-console)",
            borderColor: "var(--ti-console-border)",
            boxShadow: "var(--ti-shadow-card)",
          }}
        >
          <div
            className="flex items-center justify-between border-b px-4 py-3"
            style={{ borderColor: "var(--ti-console-border)" }}
          >
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-[#FF5416]" />
              <span
                className="text-xs font-extrabold"
                style={{ color: "var(--ti-console-text)" }}
              >
                Broadcast Echo (/ws/console)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setConsoleEvents([])}
              className="rounded-lg p-1 text-[var(--ti-console-muted)] hover:bg-white/10 hover:text-white"
              aria-label="Clear signal console"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <div
            className="flex-1 min-h-80 max-h-[420px] overflow-y-auto px-4 py-3 font-mono-num text-xs space-y-1.5"
            style={{ backgroundColor: "var(--ti-console-body)" }}
          >
            {consoleEvents.length === 0 ? (
              <p style={{ color: "var(--ti-console-muted)" }}>
                Trigger Broadcast &ge; {minConfidence}% (with verified Admin JWT) to observe
                real-time signal events arrive over WebSocket.
              </p>
            ) : (
              consoleEvents.map((ev) => (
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
                  <span style={{ color: "var(--ti-console-text)" }}>{ev.message}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
