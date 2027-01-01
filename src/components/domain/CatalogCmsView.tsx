"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  Edit3,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Store,
  Trash2,
} from "lucide-react";
import {
  FALLBACK_BOT_CATALOG,
  FALLBACK_CURATED_PRESETS,
  REMOVED_BOT_SLUGS,
  SUPPORTED_MARKETS,
} from "@/lib/adminCatalog";
import {
  clearAdminCatalogDraft,
  createAdminPreset,
  deleteAdminPreset,
  fetchCatalogCmsBundle,
  readAdminCatalogDraft,
  reorderAdminCatalogBots,
  updateAdminCatalogBot,
  updateAdminPreset,
  writeAdminCatalogDraft,
} from "@/services/adminApi";
import { useAdminAuthStore } from "@/stores/adminAuthStore";
import type { BotCatalogItemDto, BotPresetDto } from "@/types/admin";

const BOT_CATEGORIES = [
  { key: "all", label: "All Bots" },
  { key: "analyzers", label: "Digit Analyzers" },
  { key: "multi-market", label: "Multi-Market" },
  { key: "auto-traders", label: "Auto-Traders" },
  { key: "accumulators", label: "Accumulators" },
];

const BADGE_PRESETS = [
  "POPULAR",
  "MULTI",
  "NEW",
  "FAST",
  "PRO",
  "HOT",
  "TOP PICK",
  "9 MODES",
  "CLASSIC",
];

function badgeGradient(badge?: string | null): string {
  const b = (badge ?? "").toUpperCase();
  if (b === "POPULAR" || b === "HOT") {
    return "bg-gradient-to-r from-[#FF5416] to-[#E11D48] text-white";
  }
  if (b === "PRO" || b === "TOP PICK") {
    return "bg-gradient-to-r from-[#F59E0B] to-[#D97706] text-white";
  }
  if (b === "NEW" || b === "9 MODES") {
    return "bg-gradient-to-r from-[#8B5CF6] to-[#6366F1] text-white";
  }
  if (b === "MULTI") {
    return "bg-gradient-to-r from-[#06B6D4] to-[#0284C7] text-white";
  }
  return "bg-gradient-to-r from-[#10B981] to-[#059669] text-white";
}

export function CatalogCmsView() {
  const { accessToken, rbacVerified, isPreviewMode } = useAdminAuthStore();
  const isLiveAdmin = Boolean(accessToken && rbacVerified && !isPreviewMode);

  const [tools, setTools] = useState<BotCatalogItemDto[]>(FALLBACK_BOT_CATALOG);
  const [presets, setPresets] = useState<BotPresetDto[]>(FALLBACK_CURATED_PRESETS);
  const [backendOnline, setBackendOnline] = useState(false);
  const [loading, setLoading] = useState(true);
  const [hasDraft, setHasDraft] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [errorNote, setErrorNote] = useState<string | null>(null);

  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");

  // Bot catalog editor state
  const [editingBot, setEditingBot] = useState<BotCatalogItemDto | null>(null);

  // Preset editor state
  const [presetFormOpen, setPresetFormOpen] = useState(false);
  const [editingPresetSlug, setEditingPresetSlug] = useState<string | null>(null);
  const [pSlug, setPSlug] = useState("");
  const [pName, setPName] = useState("");
  const [pTier, setPTier] = useState("FREE");
  const [pCategory, setPCategory] = useState("Digits");
  const [pMarket, setPMarket] = useState("1HZ100V");
  const [pContract, setPContract] = useState("DIGITDIFF");
  const [pStrategy, setPStrategy] = useState("fixed");
  const [pStake, setPStake] = useState(1.0);
  const [pTp, setPTp] = useState(10.0);
  const [pSl, setPSl] = useState(10.0);
  const [pMult, setPMult] = useState(2.1);
  const [pSteps, setPSteps] = useState(4);
  const [pBarrier, setPBarrier] = useState("");
  const [pRoute, setPRoute] = useState("/bots/digit-pulse");
  const [pDesc, setPDesc] = useState("");

  const syncCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const bundle = await fetchCatalogCmsBundle();
      setBackendOnline(bundle.backendOnline);
      const draft = bundle.liveAdminConnected ? {} : readAdminCatalogDraft();
      const draftActive = Boolean(draft.tools || draft.presets);
      setHasDraft(draftActive);

      const liveTools = bundle.backendOnline ? bundle.tools : FALLBACK_BOT_CATALOG;
      const cleanTools = (draft.tools ?? liveTools)
        .filter((t) => !REMOVED_BOT_SLUGS.has(t.slug))
        .map((t, idx) => ({
          ...t,
          sort_order: t.sort_order ?? idx + 1,
          is_enabled: t.is_enabled ?? true,
        }));

      const livePresets = bundle.backendOnline ? bundle.presets : FALLBACK_CURATED_PRESETS;
      const cleanPresets = (draft.presets ?? livePresets).filter(
        (p) => !p.bot_route.includes("cloud-pilot")
      );

      setTools(cleanTools);
      setPresets(cleanPresets);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void syncCatalog();
  }, [syncCatalog]);

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tools
      .filter((t) => {
        const catOk = category === "all" || t.category === category;
        const qOk =
          !q ||
          t.name.toLowerCase().includes(q) ||
          t.slug.toLowerCase().includes(q) ||
          t.tagline.toLowerCase().includes(q);
        return catOk && qOk;
      })
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  }, [tools, category, query]);

  const disabledCount = useMemo(
    () => tools.filter((t) => t.is_enabled === false).length,
    [tools]
  );

  function commitTools(nextTools: BotCatalogItemDto[], message: string) {
    setTools(nextTools);
    writeAdminCatalogDraft({ tools: nextTools });
    setHasDraft(true);
    setStatusNote(message);
  }

  async function handleMoveBot(slug: string, dir: -1 | 1) {
    if (category !== "all" || query.trim() !== "") {
      setErrorNote("Clear category and search filters before reordering catalog items.");
      return;
    }
    const ordered = [...tools].sort(
      (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
    );
    const idx = ordered.findIndex((t) => t.slug === slug);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= ordered.length) return;
    const [moved] = ordered.splice(idx, 1);
    ordered.splice(target, 0, moved);
    const reindexed = ordered.map((item, i) => ({ ...item, sort_order: i + 1 }));

    if (isLiveAdmin) {
      setErrorNote(null);
      try {
        const persisted = await reorderAdminCatalogBots(reindexed.map((t) => t.slug));
        setTools(persisted);
        setStatusNote(`Persisted catalog order for '${slug}' in backend.`);
        return;
      } catch (err) {
        setErrorNote(err instanceof Error ? err.message : "Failed to reorder catalog.");
        return;
      }
    }
    commitTools(reindexed, `Updated sort order for '${slug}' in Adapter Preview.`);
  }

  async function handleToggleBotEnabled(slug: string) {
    const current = tools.find((t) => t.slug === slug);
    if (!current) return;
    const nextEnabled = current.is_enabled === false;
    if (isLiveAdmin) {
      setErrorNote(null);
      try {
        const updated = await updateAdminCatalogBot(slug, { is_enabled: nextEnabled });
        setTools((prev) => prev.map((t) => (t.slug === slug ? updated : t)));
        setStatusNote(`Persisted visibility status for '${slug}' in backend.`);
        return;
      } catch (err) {
        setErrorNote(err instanceof Error ? err.message : "Failed to update bot visibility.");
        return;
      }
    }
    const next = tools.map((t) =>
      t.slug === slug ? { ...t, is_enabled: nextEnabled } : t
    );
    commitTools(next, `Toggled visibility status for '${slug}' in Adapter Preview.`);
  }

  async function handleSaveBotEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingBot) return;
    setErrorNote(null);
    if (!editingBot.name.trim() || !editingBot.tagline.trim()) {
      setErrorNote("Bot name and tagline are required.");
      return;
    }
    if (isLiveAdmin) {
      try {
        const updated = await updateAdminCatalogBot(editingBot.slug, {
          name: editingBot.name.trim(),
          tagline: editingBot.tagline.trim(),
          badge: editingBot.badge ?? null,
          risk_level: editingBot.risk_level,
          is_enabled: editingBot.is_enabled,
        });
        setTools((prev) => prev.map((t) => (t.slug === editingBot.slug ? updated : t)));
        setStatusNote(`Saved catalog metadata for '${updated.name}' in backend.`);
        setEditingBot(null);
        return;
      } catch (err) {
        setErrorNote(err instanceof Error ? err.message : "Failed to save catalog edit.");
        return;
      }
    }
    const next = tools.map((t) =>
      t.slug === editingBot.slug ? { ...editingBot } : t
    );
    commitTools(next, `Updated catalog metadata for '${editingBot.name}' in Adapter Preview.`);
    setEditingBot(null);
  }

  function openNewPreset() {
    setEditingPresetSlug(null);
    setPSlug("");
    setPName("");
    setPTier("FREE");
    setPCategory("Digits");
    setPMarket("1HZ100V");
    setPContract("DIGITDIFF");
    setPStrategy("fixed");
    setPStake(1.0);
    setPTp(10.0);
    setPSl(10.0);
    setPMult(2.1);
    setPSteps(4);
    setPBarrier("4");
    setPRoute(tools[0]?.route ?? "/bots/digit-pulse");
    setPDesc("");
    setPresetFormOpen(true);
  }

  function openEditPreset(p: BotPresetDto) {
    setEditingPresetSlug(p.slug);
    setPSlug(p.slug);
    setPName(p.name);
    setPTier(p.tier);
    setPCategory(p.category);
    setPMarket(p.market);
    setPContract(p.contract_type);
    setPStrategy(p.strategy);
    setPStake(p.stake);
    setPTp(p.take_profit);
    setPSl(p.stop_loss);
    setPMult(p.multiplier);
    setPSteps(p.max_steps);
    setPBarrier(p.barrier ?? "");
    setPRoute(p.bot_route);
    setPDesc(p.description);
    setPresetFormOpen(true);
  }

  async function handleSavePreset(e: React.FormEvent) {
    e.preventDefault();
    setErrorNote(null);
    const cleanSlug = pSlug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-");
    if (!cleanSlug || !pName.trim() || !pDesc.trim()) {
      setErrorNote("Preset slug, name, and description are required.");
      return;
    }
    if (pStake < 0.35 || pStake > 5000) {
      setErrorNote("Preset stake must stay within $0.35 – $5,000.00.");
      return;
    }
    if (pTp <= 0 || pSl <= 0) {
      setErrorNote("Take Profit and Stop Loss must be greater than $0.00.");
      return;
    }
    if (pMult < 1 || pMult > 50 || pSteps < 0 || pSteps > 100) {
      setErrorNote("Multiplier must be 1–50x and max steps 0–100.");
      return;
    }

    const record: BotPresetDto = {
      slug: cleanSlug,
      name: pName.trim(),
      tier: pTier,
      category: pCategory,
      market: pMarket,
      contract_type: pContract,
      strategy: pStrategy,
      stake: pStake,
      take_profit: pTp,
      stop_loss: pSl,
      multiplier: pMult,
      max_steps: pSteps,
      barrier: pBarrier.trim() ? pBarrier.trim() : null,
      description: pDesc.trim(),
      bot_route: pRoute,
    };

    const exists =
      editingPresetSlug !== null &&
      presets.some((item) => item.slug === editingPresetSlug);

    if (isLiveAdmin) {
      try {
        if (exists && editingPresetSlug) {
          await updateAdminPreset(editingPresetSlug, record);
        } else {
          await createAdminPreset({ ...record, is_active: true });
        }
        setPresetFormOpen(false);
        await syncCatalog();
        setStatusNote(`Saved preset '${record.name}' to DB & AuditLog.`);
        return;
      } catch (err) {
        setErrorNote(err instanceof Error ? err.message : "Failed to save preset.");
        return;
      }
    }

    const nextPresets = exists
      ? presets.map((item) => (item.slug === editingPresetSlug ? record : item))
      : [record, ...presets.filter((item) => item.slug !== cleanSlug)];

    setPresets(nextPresets);
    writeAdminCatalogDraft({ presets: nextPresets });
    setHasDraft(true);
    setPresetFormOpen(false);
    setStatusNote(`Saved preset '${record.name}' in Adapter Preview.`);
  }

  async function handleDeletePreset(slug: string) {
    if (isLiveAdmin) {
      setErrorNote(null);
      try {
        await deleteAdminPreset(slug);
        await syncCatalog();
        setStatusNote(`Deleted preset '${slug}' from DB.`);
        return;
      } catch (err) {
        setErrorNote(err instanceof Error ? err.message : "Failed to delete preset.");
        return;
      }
    }
    const nextPresets = presets.filter((p) => p.slug !== slug);
    setPresets(nextPresets);
    writeAdminCatalogDraft({ presets: nextPresets });
    setHasDraft(true);
    setStatusNote(`Removed preset '${slug}' from Adapter Preview.`);
  }

  function handleResetDrafts() {
    clearAdminCatalogDraft();
    setHasDraft(false);
    setStatusNote("Catalog & preset drafts cleared; synced live FastAPI values.");
    void syncCatalog();
  }

  function handleExportCatalogJson() {
    const payload = {
      exported_at: new Date().toISOString(),
      bot_catalog: tools,
      curated_presets: presets,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `trade-insight-catalog-${new Date().toISOString().slice(0, 10)}.json`;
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
              <span className="rounded-full bg-[#F43F5E]/15 px-2.5 py-0.5 font-mono-num text-[10px] font-bold uppercase text-[#F43F5E]">
                Phase A4 · Catalog CMS
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  backendOnline
                    ? "bg-[#16A34A]/15 text-[var(--ti-profit)]"
                    : "bg-[#F59E0B]/15 text-[var(--ti-warning)]"
                }`}
              >
                {backendOnline ? "Live Backend Synced" : "Offline Catalog Fallback"}
              </span>
              {hasDraft && (
                <span className="rounded-full bg-[#F59E0B]/15 px-2.5 py-0.5 text-[10px] font-bold text-[var(--ti-warning)]">
                  Adapter Preview Active
                </span>
              )}
            </div>
            <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              9-Bot Catalog &amp; Store Presets CMS
            </h1>
            <p className="max-w-3xl text-xs text-[var(--ti-text-secondary)]">
              Manage all {tools.length} active trading engines synced from{" "}
              <code>GET /api/v1/platform/bootstrap</code> and curated presets from{" "}
              <code>GET /api/v1/store/presets</code>. Removed legacy bots stay excluded.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void syncCatalog()}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold hover:border-[var(--ti-border-strong)]"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-elevated)",
              }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Sync Live</span>
            </button>

            {hasDraft && (
              <button
                type="button"
                onClick={handleResetDrafts}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/12 px-3 py-2 text-xs font-bold text-[var(--ti-warning)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Drafts</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportCatalogJson}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF5416] to-[#E11D48] px-3.5 py-2 text-xs font-extrabold text-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export JSON</span>
            </button>
          </div>
        </div>

        {disabledCount > 0 && (
          <div className="flex items-center gap-2 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/12 px-3.5 py-2 text-xs text-[var(--ti-warning)]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              {disabledCount} bot(s) marked disabled in Adapter Preview. Running user
              sessions should be reviewed in Fleet Control before disabling in production.
            </span>
          </div>
        )}

        {statusNote && (
          <div className="flex items-center gap-2 rounded-xl border border-[#16A34A]/35 bg-[#16A34A]/12 px-3.5 py-2 text-xs text-[var(--ti-profit)]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusNote}</span>
          </div>
        )}

        {errorNote && (
          <div className="flex items-center gap-2 rounded-xl border border-[#DC2626]/35 bg-[#DC2626]/12 px-3.5 py-2 text-xs text-[var(--ti-danger)]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorNote}</span>
          </div>
        )}
      </section>

      {/* Section 1: 9-Bot Catalog Table + Editor */}
      <section
        className="rounded-2xl border p-5 space-y-4"
        style={{
          backgroundColor: "var(--ti-bg-surface)",
          borderColor: "var(--ti-border-subtle)",
          boxShadow: "var(--ti-shadow-card)",
        }}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Store className="h-4 w-4 text-[#FF5416]" />
            <h2 className="text-sm font-extrabold">
              Bot Catalog Items ({filteredTools.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex items-center gap-2 rounded-xl border px-3 py-1.5"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-elevated)",
              }}
            >
              <Search className="h-3.5 w-3.5 text-[var(--ti-text-muted)]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search bots..."
                className="w-36 bg-transparent text-xs outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {BOT_CATEGORIES.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setCategory(c.key)}
                  className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                    category === c.key
                      ? "bg-[#FF5416] text-white"
                      : "bg-[var(--ti-bg-elevated)] text-[var(--ti-text-secondary)] hover:text-[var(--ti-text-primary)]"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {editingBot && (
          <form
            onSubmit={handleSaveBotEdit}
            className="rounded-xl border p-4 space-y-4"
            style={{
              borderColor: "rgba(255, 84, 22, 0.38)",
              backgroundColor: "var(--ti-bg-elevated)",
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#FF5416]">
                Edit Bot Metadata · {editingBot.slug}
              </h3>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${badgeGradient(
                  editingBot.badge
                )}`}
              >
                {editingBot.badge || "NO BADGE"}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[var(--ti-text-secondary)]">
                  Display Name
                </label>
                <input
                  type="text"
                  value={editingBot.name}
                  onChange={(e) =>
                    setEditingBot((b) => (b ? { ...b, name: e.target.value } : null))
                  }
                  className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                  style={{
                    borderColor: "var(--ti-border-subtle)",
                    backgroundColor: "var(--ti-bg-surface)",
                  }}
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[var(--ti-text-secondary)]">
                  Badge Pill
                </label>
                <select
                  value={editingBot.badge ?? ""}
                  onChange={(e) =>
                    setEditingBot((b) =>
                      b ? { ...b, badge: e.target.value || null } : null
                    )
                  }
                  aria-label="Bot badge"
                  className="w-full rounded-xl border px-3 py-2 text-xs font-bold outline-none"
                  style={{
                    borderColor: "var(--ti-border-subtle)",
                    backgroundColor: "var(--ti-bg-surface)",
                  }}
                >
                  <option value="">None</option>
                  {BADGE_PRESETS.map((bp) => (
                    <option key={bp} value={bp}>
                      {bp}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[var(--ti-text-secondary)]">
                  Risk Level
                </label>
                <select
                  value={editingBot.risk_level}
                  onChange={(e) =>
                    setEditingBot((b) =>
                      b ? { ...b, risk_level: e.target.value } : null
                    )
                  }
                  aria-label="Bot risk level"
                  className="w-full rounded-xl border px-3 py-2 text-xs font-bold outline-none"
                  style={{
                    borderColor: "var(--ti-border-subtle)",
                    backgroundColor: "var(--ti-bg-surface)",
                  }}
                >
                  <option value="low">low</option>
                  <option value="medium">medium</option>
                  <option value="high">high</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[var(--ti-text-secondary)]">
                Tagline
              </label>
              <input
                type="text"
                value={editingBot.tagline}
                onChange={(e) =>
                  setEditingBot((b) => (b ? { ...b, tagline: e.target.value } : null))
                }
                className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={editingBot.is_enabled !== false}
                  onChange={(e) =>
                    setEditingBot((b) =>
                      b ? { ...b, is_enabled: e.target.checked } : null
                    )
                  }
                  className="accent-[#FF5416]"
                />
                <span>Enabled on Trader Dashboard &amp; Bot Store</span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingBot(null)}
                  className="rounded-xl border px-3 py-1.5 text-xs font-bold"
                  style={{ borderColor: "var(--ti-border-subtle)" }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#FF5416] px-4 py-1.5 text-xs font-extrabold text-white"
                >
                  Save Bot Draft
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
                <th className="py-2 pr-3">Order</th>
                <th className="py-2 px-3">Bot</th>
                <th className="py-2 px-3">Category</th>
                <th className="py-2 px-3">Contract</th>
                <th className="py-2 px-3">Badge</th>
                <th className="py-2 px-3">Risk</th>
                <th className="py-2 px-3">Status</th>
                <th className="py-2 pl-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--ti-border-subtle)" }}>
              {filteredTools.map((bot) => {
                const enabled = bot.is_enabled !== false;
                return (
                  <tr key={bot.slug} className="hover:bg-[var(--ti-bg-elevated)]/60">
                    <td className="py-3 pr-3">
                      <div className="inline-flex items-center gap-1">
                        <span className="w-5 font-mono-num font-bold">
                          #{bot.sort_order ?? 0}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleMoveBot(bot.slug, -1)}
                          className="rounded p-1 hover:bg-[var(--ti-bg-elevated)]"
                          aria-label={`Move ${bot.name} up`}
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveBot(bot.slug, 1)}
                          className="rounded p-1 hover:bg-[var(--ti-bg-elevated)]"
                          aria-label={`Move ${bot.name} down`}
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-extrabold">{bot.name}</div>
                      <div className="text-[11px] text-[var(--ti-text-muted)] line-clamp-1">
                        {bot.tagline}
                      </div>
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
                    <td className="py-3 px-3">
                      {bot.badge ? (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[9.5px] font-extrabold ${badgeGradient(
                            bot.badge
                          )}`}
                        >
                          {bot.badge}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="py-3 px-3 capitalize">{bot.risk_level}</td>
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => handleToggleBotEnabled(bot.slug)}
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          enabled
                            ? "bg-[#16A34A]/15 text-[var(--ti-profit)]"
                            : "bg-[#DC2626]/15 text-[var(--ti-danger)]"
                        }`}
                      >
                        {enabled ? "Enabled" : "Disabled"}
                      </button>
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => setEditingBot(bot)}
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
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 2: Curated Store Presets */}
      <section
        className="rounded-2xl border p-5 space-y-4"
        style={{
          backgroundColor: "var(--ti-bg-surface)",
          borderColor: "var(--ti-border-subtle)",
          boxShadow: "var(--ti-shadow-card)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#8B5CF6]" />
              <h2 className="text-sm font-extrabold">
                Curated Store Presets ({presets.length})
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[var(--ti-text-secondary)]">
              One-click strategy templates served via <code>GET /api/v1/store/presets</code>.
            </p>
          </div>

          <button
            type="button"
            onClick={openNewPreset}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#8B5CF6] px-3.5 py-2 text-xs font-extrabold text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Preset</span>
          </button>
        </div>

        {presetFormOpen && (
          <form
            onSubmit={handleSavePreset}
            className="rounded-xl border p-4 space-y-3"
            style={{
              borderColor: "rgba(139, 92, 246, 0.35)",
              backgroundColor: "var(--ti-bg-elevated)",
            }}
          >
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#8B5CF6]">
              {editingPresetSlug ? `Edit Preset · ${editingPresetSlug}` : "New Curated Preset"}
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <input
                type="text"
                required
                disabled={editingPresetSlug !== null}
                value={pSlug}
                onChange={(e) => setPSlug(e.target.value)}
                placeholder="slug (e.g. steady-accu-2)"
                className="rounded-xl border px-3 py-2 font-mono-num text-xs outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              />
              <input
                type="text"
                required
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                placeholder="Preset Title"
                className="rounded-xl border px-3 py-2 text-xs outline-none sm:col-span-2"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              />
              <select
                value={pTier}
                onChange={(e) => setPTier(e.target.value)}
                aria-label="Preset tier"
                className="rounded-xl border px-3 py-2 text-xs font-bold outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              >
                <option value="FREE">FREE</option>
                <option value="PRO">PRO</option>
                <option value="VIP">VIP</option>
              </select>

              <select
                value={pMarket}
                onChange={(e) => setPMarket(e.target.value)}
                aria-label="Preset market"
                className="rounded-xl border px-3 py-2 text-xs font-bold outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              >
                {SUPPORTED_MARKETS.map((m) => (
                  <option key={m.symbol} value={m.symbol}>
                    {m.label}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={pContract}
                onChange={(e) => setPContract(e.target.value.toUpperCase())}
                placeholder="Contract (DIGITDIFF / CALL / ACCU)"
                className="rounded-xl border px-3 py-2 font-mono-num text-xs outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              />

              <select
                value={pStrategy}
                onChange={(e) => setPStrategy(e.target.value)}
                aria-label="Preset recovery strategy"
                className="rounded-xl border px-3 py-2 text-xs font-bold outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              >
                <option value="fixed">fixed</option>
                <option value="martingale">martingale</option>
                <option value="anti_martingale">anti_martingale</option>
              </select>

              <select
                value={pRoute}
                onChange={(e) => setPRoute(e.target.value)}
                aria-label="Target bot route"
                className="rounded-xl border px-3 py-2 font-mono-num text-xs font-bold outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              >
                {tools
                  .filter((t) => t.is_enabled !== false)
                  .map((t) => (
                    <option key={t.slug} value={t.route}>
                      {t.name} ({t.route})
                    </option>
                  ))}
              </select>

              <input
                type="number"
                step="0.01"
                value={pStake}
                onChange={(e) => setPStake(Number(e.target.value) || 0)}
                placeholder="Stake ($)"
                className="rounded-xl border px-3 py-2 font-mono-num text-xs outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              />
              <input
                type="number"
                step="0.5"
                value={pTp}
                onChange={(e) => setPTp(Number(e.target.value) || 0)}
                placeholder="TP ($)"
                className="rounded-xl border px-3 py-2 font-mono-num text-xs outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              />
              <input
                type="number"
                step="0.5"
                value={pSl}
                onChange={(e) => setPSl(Number(e.target.value) || 0)}
                placeholder="SL ($)"
                className="rounded-xl border px-3 py-2 font-mono-num text-xs outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              />
              <input
                type="number"
                step="0.1"
                value={pMult}
                onChange={(e) => setPMult(Number(e.target.value) || 1)}
                placeholder="Multiplier"
                className="rounded-xl border px-3 py-2 font-mono-num text-xs outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="number"
                min={0}
                max={100}
                value={pSteps}
                onChange={(e) => {
                  const parsed = Number(e.target.value);
                  setPSteps(Number.isFinite(parsed) ? Math.max(0, parsed) : 0);
                }}
                placeholder="Max Steps (0-100)"
                className="rounded-xl border px-3 py-2 font-mono-num text-xs outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              />
              <input
                type="text"
                value={pCategory}
                onChange={(e) => setPCategory(e.target.value)}
                placeholder="Category (Digits / Rise/Fall / Accumulator)"
                className="rounded-xl border px-3 py-2 text-xs outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              />
              <input
                type="text"
                value={pBarrier}
                onChange={(e) => setPBarrier(e.target.value)}
                placeholder="Barrier (optional e.g. 4)"
                className="rounded-xl border px-3 py-2 font-mono-num text-xs outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              />
            </div>

            <textarea
              rows={2}
              required
              value={pDesc}
              onChange={(e) => setPDesc(e.target.value)}
              placeholder="Preset description..."
              className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-surface)",
              }}
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPresetFormOpen(false)}
                className="rounded-xl border px-3 py-1.5 text-xs font-bold"
                style={{ borderColor: "var(--ti-border-subtle)" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#8B5CF6] px-4 py-1.5 text-xs font-extrabold text-white"
              >
                Save Preset Draft
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {presets.map((preset) => (
            <div
              key={preset.slug}
              className="flex flex-col justify-between rounded-2xl border p-4 space-y-3"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-elevated)",
              }}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold">{preset.name}</h3>
                    <span className="font-mono-num text-[10px] text-[var(--ti-text-muted)]">
                      {preset.slug}
                    </span>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[9.5px] font-extrabold text-white ${
                      preset.tier === "PRO" ? "bg-[#D97706]" : "bg-[#16A34A]"
                    }`}
                  >
                    {preset.tier}
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-[var(--ti-text-secondary)]">
                  {preset.description}
                </p>

                <div className="flex flex-wrap gap-1.5 font-mono-num text-[10px]">
                  <span className="rounded bg-[#FF5416]/12 px-2 py-0.5 font-bold text-[#FF5416]">
                    {preset.market} &bull; {preset.contract_type}
                    {preset.barrier ? ` (${preset.barrier})` : ""}
                  </span>
                  <span className="rounded bg-[var(--ti-bg-surface)] px-2 py-0.5 font-bold">
                    Stake ${preset.stake}
                  </span>
                  <span className="rounded bg-[var(--ti-bg-surface)] px-2 py-0.5 font-bold">
                    TP ${preset.take_profit} / SL ${preset.stop_loss}
                  </span>
                  <span className="rounded bg-[var(--ti-bg-surface)] px-2 py-0.5 font-bold">
                    {preset.strategy} {preset.multiplier}x ({preset.max_steps}s)
                  </span>
                </div>
              </div>

              <div
                className="flex items-center justify-between border-t pt-2.5 text-[11px]"
                style={{ borderColor: "var(--ti-border-subtle)" }}
              >
                <span className="font-mono-num text-[var(--ti-text-muted)]">
                  {preset.bot_route}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditPreset(preset)}
                    className="rounded-lg border p-1.5 hover:border-[#FF5416]"
                    style={{
                      borderColor: "var(--ti-border-subtle)",
                      backgroundColor: "var(--ti-bg-surface)",
                    }}
                    aria-label={`Edit ${preset.name}`}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeletePreset(preset.slug)}
                    className="rounded-lg border p-1.5 text-[var(--ti-danger)] hover:bg-[var(--ti-danger-soft)]"
                    style={{
                      borderColor: "rgba(220, 38, 38, 0.25)",
                      backgroundColor: "var(--ti-bg-surface)",
                    }}
                    aria-label={`Delete ${preset.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
