"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Download,
  RefreshCw,
  Search,
  ShieldAlert,
} from "lucide-react";
import { FALLBACK_BOT_CATALOG, SUPPORTED_MARKETS } from "@/lib/adminCatalog";
import {
  downloadAdminTradesCsv,
  fetchTradeSurveillanceBundle,
  type SurveillanceTradeRecord,
} from "@/services/adminApi";

export function TradeSurveillanceView() {
  const [trades, setTrades] = useState<SurveillanceTradeRecord[]>([]);
  const [serverTotals, setServerTotals] = useState<{
    total: number;
    totalVolume: number;
    netPnl: number;
    flaggedCount: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [liveConnected, setLiveConnected] = useState(false);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [botFilter, setBotFilter] = useState("all");
  const [marketFilter, setMarketFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [flaggedOnly, setFlaggedOnly] = useState(false);

  const loadTrades = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchTradeSurveillanceBundle();
      setTrades(res.trades);
      setServerTotals({
        total: res.total,
        totalVolume: res.totalVolume,
        netPnl: res.netPnl,
        flaggedCount: res.flaggedCount,
      });
      setLiveConnected(res.liveConnected);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTrades();
  }, [loadTrades]);

  const isFlagged = useCallback((tr: SurveillanceTradeRecord): string | null => {
    if (tr.risk_alert === "LARGE_LOSS" || tr.profit <= -1000) return "Large Loss";
    if (tr.risk_alert === "HIGH_STAKE" || tr.buy_price >= 1000 || tr.high_risk_flag) {
      return "High Stake (>= $1,000)";
    }
    return null;
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return trades.filter((tr) => {
      const botOk = botFilter === "all" || tr.bot_slug === botFilter;
      const mOk = marketFilter === "all" || tr.market === marketFilter;
      const sOk = statusFilter === "all" || tr.status === statusFilter;
      const flagOk = !flaggedOnly || isFlagged(tr) !== null;
      const qOk =
        !q ||
        (tr.deriv_contract_id ?? "").toLowerCase().includes(q) ||
        (tr.account_login_id ?? "").toLowerCase().includes(q) ||
        (tr.bot_slug ?? "").toLowerCase().includes(q) ||
        (tr.user_display_name ?? "").toLowerCase().includes(q) ||
        (tr.user_deriv_id ?? "").toLowerCase().includes(q);
      return botOk && mOk && sOk && flagOk && qOk;
    });
  }, [trades, query, botFilter, marketFilter, statusFilter, flaggedOnly, isFlagged]);

  const summary = useMemo(() => {
    const highStake = trades.filter((t) => t.buy_price >= 1000).length;
    const largeLoss = trades.filter((t) => t.profit <= -1000).length;
    const netPnl = serverTotals ? serverTotals.netPnl : filtered.reduce((acc, t) => acc + t.profit, 0);
    return {
      total: serverTotals ? serverTotals.total : trades.length,
      highStake,
      largeLoss,
      netPnl,
    };
  }, [trades, filtered, serverTotals]);

  async function handleBackendCsvExport() {
    setExportNote(null);
    setExportError(null);
    try {
      await downloadAdminTradesCsv({
        bot_slug: botFilter,
        market: marketFilter,
        status: statusFilter,
        high_risk_only: flaggedOnly,
      });
      setExportNote("Downloaded filtered trades CSV from GET /api/v1/admin/trades/export.");
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Backend CSV export unavailable.");
    }
  }

  function handleClientFilteredCsv() {
    const header = [
      "id",
      "executed_at",
      "bot_slug",
      "account_login_id",
      "deriv_contract_id",
      "market",
      "contract_type",
      "barrier",
      "buy_price",
      "payout",
      "profit",
      "status",
      "source",
    ];
    const rows = filtered.map((t) =>
      [
        t.id,
        t.executed_at,
        t.bot_slug ?? "",
        t.account_login_id ?? "",
        t.deriv_contract_id ?? "",
        t.market,
        t.contract_type,
        t.barrier ?? "",
        t.buy_price,
        t.payout,
        t.profit,
        t.status,
        t.source,
      ]
        .map((val) => `"${String(val).replaceAll('"', '""')}"`)
        .join(",")
    );
    const csv = [header.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `trade-insight-surveillance-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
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
              <span className="rounded-full bg-[#06B6D4]/15 px-2.5 py-0.5 font-mono-num text-[10px] font-bold uppercase text-[#0891B2]">
                Phase A6 · Surveillance
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  liveConnected
                    ? "bg-[#16A34A]/15 text-[var(--ti-profit)]"
                    : "bg-[#F59E0B]/15 text-[var(--ti-warning)]"
                }`}
              >
                {liveConnected ? "Live /api/v1/admin/trades" : "Adapter Preview"}
              </span>
            </div>
            <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              Trade Ledger &amp; Exposure Surveillance
            </h1>
            <p className="max-w-3xl text-xs text-[var(--ti-text-secondary)]">
              Inspect executions across all 17 Deriv markets, surface high-stake anomalies
              nearing the <code>$5,000</code> ceiling, and export CSV records.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadTrades()}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-elevated)",
              }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Sync</span>
            </button>

            <button
              type="button"
              onClick={handleClientFilteredCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold hover:border-[var(--ti-border-strong)]"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-elevated)",
              }}
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Filtered CSV</span>
            </button>

            <button
              type="button"
              onClick={() => void handleBackendCsvExport()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF5416] to-[#E11D48] px-3.5 py-2 text-xs font-extrabold text-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Backend CSV</span>
            </button>
          </div>
        </div>

        {(summary.highStake > 0 || summary.largeLoss > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DC2626]/40 bg-[#DC2626]/12 px-3.5 py-2.5 text-xs text-[var(--ti-danger)]">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                <strong>Risk Anomaly Alert:</strong> {summary.highStake} trade(s) &ge;
                $1,000 stake and {summary.largeLoss} large single-contract loss(es) detected.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setFlaggedOnly((v) => !v)}
              className="rounded-lg bg-[#DC2626] px-2.5 py-1 text-[11px] font-bold text-white"
            >
              {flaggedOnly ? "Show All Trades" : "Show Flagged Only"}
            </button>
          </div>
        )}

        {exportNote && (
          <div className="rounded-xl border border-[#16A34A]/35 bg-[#16A34A]/12 px-3.5 py-2 text-xs text-[var(--ti-profit)]">
            {exportNote}
          </div>
        )}
        {exportError && (
          <div className="rounded-xl border border-[#DC2626]/40 bg-[#DC2626]/12 px-3.5 py-2 text-xs text-[var(--ti-danger)]">
            {exportError}
          </div>
        )}
      </section>

      {/* Summary Cards */}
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
            Visible Trades
          </span>
          <p className="mt-2 font-mono-num text-xl font-extrabold">{filtered.length}</p>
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
            High-Stake (&ge; $1k)
          </span>
          <p className="mt-2 font-mono-num text-xl font-extrabold text-[var(--ti-warning)]">
            {summary.highStake}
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
            Large Loss Flags
          </span>
          <p className="mt-2 font-mono-num text-xl font-extrabold text-[var(--ti-danger)]">
            {summary.largeLoss}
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
            Filtered Net P/L
          </span>
          <p
            className={`mt-2 font-mono-num text-xl font-extrabold ${
              summary.netPnl >= 0 ? "text-[var(--ti-profit)]" : "text-[var(--ti-danger)]"
            }`}
          >
            {summary.netPnl >= 0 ? "+" : ""}${summary.netPnl.toFixed(2)}
          </p>
        </div>
      </section>

      {/* Filters + Ledger Table */}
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
              placeholder="Contract ID, login_id, bot..."
              className="w-full bg-transparent text-xs outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={botFilter}
              onChange={(e) => setBotFilter(e.target.value)}
              aria-label="Filter trades by bot"
              className="rounded-xl border px-3 py-1.5 font-bold outline-none"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-elevated)",
              }}
            >
              <option value="all">All Bots</option>
              {FALLBACK_BOT_CATALOG.map((b) => (
                <option key={b.slug} value={b.slug}>
                  {b.name}
                </option>
              ))}
              <option value="copy-trading">Copy Trading</option>
            </select>

            <select
              value={marketFilter}
              onChange={(e) => setMarketFilter(e.target.value)}
              aria-label="Filter trades by market"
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
              aria-label="Filter trades by outcome"
              className="rounded-xl border px-3 py-1.5 font-bold outline-none"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-elevated)",
              }}
            >
              <option value="all">All Outcomes</option>
              <option value="won">Won</option>
              <option value="lost">Lost</option>
              <option value="open">Open</option>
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
                <th className="py-2.5 pr-3">Contract / Time</th>
                <th className="py-2.5 px-3">Trader</th>
                <th className="py-2.5 px-3">Bot &amp; Account</th>
                <th className="py-2.5 px-3">Market</th>
                <th className="py-2.5 px-3">Contract Type</th>
                <th className="py-2.5 px-3 text-right">Buy Price</th>
                <th className="py-2.5 px-3 text-right">Profit</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 pl-3 text-right">Risk Flag</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--ti-border-subtle)" }}>
              {filtered.map((tr) => {
                const flag = isFlagged(tr);
                const traderLabel =
                  tr.user_display_name ||
                  tr.user_deriv_id ||
                  (tr.user_id ? `Trader #${tr.user_id}` : "—");
                return (
                  <tr key={tr.id} className="hover:bg-[var(--ti-bg-elevated)]/60">
                    <td className="py-3 pr-3">
                      <div className="font-mono-num font-bold">
                        {tr.deriv_contract_id || `#${tr.id}`}
                      </div>
                      <div className="text-[10.5px] text-[var(--ti-text-muted)]">
                        {new Date(tr.executed_at).toLocaleString()}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      {tr.user_id ? (
                        <Link
                          href={`/users/${tr.user_id}`}
                          className="font-bold text-[#FF5416] hover:underline"
                        >
                          {traderLabel}
                        </Link>
                      ) : (
                        <span>{traderLabel}</span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold">{tr.bot_name || tr.bot_slug || "Terminal"}</div>
                      <div className="font-mono-num text-[10.5px] text-[var(--ti-text-muted)]">
                        {tr.account_login_id || "—"} &bull;{" "}
                        {tr.source === "live_api" ? "Live" : "Preview"}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono-num font-bold">{tr.market}</td>
                    <td className="py-3 px-3 font-mono-num">
                      {tr.contract_type}
                      {tr.barrier ? ` (${tr.barrier})` : ""} &bull; {tr.duration}
                      {tr.duration_unit}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num font-bold">
                      ${tr.buy_price.toFixed(2)}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono-num font-bold ${
                        tr.profit >= 0 ? "text-[var(--ti-profit)]" : "text-[var(--ti-danger)]"
                      }`}
                    >
                      {tr.profit >= 0 ? "+" : ""}${tr.profit.toFixed(2)}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          tr.status === "won"
                            ? "bg-[#16A34A]/15 text-[var(--ti-profit)]"
                            : tr.status === "lost"
                              ? "bg-[#DC2626]/15 text-[var(--ti-danger)]"
                              : "bg-[#F59E0B]/15 text-[var(--ti-warning)]"
                        }`}
                      >
                        <Activity className="h-3 w-3" />
                        {tr.status}
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-right">
                      {flag ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#DC2626] px-2 py-0.5 text-[10px] font-extrabold text-white">
                          <ShieldAlert className="h-3 w-3" />
                          {flag}
                        </span>
                      ) : (
                        <span className="text-[11px] text-[var(--ti-text-muted)]">Normal</span>
                      )}
                    </td>
                  </tr>
                );
              })}

              {filtered.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-xs text-[var(--ti-text-muted)]">
                    No trades match active filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
