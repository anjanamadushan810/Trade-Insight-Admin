"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Copy,
  Edit3,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Star,
  Users,
} from "lucide-react";
import {
  clearAdminCopyDraft,
  createAdminCopyStrategy,
  fetchCopyTradingAdminBundle,
  toggleAdminCopySubscription,
  updateAdminCopyStrategy,
  writeAdminCopyDraft,
  type CopyTradingAdminBundle,
} from "@/services/adminApi";
import { useAdminAuthStore } from "@/stores/adminAuthStore";
import type { CopyStrategyDto } from "@/types/admin";

function SparklineMini({ points, positive }: { points: number[]; positive: boolean }) {
  if (points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = Math.max(1, max - min);
  const width = 84;
  const height = 24;
  const d = points
    .map((val, idx) => {
      const x = (idx / (points.length - 1)) * width;
      const y = height - ((val - min) / range) * (height - 4) - 2;
      return `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <path
        d={d}
        fill="none"
        stroke={positive ? "#16A34A" : "#DC2626"}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CopyTradingAdminView() {
  const { accessToken, rbacVerified, isPreviewMode } = useAdminAuthStore();
  const isLiveAdmin = Boolean(accessToken && rbacVerified && !isPreviewMode);

  const [bundle, setBundle] = useState<CopyTradingAdminBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [errorNote, setErrorNote] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [sSlug, setSSlug] = useState("");
  const [sName, setSName] = useState("");
  const [sDesc, setSDesc] = useState("");
  const [sRisk, setSRisk] = useState("medium");
  const [sWinRate, setSWinRate] = useState(65.0);
  const [sTotalPnl, setSTotalPnl] = useState(500.0);
  const [sDrawdown, setSDrawdown] = useState(8.0);
  const [sFeatured, setSFeatured] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchCopyTradingAdminBundle();
      setBundle(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const strategies = useMemo(() => bundle?.strategies ?? [], [bundle]);
  const subscriptions = useMemo(() => bundle?.subscriptions ?? [], [bundle]);

  const stats = useMemo(() => {
    const activeSubs = subscriptions.filter((s) => s.status === "active").length;
    const lockedSubs = subscriptions.filter(
      (s) => s.status === "paused_tp" || s.status === "paused_sl"
    ).length;
    const featured = strategies.filter((s) => s.is_featured).length;
    return {
      totalStrategies: strategies.length,
      featured,
      activeSubs,
      lockedSubs,
    };
  }, [strategies, subscriptions]);

  function openNewStrategy() {
    setEditingSlug(null);
    setSSlug("");
    setSName("");
    setSDesc("");
    setSRisk("medium");
    setSWinRate(68.0);
    setSTotalPnl(350.0);
    setSDrawdown(7.5);
    setSFeatured(false);
    setFormOpen(true);
  }

  function openEditStrategy(s: CopyStrategyDto) {
    setEditingSlug(s.slug);
    setSSlug(s.slug);
    setSName(s.name);
    setSDesc(s.description);
    setSRisk(s.risk_level);
    setSWinRate(s.win_rate);
    setSTotalPnl(s.total_pnl);
    setSDrawdown(s.drawdown);
    setSFeatured(s.is_featured);
    setFormOpen(true);
  }

  async function handleSaveStrategy(e: React.FormEvent) {
    e.preventDefault();
    setStatusNote(null);
    setErrorNote(null);
    const cleanSlug = sSlug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-");
    if (!cleanSlug || sName.trim().length < 2) {
      setErrorNote("Strategy slug and name (min 2 chars) are required.");
      return;
    }
    if (sDesc.trim().length < 4) {
      setErrorNote("Strategy description must be at least 4 characters.");
      return;
    }
    if (sWinRate < 0 || sWinRate > 100 || sDrawdown < 0 || sDrawdown > 100) {
      setErrorNote("Win Rate and Drawdown must be between 0% and 100%.");
      return;
    }

    const existing = strategies.find((x) => x.slug === editingSlug);
    if (isLiveAdmin) {
      try {
        if (existing && editingSlug) {
          await updateAdminCopyStrategy(editingSlug, {
            name: sName.trim(),
            description: sDesc.trim(),
            risk_level: sRisk,
            win_rate: sWinRate,
            total_pnl: sTotalPnl,
            drawdown: sDrawdown,
            is_featured: sFeatured,
          });
        } else {
          await createAdminCopyStrategy({
            slug: cleanSlug,
            name: sName.trim(),
            description: sDesc.trim(),
            risk_level: sRisk,
            win_rate: sWinRate,
            total_pnl: sTotalPnl,
            drawdown: sDrawdown,
            is_featured: sFeatured,
            is_active: true,
          });
        }
        setFormOpen(false);
        setStatusNote(`Saved copy strategy '${sName.trim()}' in backend & AuditLog.`);
        await loadData();
        return;
      } catch (err) {
        setErrorNote(err instanceof Error ? err.message : "Failed to save copy strategy.");
        return;
      }
    }

    const nextItem: CopyStrategyDto = {
      id: existing?.id ?? Date.now(),
      slug: cleanSlug,
      name: sName.trim(),
      description: sDesc.trim(),
      risk_level: sRisk,
      win_rate: sWinRate,
      total_pnl: sTotalPnl,
      drawdown: sDrawdown,
      is_featured: sFeatured,
      is_active: existing?.is_active ?? true,
      sparkline: existing?.sparkline ?? [100, 106, 112, 118, 125, 132],
    };

    const nextList = existing
      ? strategies.map((x) => (x.slug === editingSlug ? nextItem : x))
      : [nextItem, ...strategies];

    writeAdminCopyDraft({ strategies: nextList });
    setFormOpen(false);
    setStatusNote(`Saved strategy '${nextItem.name}' in Adapter Preview.`);
    void loadData();
  }

  async function handleToggleFeatured(slug: string) {
    setErrorNote(null);
    const target = strategies.find((s) => s.slug === slug);
    if (!target) return;
    if (isLiveAdmin) {
      try {
        await updateAdminCopyStrategy(slug, { is_featured: !target.is_featured });
        setStatusNote(`Updated featured flag for '${slug}' in backend.`);
        await loadData();
        return;
      } catch (err) {
        setErrorNote(err instanceof Error ? err.message : "Failed to toggle featured flag.");
        return;
      }
    }
    const nextList = strategies.map((s) =>
      s.slug === slug ? { ...s, is_featured: !s.is_featured } : s
    );
    writeAdminCopyDraft({ strategies: nextList });
    setStatusNote(`Toggled featured status for '${slug}' in Adapter Preview.`);
    void loadData();
  }

  async function handleToggleStrategyActive(s: CopyStrategyDto) {
    setErrorNote(null);
    const nextActive = s.is_active === false;
    if (isLiveAdmin) {
      try {
        await updateAdminCopyStrategy(s.slug, { is_active: nextActive });
        setStatusNote(`Strategy '${s.name}' ${nextActive ? "enabled" : "disabled"} in backend.`);
        await loadData();
        return;
      } catch (err) {
        setErrorNote(err instanceof Error ? err.message : "Failed to update strategy status.");
        return;
      }
    }
    const nextList = strategies.map((item) =>
      item.slug === s.slug ? { ...item, is_active: nextActive } : item
    );
    writeAdminCopyDraft({ strategies: nextList });
    setStatusNote(`Strategy '${s.name}' staged as ${nextActive ? "active" : "disabled"}.`);
    void loadData();
  }

  async function handleToggleSubStatus(id: number, currentStatus: string) {
    setErrorNote(null);
    if (isLiveAdmin) {
      try {
        const res = await toggleAdminCopySubscription(id, "Admin subscription toggle");
        setStatusNote(`Subscription #${id} updated to '${res.status}' in backend.`);
        await loadData();
        return;
      } catch (err) {
        setErrorNote(err instanceof Error ? err.message : "Failed to toggle subscription.");
        return;
      }
    }
    const nextStatus = currentStatus === "active" ? "paused" : "active";
    writeAdminCopyDraft({ subStatusOverrides: { [id]: nextStatus } });
    setStatusNote(`Subscription #${id} staged to '${nextStatus}' in Adapter Preview.`);
    void loadData();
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
              <span className="rounded-full bg-[#0EA5E9]/15 px-2.5 py-0.5 font-mono-num text-[10px] font-bold uppercase text-[#0284C7]">
                Phase A7 · Copy Trading
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  bundle?.liveStrategiesConnected
                    ? "bg-[#16A34A]/15 text-[var(--ti-profit)]"
                    : "bg-[#F59E0B]/15 text-[var(--ti-warning)]"
                }`}
              >
                {bundle?.liveStrategiesConnected
                  ? "Live /copy-trading/strategies"
                  : "Offline Fallback"}
              </span>
              {bundle?.hasDraft && (
                <span className="rounded-full bg-[#F59E0B]/15 px-2.5 py-0.5 text-[10px] font-bold text-[var(--ti-warning)]">
                  Adapter Preview Draft Active
                </span>
              )}
            </div>
            <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              Copy-Trading Leaderboard &amp; Subscriptions
            </h1>
            <p className="max-w-3xl text-xs text-[var(--ti-text-secondary)]">
              Manage master copy strategies served via{" "}
              <code>GET /api/v1/copy-trading/strategies</code> and monitor follower{" "}
              <code>CopySubscription</code> TP/SL locks.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadData()}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-elevated)",
              }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Sync</span>
            </button>

            {bundle?.hasDraft && (
              <button
                type="button"
                onClick={() => {
                  clearAdminCopyDraft();
                  void loadData();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/12 px-3 py-2 text-xs font-bold text-[var(--ti-warning)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Drafts</span>
              </button>
            )}

            <button
              type="button"
              onClick={openNewStrategy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF5416] to-[#E11D48] px-3.5 py-2 text-xs font-extrabold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Master Strategy</span>
            </button>
          </div>
        </div>

        {statusNote && (
          <div className="flex items-center gap-2 rounded-xl border border-[#16A34A]/35 bg-[#16A34A]/12 px-3.5 py-2 text-xs text-[var(--ti-profit)]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusNote}</span>
          </div>
        )}
        {errorNote && (
          <div className="rounded-xl border border-[#DC2626]/40 bg-[#DC2626]/12 px-3.5 py-2 text-xs text-[var(--ti-danger)]">
            {errorNote}
          </div>
        )}
      </section>

      {/* KPI Row */}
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
            Master Strategies
          </span>
          <p className="mt-2 font-mono-num text-xl font-extrabold">{stats.totalStrategies}</p>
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
            Featured Leaders
          </span>
          <p className="mt-2 font-mono-num text-xl font-extrabold text-[#F59E0B]">
            {stats.featured}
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
            Active Followers
          </span>
          <p className="mt-2 font-mono-num text-xl font-extrabold text-[var(--ti-profit)]">
            {stats.activeSubs}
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
            TP/SL Auto-Paused
          </span>
          <p className="mt-2 font-mono-num text-xl font-extrabold text-[#FF5416]">
            {stats.lockedSubs}
          </p>
        </div>
      </section>

      {/* Master Strategies Table + Form */}
      <section
        className="rounded-2xl border p-5 space-y-4"
        style={{
          backgroundColor: "var(--ti-bg-surface)",
          borderColor: "var(--ti-border-subtle)",
          boxShadow: "var(--ti-shadow-card)",
        }}
      >
        <div className="flex items-center gap-2">
          <Copy className="h-4 w-4 text-[#0EA5E9]" />
          <h2 className="text-sm font-extrabold">Master Strategies Leaderboard</h2>
        </div>

        {formOpen && (
          <form
            onSubmit={handleSaveStrategy}
            className="rounded-xl border p-4 space-y-3"
            style={{
              borderColor: "rgba(14, 165, 233, 0.38)",
              backgroundColor: "var(--ti-bg-elevated)",
            }}
          >
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0EA5E9]">
              {editingSlug ? `Edit Strategy · ${editingSlug}` : "Add Master Strategy"}
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                required
                disabled={editingSlug !== null}
                value={sSlug}
                onChange={(e) => setSSlug(e.target.value)}
                placeholder="slug (e.g. jump-momentum-alpha)"
                className="rounded-xl border px-3 py-2 font-mono-num text-xs outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              />
              <input
                type="text"
                required
                value={sName}
                onChange={(e) => setSName(e.target.value)}
                placeholder="Strategy Display Name"
                className="rounded-xl border px-3 py-2 text-xs outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              />
              <select
                value={sRisk}
                onChange={(e) => setSRisk(e.target.value)}
                aria-label="Strategy risk level"
                className="rounded-xl border px-3 py-2 text-xs font-bold outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              >
                <option value="low">low</option>
                <option value="medium">medium</option>
                <option value="high">high</option>
              </select>

              <input
                type="number"
                step="0.1"
                value={sWinRate}
                onChange={(e) => setSWinRate(Number(e.target.value) || 0)}
                placeholder="Win Rate (%)"
                className="rounded-xl border px-3 py-2 font-mono-num text-xs outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              />
              <input
                type="number"
                step="0.1"
                value={sTotalPnl}
                onChange={(e) => setSTotalPnl(Number(e.target.value) || 0)}
                placeholder="Total PnL ($)"
                className="rounded-xl border px-3 py-2 font-mono-num text-xs outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              />
              <input
                type="number"
                step="0.1"
                value={sDrawdown}
                onChange={(e) => setSDrawdown(Number(e.target.value) || 0)}
                placeholder="Max Drawdown (%)"
                className="rounded-xl border px-3 py-2 font-mono-num text-xs outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              />
            </div>

            <textarea
              rows={2}
              value={sDesc}
              onChange={(e) => setSDesc(e.target.value)}
              placeholder="Strategy rationale & rules..."
              className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-surface)",
              }}
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={sFeatured}
                  onChange={(e) => setSFeatured(e.target.checked)}
                  className="accent-[#FF5416]"
                />
                <span>Featured on Leaderboard</span>
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-xl border px-3 py-1.5 text-xs font-bold"
                  style={{ borderColor: "var(--ti-border-subtle)" }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#0EA5E9] px-4 py-1.5 text-xs font-extrabold text-white"
                >
                  {isLiveAdmin ? "Save Strategy" : "Stage Strategy"}
                </button>
              </div>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead>
              <tr
                className="border-b text-[10.5px] font-bold uppercase tracking-wider text-[var(--ti-text-muted)]"
                style={{ borderColor: "var(--ti-border-subtle)" }}
              >
                <th className="py-2.5 pr-3">Strategy</th>
                <th className="py-2.5 px-3">Risk</th>
                <th className="py-2.5 px-3 text-right">Win Rate</th>
                <th className="py-2.5 px-3 text-right">Total P/L</th>
                <th className="py-2.5 px-3 text-right">Drawdown</th>
                <th className="py-2.5 px-3">Curve</th>
                <th className="py-2.5 px-3">Followers</th>
                <th className="py-2.5 px-3">Featured</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 pl-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--ti-border-subtle)" }}>
              {strategies.map((s) => (
                <tr key={s.slug} className="hover:bg-[var(--ti-bg-elevated)]/60">
                  <td className="py-3 pr-3">
                    <div className="font-extrabold">{s.name}</div>
                    <div className="text-[11px] text-[var(--ti-text-muted)] line-clamp-1">
                      {s.description}
                    </div>
                  </td>
                  <td className="py-3 px-3 capitalize">{s.risk_level}</td>
                  <td className="py-3 px-3 text-right font-mono-num font-bold">
                    {s.win_rate.toFixed(1)}%
                  </td>
                  <td
                    className={`py-3 px-3 text-right font-mono-num font-bold ${
                      s.total_pnl >= 0 ? "text-[var(--ti-profit)]" : "text-[var(--ti-danger)]"
                    }`}
                  >
                    +${s.total_pnl.toFixed(2)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-num text-[var(--ti-warning)]">
                    {s.drawdown.toFixed(1)}%
                  </td>
                  <td className="py-3 px-3">
                    <SparklineMini points={s.sparkline} positive={s.total_pnl >= 0} />
                  </td>
                  <td className="py-3 px-3 font-mono-num">
                    {s.active_subscribers_count ?? 0} / {s.subscribers_count ?? 0}
                  </td>
                  <td className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => void handleToggleFeatured(s.slug)}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        s.is_featured
                          ? "bg-[#F59E0B]/18 text-[var(--ti-warning)]"
                          : "bg-[var(--ti-bg-elevated)] text-[var(--ti-text-muted)]"
                      }`}
                    >
                      <Star className="h-3 w-3" />
                      {s.is_featured ? "Featured" : "Standard"}
                    </button>
                  </td>
                  <td className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => void handleToggleStrategyActive(s)}
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        s.is_active !== false
                          ? "bg-[#16A34A]/15 text-[var(--ti-profit)]"
                          : "bg-[#DC2626]/15 text-[var(--ti-danger)]"
                      }`}
                    >
                      {s.is_active !== false ? "Active" : "Disabled"}
                    </button>
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() => openEditStrategy(s)}
                      className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold hover:border-[#FF5416]"
                      style={{
                        borderColor: "var(--ti-border-subtle)",
                        backgroundColor: "var(--ti-bg-elevated)",
                      }}
                    >
                      <Edit3 className="h-3 w-3" />
                      <span>Edit</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Follower Subscriptions Table */}
      <section
        className="rounded-2xl border p-5 space-y-4"
        style={{
          backgroundColor: "var(--ti-bg-surface)",
          borderColor: "var(--ti-border-subtle)",
          boxShadow: "var(--ti-shadow-card)",
        }}
      >
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-[#8B5CF6]" />
          <h2 className="text-sm font-extrabold">
            Follower Copy Subscriptions ({subscriptions.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] text-left text-xs">
            <thead>
              <tr
                className="border-b text-[10.5px] font-bold uppercase tracking-wider text-[var(--ti-text-muted)]"
                style={{ borderColor: "var(--ti-border-subtle)" }}
              >
                <th className="py-2 pr-3">Subscription</th>
                <th className="py-2 px-3">Trader</th>
                <th className="py-2 px-3">Account</th>
                <th className="py-2 px-3">Stake / Guardrails</th>
                <th className="py-2 px-3 text-right">Net P/L</th>
                <th className="py-2 px-3">Status</th>
                <th className="py-2 pl-3 text-right">Toggle</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--ti-border-subtle)" }}>
              {subscriptions.map((sub) => {
                const isActive = sub.status === "active";
                const isLocked = sub.status === "paused_tp" || sub.status === "paused_sl";
                return (
                  <tr key={sub.id} className="hover:bg-[var(--ti-bg-elevated)]/60">
                    <td className="py-3 pr-3">
                      <div className="font-bold">{sub.strategy_name}</div>
                      <div className="text-[10.5px] text-[var(--ti-text-muted)]">
                        #{sub.id} &bull; {sub.source === "live_api" ? "Live API" : "Preview"}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-semibold">
                      {sub.user_display_name || sub.user_deriv_id || (sub.user_id ? `Trader #${sub.user_id}` : "—")}
                    </td>
                    <td className="py-3 px-3 font-mono-num">{sub.account_login_id}</td>
                    <td className="py-3 px-3 font-mono-num">
                      ${sub.stake_override} (TP ${sub.take_profit} / SL ${sub.stop_loss})
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono-num font-bold ${
                        sub.net_pnl >= 0 ? "text-[var(--ti-profit)]" : "text-[var(--ti-danger)]"
                      }`}
                    >
                      {sub.net_pnl >= 0 ? "+" : ""}${sub.net_pnl.toFixed(2)}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          isActive
                            ? "bg-[#16A34A]/15 text-[var(--ti-profit)]"
                            : isLocked
                              ? "bg-[#FF5416]/15 text-[#FF5416]"
                              : "bg-[#F59E0B]/15 text-[var(--ti-warning)]"
                        }`}
                      >
                        {sub.status}
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleSubStatus(sub.id, sub.status)}
                        className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold hover:border-[#FF5416]"
                        style={{
                          borderColor: "var(--ti-border-subtle)",
                          backgroundColor: "var(--ti-bg-elevated)",
                        }}
                      >
                        {isActive ? (
                          <>
                            <Pause className="h-3 w-3" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3 w-3" />
                            <span>Activate</span>
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
