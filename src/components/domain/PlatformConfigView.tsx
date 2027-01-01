"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Download,
  Edit3,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { ConfirmDangerModal } from "@/components/ui/ConfirmDangerModal";
import {
  clearAdminConfigDraft,
  createAdminAnnouncement,
  createAdminDerivApp,
  deleteAdminAnnouncement,
  deleteAdminDerivApp,
  fetchPlatformConfigBundle,
  readAdminConfigDraft,
  saveAdminGuardrails,
  toggleAdminMaintenance,
  updateAdminAnnouncement,
  updateAdminDerivApp,
  writeAdminConfigDraft,
  type PlatformConfigBundle,
  type PlatformGuardrailsDto,
} from "@/services/adminApi";
import { useAdminAuthStore } from "@/stores/adminAuthStore";
import type { DerivAppDto, PlatformAnnouncementDto } from "@/types/admin";

const DEFAULT_GUARDRAILS: PlatformGuardrailsDto = {
  platform_name: "Trade Insight",
  maintenance_mode: false,
  default_stake: 1.0,
  max_stake: 5000.0,
  default_take_profit: 10.0,
  default_stop_loss: 10.0,
  deriv_public_ws_url: "wss://ws.derivws.com/websockets/v3?app_id=1089",
};

const ANNOUNCEMENT_TAGS = ["NEW", "LIVE", "UPDATE", "SECURITY", "MAINTENANCE"];

export function PlatformConfigView() {
  const { accessToken, rbacVerified, isPreviewMode } = useAdminAuthStore();
  const isLiveAdmin = Boolean(accessToken && rbacVerified && !isPreviewMode);

  const [bundle, setBundle] = useState<PlatformConfigBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [guardrails, setGuardrails] = useState<PlatformGuardrailsDto>(DEFAULT_GUARDRAILS);
  const [derivApps, setDerivApps] = useState<DerivAppDto[]>([]);
  const [announcements, setAnnouncements] = useState<PlatformAnnouncementDto[]>([]);
  const [hasDraft, setHasDraft] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const [maintenanceModalOpen, setMaintenanceModalOpen] = useState(false);

  // Announcement editor state
  const [annFormOpen, setAnnFormOpen] = useState(false);
  const [editingAnnId, setEditingAnnId] = useState<number | null>(null);
  const [annTitle, setAnnTitle] = useState("");
  const [annSummary, setAnnSummary] = useState("");
  const [annTag, setAnnTag] = useState("NEW");
  const [annRoute, setAnnRoute] = useState("/");
  const [annActive, setAnnActive] = useState(true);

  // DerivApp editor state (client_secret stays strictly write-only in ephemeral component state)
  const [appFormOpen, setAppFormOpen] = useState(false);
  const [editingAppKey, setEditingAppKey] = useState<string | null>(null);
  const [appKey, setAppKey] = useState("");
  const [appName, setAppName] = useState("");
  const [appId, setAppId] = useState("");
  const [clientId, setClientId] = useState("");
  const [clientSecretWriteOnly, setClientSecretWriteOnly] = useState("");
  const [redirectUri, setRedirectUri] = useState("http://localhost:3000/deriv/callback");
  const [scopes, setScopes] = useState("trade account_manage");
  const [isDefaultApp, setIsDefaultApp] = useState(false);

  const syncFromBackend = useCallback(async () => {
    setLoading(true);
    try {
      const nextBundle = await fetchPlatformConfigBundle();
      setBundle(nextBundle);
      const draft = isLiveAdmin ? {} : readAdminConfigDraft();
      const draftExists = Boolean(
        draft.guardrails || draft.derivApps || draft.announcements
      );
      setHasDraft(draftExists);

      const liveBoot = nextBundle.bootstrap;
      const baseGuardrails: PlatformGuardrailsDto = liveBoot
        ? {
            platform_name: liveBoot.platform_name,
            maintenance_mode: liveBoot.maintenance_mode,
            default_stake: liveBoot.default_stake,
            max_stake: liveBoot.max_stake,
            default_take_profit: liveBoot.default_take_profit,
            default_stop_loss: liveBoot.default_stop_loss,
            deriv_public_ws_url: liveBoot.deriv_public_ws_url,
          }
        : DEFAULT_GUARDRAILS;

      setGuardrails({
        ...baseGuardrails,
        ...(draft.guardrails ?? {}),
      });
      setDerivApps(draft.derivApps ?? nextBundle.derivApps);
      setAnnouncements(
        draft.announcements ?? nextBundle.announcements ?? liveBoot?.announcements ?? []
      );
    } finally {
      setLoading(false);
    }
  }, [isLiveAdmin]);

  useEffect(() => {
    void syncFromBackend();
  }, [syncFromBackend]);

  async function handleSaveGuardrails(e: React.FormEvent) {
    e.preventDefault();
    setValidationError(null);
    setStatusNote(null);

    if (!guardrails.platform_name.trim()) {
      setValidationError("Platform name cannot be empty.");
      return;
    }
    if (guardrails.max_stake < 0.35 || guardrails.max_stake > 5000) {
      setValidationError("Global max_stake must stay between $0.35 and Deriv ceiling $5,000.00.");
      return;
    }
    if (guardrails.default_stake < 0.35 || guardrails.default_stake > guardrails.max_stake) {
      setValidationError("default_stake must be between $0.35 and max_stake.");
      return;
    }
    if (guardrails.default_take_profit <= 0 || guardrails.default_stop_loss <= 0) {
      setValidationError("Take Profit and Stop Loss defaults must be greater than zero.");
      return;
    }

    if (isLiveAdmin) {
      try {
        const updated = await saveAdminGuardrails({
          platform_name: guardrails.platform_name.trim(),
          default_stake: guardrails.default_stake,
          max_stake: guardrails.max_stake,
          default_take_profit: guardrails.default_take_profit,
          default_stop_loss: guardrails.default_stop_loss,
        });
        setGuardrails(updated);
        setStatusNote("Guardrails persisted to FastAPI SiteSetting & AuditLog.");
        return;
      } catch (err) {
        setValidationError(err instanceof Error ? err.message : "Failed to save guardrails.");
        return;
      }
    }

    writeAdminConfigDraft({ guardrails });
    setHasDraft(true);
    setStatusNote("Guardrails staged in Adapter Preview.");
  }

  async function handleConfirmMaintenance(reason: string) {
    const nextMode = !guardrails.maintenance_mode;
    setValidationError(null);
    setMaintenanceModalOpen(false);

    if (isLiveAdmin) {
      try {
        await toggleAdminMaintenance(nextMode, reason);
        await syncFromBackend();
        setStatusNote(
          `Maintenance mode ${nextMode ? "ENABLED" : "DISABLED"} in backend (AuditLog recorded).`
        );
        return;
      } catch (err) {
        setValidationError(err instanceof Error ? err.message : "Failed to toggle maintenance.");
        return;
      }
    }

    const updated = { ...guardrails, maintenance_mode: nextMode };
    setGuardrails(updated);
    writeAdminConfigDraft({ guardrails: updated });
    setHasDraft(true);
    setStatusNote(
      `Maintenance mode ${nextMode ? "ENABLED" : "DISABLED"} in Adapter Preview (Reason: "${reason}").`
    );
  }

  function handleDiscardDrafts() {
    clearAdminConfigDraft();
    setHasDraft(false);
    setStatusNote("Local staged drafts cleared; restored live FastAPI values.");
    void syncFromBackend();
  }

  function handleExportConfigSnapshot() {
    const payload = {
      exported_at: new Date().toISOString(),
      adapter_preview_staged: hasDraft,
      guardrails,
      deriv_apps: derivApps,
      announcements,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `trade-insight-platform-config-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function openNewAnnouncement() {
    setValidationError(null);
    setStatusNote(null);
    setEditingAnnId(null);
    setAnnTitle("");
    setAnnSummary("");
    setAnnTag("NEW");
    setAnnRoute("/");
    setAnnActive(true);
    setAnnFormOpen(true);
  }

  function openEditAnnouncement(item: PlatformAnnouncementDto) {
    setValidationError(null);
    setStatusNote(null);
    setEditingAnnId(item.id);
    setAnnTitle(item.title);
    setAnnSummary(item.summary);
    setAnnTag(item.tag);
    setAnnRoute(item.target_route);
    setAnnActive(item.is_active !== false);
    setAnnFormOpen(true);
  }

  async function handleSaveAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    if (!annTitle.trim() || !annSummary.trim()) return;
    setValidationError(null);

    if (isLiveAdmin) {
      try {
        if (editingAnnId !== null) {
          await updateAdminAnnouncement(editingAnnId, {
            title: annTitle.trim(),
            summary: annSummary.trim(),
            tag: annTag,
            target_route: annRoute.trim() || "/",
            is_active: annActive,
          });
        } else {
          await createAdminAnnouncement({
            title: annTitle.trim(),
            summary: annSummary.trim(),
            tag: annTag,
            target_route: annRoute.trim() || "/",
            is_active: annActive,
          });
        }
        setAnnFormOpen(false);
        await syncFromBackend();
        setStatusNote("Announcement saved to PostgreSQL/SQLite & AuditLog.");
        return;
      } catch (err) {
        setValidationError(err instanceof Error ? err.message : "Failed to save announcement.");
        return;
      }
    }

    const nextList =
      editingAnnId !== null
        ? announcements.map((a) =>
            a.id === editingAnnId
              ? {
                  ...a,
                  title: annTitle.trim(),
                  summary: annSummary.trim(),
                  tag: annTag,
                  target_route: annRoute.trim() || "/",
                  is_active: annActive,
                }
              : a
          )
        : [
            {
              id: Date.now(),
              title: annTitle.trim(),
              summary: annSummary.trim(),
              tag: annTag,
              target_route: annRoute.trim() || "/",
              is_active: annActive,
              created_at: new Date().toISOString(),
            },
            ...announcements,
          ];

    setAnnouncements(nextList);
    writeAdminConfigDraft({ announcements: nextList });
    setHasDraft(true);
    setAnnFormOpen(false);
    setStatusNote("Announcement list staged in Adapter Preview.");
  }

  async function handleToggleAnnouncement(id: number) {
    const target = announcements.find((a) => a.id === id);
    if (!target) return;
    if (isLiveAdmin) {
      try {
        await updateAdminAnnouncement(id, { is_active: target.is_active === false });
        await syncFromBackend();
        setStatusNote(`Announcement #${id} visibility updated in backend.`);
        return;
      } catch (err) {
        setValidationError(err instanceof Error ? err.message : "Failed to toggle announcement.");
        return;
      }
    }
    const nextList = announcements.map((a) =>
      a.id === id ? { ...a, is_active: a.is_active === false } : a
    );
    setAnnouncements(nextList);
    writeAdminConfigDraft({ announcements: nextList });
    setHasDraft(true);
  }

  async function handleDeleteAnnouncement(id: number) {
    if (isLiveAdmin) {
      try {
        await deleteAdminAnnouncement(id);
        await syncFromBackend();
        setStatusNote(`Announcement #${id} deleted from backend.`);
        return;
      } catch (err) {
        setValidationError(err instanceof Error ? err.message : "Failed to delete announcement.");
        return;
      }
    }
    const nextList = announcements.filter((a) => a.id !== id);
    setAnnouncements(nextList);
    writeAdminConfigDraft({ announcements: nextList });
    setHasDraft(true);
  }

  async function handleToggleDerivAppActive(app: DerivAppDto) {
    setValidationError(null);
    if (!isLiveAdmin) {
      const nextApps = derivApps.map((d) =>
        d.app_key === app.app_key ? { ...d, is_active: d.is_active === false } : d
      );
      setDerivApps(nextApps);
      writeAdminConfigDraft({ derivApps: nextApps });
      setHasDraft(true);
      return;
    }
    try {
      await updateAdminDerivApp(app.app_key, { is_active: app.is_active === false });
      await syncFromBackend();
      setStatusNote(`Updated active status for Deriv App '${app.app_key}'.`);
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : "Failed to update Deriv App.");
    }
  }

  async function handleDeleteDerivApp(appKeyToDelete: string) {
    setValidationError(null);
    if (!isLiveAdmin) {
      const nextApps = derivApps.filter((d) => d.app_key !== appKeyToDelete);
      setDerivApps(nextApps);
      writeAdminConfigDraft({ derivApps: nextApps });
      setHasDraft(true);
      return;
    }
    try {
      await deleteAdminDerivApp(appKeyToDelete);
      await syncFromBackend();
      setStatusNote(`Deleted Deriv App '${appKeyToDelete}'.`);
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : "Failed to delete Deriv App.");
    }
  }

  function openNewDerivApp() {
    setValidationError(null);
    setStatusNote(null);
    setEditingAppKey(null);
    setAppKey("");
    setAppName("");
    setAppId("1089");
    setClientId("");
    setClientSecretWriteOnly("");
    setRedirectUri("http://localhost:3000/deriv/callback");
    setScopes("trade account_manage");
    setIsDefaultApp(false);
    setAppFormOpen(true);
  }

  function openEditDerivApp(app: DerivAppDto) {
    setEditingAppKey(app.app_key);
    setAppKey(app.app_key);
    setAppName(app.name);
    setAppId(app.app_id);
    setClientId(app.client_id);
    setClientSecretWriteOnly("");
    setRedirectUri(app.redirect_uri);
    setScopes(app.scopes);
    setIsDefaultApp(app.is_default);
    setAppFormOpen(true);
  }

  async function handleSaveDerivApp(e: React.FormEvent) {
    e.preventDefault();
    if (!appKey.trim() || !appName.trim() || !appId.trim()) return;
    setValidationError(null);

    const normalizedKey = appKey.trim().toLowerCase().replace(/[^a-z0-9-_]/g, "-");
    if (isLiveAdmin) {
      const secretPayload = clientSecretWriteOnly.trim();
      try {
        if (editingAppKey !== null) {
          await updateAdminDerivApp(editingAppKey, {
            name: appName.trim(),
            app_id: appId.trim(),
            client_id: clientId.trim(),
            ...(secretPayload ? { client_secret: secretPayload } : {}),
            redirect_uri: redirectUri.trim(),
            scopes: scopes.trim() || "trade account_manage",
            is_default: isDefaultApp,
            is_active: true,
          });
        } else {
          await createAdminDerivApp({
            app_key: normalizedKey,
            name: appName.trim(),
            app_id: appId.trim(),
            client_id: clientId.trim(),
            ...(secretPayload ? { client_secret: secretPayload } : {}),
            redirect_uri: redirectUri.trim(),
            scopes: scopes.trim() || "trade account_manage",
            is_default: isDefaultApp,
            is_active: true,
          });
        }
        setClientSecretWriteOnly("");
        setAppFormOpen(false);
        await syncFromBackend();
        setStatusNote(
          "Deriv OAuth App saved server-side (client_secret encrypted via AES-256-GCM & cleared from browser)."
        );
        return;
      } catch (err) {
        setValidationError(err instanceof Error ? err.message : "Failed to save Deriv App.");
        return;
      }
    }

    const cleanRecord: DerivAppDto = {
      app_key: normalizedKey,
      name: appName.trim(),
      app_id: appId.trim(),
      client_id: clientId.trim(),
      redirect_uri: redirectUri.trim(),
      scopes: scopes.trim() || "trade account_manage",
      is_default: isDefaultApp,
      is_active: true,
    };

    const baseList = isDefaultApp
      ? derivApps.map((d) => ({ ...d, is_default: false }))
      : derivApps;

    const exists = editingAppKey !== null && baseList.some((d) => d.app_key === editingAppKey);
    const nextApps = exists
      ? baseList.map((d) => (d.app_key === editingAppKey ? cleanRecord : d))
      : [...baseList, cleanRecord];

    // Never persist write-only client_secret into localStorage
    setClientSecretWriteOnly("");
    setDerivApps(nextApps);
    writeAdminConfigDraft({ derivApps: nextApps });
    setHasDraft(true);
    setAppFormOpen(false);
    setStatusNote(
      "Deriv OAuth App entry staged in Adapter Preview (write-only secret discarded cleanly from browser state)."
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <section
        className="rounded-2xl border p-5 sm:p-6"
        style={{
          backgroundColor: "var(--ti-bg-surface)",
          borderColor: "var(--ti-border-subtle)",
          boxShadow: "var(--ti-shadow-card)",
        }}
      >
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#EC4899]/15 px-2.5 py-0.5 font-mono-num text-[10px] font-bold uppercase text-[#EC4899]">
                Phase A3 · Governance
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  bundle?.backendOnline
                    ? "bg-[#16A34A]/15 text-[var(--ti-profit)]"
                    : "bg-[#DC2626]/15 text-[var(--ti-danger)]"
                }`}
              >
                {bundle?.backendOnline ? "Live Read Synced" : "Backend Offline"}
              </span>
              {!isLiveAdmin && hasDraft && (
                <span className="rounded-full bg-[#F59E0B]/15 px-2.5 py-0.5 text-[10px] font-bold text-[var(--ti-warning)]">
                  Adapter Preview Draft Active
                </span>
              )}
              {isLiveAdmin && (
                <span className="rounded-full bg-[#16A34A]/15 px-2.5 py-0.5 text-[10px] font-bold text-[var(--ti-profit)]">
                  Live RBAC Mutation Connected
                </span>
              )}
            </div>
            <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              Platform Guardrails, Deriv OAuth &amp; Announcements
            </h1>
            <p className="max-w-3xl text-xs text-[var(--ti-text-secondary)]">
              {isLiveAdmin
                ? "Reads and persists platform guardrails, maintenance mode, Deriv OAuth apps, and announcements directly via live RBAC-protected backend endpoints."
                : "Reads public bootstrap & Deriv OAuth endpoints while staging changes locally in the Frontend Adapter Preview when running without a live Admin session."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void syncFromBackend()}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition hover:border-[var(--ti-border-strong)]"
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
                onClick={handleDiscardDrafts}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/12 px-3 py-2 text-xs font-bold text-[var(--ti-warning)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Drafts</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportConfigSnapshot}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF5416] to-[#E11D48] px-3.5 py-2 text-xs font-extrabold text-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Config JSON</span>
            </button>
          </div>
        </div>

        {statusNote && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#16A34A]/35 bg-[#16A34A]/12 px-3.5 py-2 text-xs text-[var(--ti-profit)]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusNote}</span>
          </div>
        )}
        {validationError && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#DC2626]/35 bg-[#DC2626]/12 px-3.5 py-2 text-xs text-[var(--ti-danger)]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{validationError}</span>
          </div>
        )}
      </section>

      {/* Row 1: Global Risk Guardrails + Maintenance Control */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <form
          onSubmit={handleSaveGuardrails}
          className="rounded-2xl border p-5 lg:col-span-8 space-y-4"
          style={{
            backgroundColor: "var(--ti-bg-surface)",
            borderColor: "var(--ti-border-subtle)",
            boxShadow: "var(--ti-shadow-card)",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-[#FF5416]" />
              <h2 className="text-sm font-extrabold">Global SiteSettings &amp; Risk Ceiling</h2>
            </div>
            <span
              className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                isLiveAdmin
                  ? "bg-[#16A34A]/15 text-[var(--ti-profit)]"
                  : "bg-[var(--ti-bg-elevated)] text-[var(--ti-text-muted)]"
              }`}
            >
              {isLiveAdmin ? "Live Backend Sync" : "Endpoint Pending · Adapter Preview"}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-bold text-[var(--ti-text-secondary)]">
                Platform Display Name
              </label>
              <input
                type="text"
                value={guardrails.platform_name}
                onChange={(e) =>
                  setGuardrails((g) => ({ ...g, platform_name: e.target.value }))
                }
                className="w-full rounded-xl border px-3 py-2 text-xs outline-none focus:border-[#FF5416]"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-elevated)",
                }}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-[var(--ti-text-secondary)]">
                Deriv Public WS URL (Read-Only Backend Env)
              </label>
              <input
                type="text"
                readOnly
                value={guardrails.deriv_public_ws_url}
                className="w-full rounded-xl border px-3 py-2 font-mono-num text-[11px] text-[var(--ti-text-muted)]"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-elevated)",
                }}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-[var(--ti-text-secondary)]">
                Default Stake (USD)
              </label>
              <input
                type="number"
                step="0.01"
                min={0.35}
                max={5000}
                value={guardrails.default_stake}
                onChange={(e) =>
                  setGuardrails((g) => ({
                    ...g,
                    default_stake: Number(e.target.value) || 0,
                  }))
                }
                className="w-full rounded-xl border px-3 py-2 font-mono-num text-xs outline-none focus:border-[#FF5416]"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-elevated)",
                }}
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-[var(--ti-text-secondary)]">
                  Global Max Stake (Deriv Cap: $5,000)
                </label>
                <div className="flex items-center gap-1">
                  {[500, 1000, 5000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setGuardrails((g) => ({ ...g, max_stake: preset }))}
                      className="rounded border px-1.5 py-0.5 font-mono-num text-[10px] font-bold hover:border-[#FF5416]"
                      style={{
                        borderColor: "var(--ti-border-subtle)",
                        backgroundColor: "var(--ti-bg-elevated)",
                      }}
                    >
                      ${preset}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="number"
                step="1"
                min={0.35}
                max={5000}
                value={guardrails.max_stake}
                onChange={(e) =>
                  setGuardrails((g) => ({
                    ...g,
                    max_stake: Number(e.target.value) || 0,
                  }))
                }
                className="w-full rounded-xl border px-3 py-2 font-mono-num text-xs outline-none focus:border-[#FF5416]"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-elevated)",
                }}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-[var(--ti-text-secondary)]">
                Default Take Profit (USD)
              </label>
              <input
                type="number"
                step="0.5"
                min={1}
                value={guardrails.default_take_profit}
                onChange={(e) =>
                  setGuardrails((g) => ({
                    ...g,
                    default_take_profit: Number(e.target.value) || 0,
                  }))
                }
                className="w-full rounded-xl border px-3 py-2 font-mono-num text-xs outline-none focus:border-[#FF5416]"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-elevated)",
                }}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-[var(--ti-text-secondary)]">
                Default Stop Loss (USD)
              </label>
              <input
                type="number"
                step="0.5"
                min={1}
                value={guardrails.default_stop_loss}
                onChange={(e) =>
                  setGuardrails((g) => ({
                    ...g,
                    default_stop_loss: Number(e.target.value) || 0,
                  }))
                }
                className="w-full rounded-xl border px-3 py-2 font-mono-num text-xs outline-none focus:border-[#FF5416]"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-elevated)",
                }}
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF5416] px-4 py-2 text-xs font-extrabold text-white transition hover:brightness-110"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{isLiveAdmin ? "Save Guardrails" : "Stage Guardrails"}</span>
            </button>
          </div>
        </form>

        {/* Maintenance Mode Two-Step Gate */}
        <div
          className="flex flex-col justify-between rounded-2xl border p-5 lg:col-span-4 space-y-4"
          style={{
            backgroundColor: "var(--ti-bg-surface)",
            borderColor: guardrails.maintenance_mode
              ? "rgba(220, 38, 38, 0.45)"
              : "var(--ti-border-subtle)",
            boxShadow: "var(--ti-shadow-card)",
          }}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-extrabold">
                <ShieldCheck className="h-4 w-4 text-[#DC2626]" />
                Maintenance Mode
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white ${
                  guardrails.maintenance_mode ? "bg-[#DC2626]" : "bg-[#16A34A]"
                }`}
              >
                {guardrails.maintenance_mode ? "MAINTENANCE ON" : "OPERATIONAL"}
              </span>
            </div>

            <p className="text-xs leading-relaxed text-[var(--ti-text-secondary)]">
              Enabling <code>maintenance_mode</code> signals all Trader terminals via{" "}
              <code>/api/v1/platform/bootstrap</code> to display the operational banner and pause
              new launches. Protected by a two-step typed confirmation modal.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setMaintenanceModalOpen(true)}
            className={`w-full rounded-xl px-4 py-2.5 text-xs font-extrabold text-white transition ${
              guardrails.maintenance_mode
                ? "bg-[#16A34A] hover:bg-[#15803D]"
                : "bg-[#DC2626] hover:bg-[#B91C1C]"
            }`}
          >
            {guardrails.maintenance_mode
              ? "Disable Maintenance Mode"
              : "Enable Maintenance Mode"}
          </button>
        </div>
      </section>

      {/* Row 2: Deriv OAuth Client Diagnostic & Apps Registry */}
      <section
        className="rounded-2xl border p-5 space-y-4"
        style={{
          backgroundColor: "var(--ti-bg-surface)",
          borderColor: "var(--ti-border-subtle)",
          boxShadow: "var(--ti-shadow-card)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#8B5CF6]" />
              <h2 className="text-sm font-extrabold">
                Deriv OAuth App Registry (<code>DerivApp</code>)
              </h2>
              {bundle?.oauthClient && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    bundle.oauthClient.configured
                      ? "bg-[#16A34A]/15 text-[var(--ti-profit)]"
                      : "bg-[#F59E0B]/15 text-[var(--ti-warning)]"
                  }`}
                >
                  {bundle.oauthClient.configured ? "OAuth Client Configured" : "Client ID Pending"}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-[var(--ti-text-secondary)]">
              Secrets are strictly write-only; <code>encrypted_client_secret</code> is never
              returned by FastAPI or persisted in browser storage.
            </p>
          </div>

          <button
            type="button"
            onClick={openNewDerivApp}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#8B5CF6] px-3.5 py-2 text-xs font-extrabold text-white hover:brightness-110"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Register Deriv App</span>
          </button>
        </div>

        {bundle?.oauthClient && (
          <div
            className="grid grid-cols-1 gap-3 rounded-xl border p-3 text-xs sm:grid-cols-4"
            style={{
              borderColor: "var(--ti-border-subtle)",
              backgroundColor: "var(--ti-bg-elevated)",
            }}
          >
            <div>
              <span className="block text-[10px] font-bold uppercase text-[var(--ti-text-muted)]">
                Active App ID
              </span>
              <span className="font-mono-num font-bold">{bundle.oauthClient.app_id}</span>
            </div>
            <div>
              <span className="block text-[10px] font-bold uppercase text-[var(--ti-text-muted)]">
                Environment
              </span>
              <span className="font-mono-num font-bold">{bundle.oauthClient.environment}</span>
            </div>
            <div>
              <span className="block text-[10px] font-bold uppercase text-[var(--ti-text-muted)]">
                Scopes
              </span>
              <span className="font-mono-num font-semibold">{bundle.oauthClient.scopes}</span>
            </div>
            <div className="min-w-0">
              <span className="block text-[10px] font-bold uppercase text-[var(--ti-text-muted)]">
                Redirect URI
              </span>
              <span className="block truncate font-mono-num font-semibold">
                {bundle.oauthClient.redirect_uri}
              </span>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead>
              <tr
                className="border-b text-[10.5px] font-bold uppercase tracking-wider text-[var(--ti-text-muted)]"
                style={{ borderColor: "var(--ti-border-subtle)" }}
              >
                <th className="py-2 pr-3">App Key</th>
                <th className="py-2 px-3">Name</th>
                <th className="py-2 px-3">App ID</th>
                <th className="py-2 px-3">Client ID</th>
                <th className="py-2 px-3">Redirect URI</th>
                <th className="py-2 px-3">Secret</th>
                <th className="py-2 pl-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--ti-border-subtle)" }}>
              {derivApps.map((app) => (
                <tr key={app.app_key}>
                  <td className="py-2.5 pr-3 font-mono-num font-bold">{app.app_key}</td>
                  <td className="py-2.5 px-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold">{app.name}</span>
                      {app.is_default && (
                        <span className="rounded-full bg-[#16A34A]/15 px-2 py-0.5 text-[9.5px] font-bold text-[var(--ti-profit)]">
                          Default
                        </span>
                      )}
                      {app.is_active === false && (
                        <span className="rounded-full bg-[#DC2626]/15 px-2 py-0.5 text-[9.5px] font-bold text-[var(--ti-danger)]">
                          Disabled
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 font-mono-num">{app.app_id}</td>
                  <td className="py-2.5 px-3 font-mono-num text-[var(--ti-text-secondary)]">
                    {app.client_id || "—"}
                  </td>
                  <td className="py-2.5 px-3 font-mono-num text-[11px] text-[var(--ti-text-secondary)]">
                    {app.redirect_uri}
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="inline-flex items-center gap-1 font-mono-num text-[10.5px] text-[var(--ti-text-muted)]">
                      <Lock className="h-3 w-3" />
                      {app.has_client_secret === false ? "Not Set" : "••••••••"}
                    </span>
                  </td>
                  <td className="py-2.5 pl-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleToggleDerivAppActive(app)}
                        disabled={app.is_default && app.is_active !== false}
                        className="rounded-lg border px-2 py-1 text-[10.5px] font-bold disabled:opacity-40"
                        style={{
                          borderColor: "var(--ti-border-subtle)",
                          backgroundColor: "var(--ti-bg-elevated)",
                        }}
                      >
                        {app.is_active === false ? "Enable" : "Disable"}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditDerivApp(app)}
                        className="rounded-lg border px-2 py-1 text-[10.5px] font-bold hover:border-[#FF5416]"
                        style={{
                          borderColor: "var(--ti-border-subtle)",
                          backgroundColor: "var(--ti-bg-elevated)",
                        }}
                      >
                        Edit
                      </button>
                      {!app.is_default && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteDerivApp(app.app_key)}
                          aria-label={`Delete Deriv app ${app.app_key}`}
                          className="rounded-lg border p-1 text-[var(--ti-danger)] hover:bg-[#DC2626]/15"
                          style={{ borderColor: "rgba(220,38,38,0.25)" }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {derivApps.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-xs text-[var(--ti-text-muted)]">
                    No DerivApp rows loaded. Start backend or add an entry via Register Deriv App.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {appFormOpen && (
          <form
            onSubmit={handleSaveDerivApp}
            className="rounded-xl border p-4 space-y-3"
            style={{
              borderColor: "rgba(139, 92, 246, 0.35)",
              backgroundColor: "var(--ti-bg-elevated)",
            }}
          >
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#8B5CF6]">
              {editingAppKey ? `Edit Deriv App (${editingAppKey})` : "Register New Deriv App"}
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                required
                disabled={editingAppKey !== null}
                value={appKey}
                onChange={(e) => setAppKey(e.target.value)}
                placeholder="app_key (e.g. trade-insight-main)"
                className="rounded-xl border px-3 py-2 font-mono-num text-xs outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              />
              <input
                type="text"
                required
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                placeholder="Display Name"
                className="rounded-xl border px-3 py-2 text-xs outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              />
              <input
                type="text"
                required
                value={appId}
                onChange={(e) => setAppId(e.target.value)}
                placeholder="Deriv App ID (e.g. 1089)"
                className="rounded-xl border px-3 py-2 font-mono-num text-xs outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              />
              <input
                type="text"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                placeholder="OAuth Client ID"
                className="rounded-xl border px-3 py-2 font-mono-num text-xs outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              />
              <input
                type="password"
                value={clientSecretWriteOnly}
                onChange={(e) => setClientSecretWriteOnly(e.target.value)}
                placeholder="Write-only Client Secret (never displayed)"
                className="rounded-xl border px-3 py-2 font-mono-num text-xs outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              />
              <input
                type="text"
                value={redirectUri}
                onChange={(e) => setRedirectUri(e.target.value)}
                placeholder="Redirect URI"
                className="rounded-xl border px-3 py-2 font-mono-num text-xs outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <input
                  type="text"
                  value={scopes}
                  onChange={(e) => setScopes(e.target.value)}
                  placeholder="Scopes"
                  className="rounded-xl border px-3 py-1.5 font-mono-num text-xs outline-none"
                  style={{
                    borderColor: "var(--ti-border-subtle)",
                    backgroundColor: "var(--ti-bg-surface)",
                  }}
                />
                <label className="inline-flex items-center gap-2 text-xs font-bold">
                  <input
                    type="checkbox"
                    checked={isDefaultApp}
                    onChange={(e) => setIsDefaultApp(e.target.checked)}
                    className="accent-[#FF5416]"
                  />
                  <span>Set as Default App</span>
                </label>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAppFormOpen(false)}
                  className="rounded-xl border px-3 py-1.5 text-xs font-bold"
                  style={{ borderColor: "var(--ti-border-subtle)" }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#8B5CF6] px-4 py-1.5 text-xs font-extrabold text-white"
                >
                  {isLiveAdmin ? "Save App" : "Stage App"}
                </button>
              </div>
            </div>
          </form>
        )}
      </section>

      {/* Row 3: Announcements CMS */}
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
              <Bell className="h-4 w-4 text-[#FF5416]" />
              <h2 className="text-sm font-extrabold">
                Topbar Announcements CMS ({announcements.length})
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[var(--ti-text-secondary)]">
              Announcements displayed inside the User Terminal Topbar bell dropdown.
            </p>
          </div>

          <button
            type="button"
            onClick={openNewAnnouncement}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF5416] px-3.5 py-2 text-xs font-extrabold text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Announcement</span>
          </button>
        </div>

        {annFormOpen && (
          <form
            onSubmit={handleSaveAnnouncement}
            className="rounded-xl border p-4 space-y-3"
            style={{
              borderColor: "rgba(255, 84, 22, 0.35)",
              backgroundColor: "var(--ti-bg-elevated)",
            }}
          >
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#FF5416]">
              {editingAnnId !== null ? "Edit Announcement" : "Create Announcement"}
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="Announcement title"
                className="rounded-xl border px-3 py-2 text-xs outline-none sm:col-span-1"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              />
              <select
                value={annTag}
                onChange={(e) => setAnnTag(e.target.value)}
                aria-label="Announcement tag"
                className="rounded-xl border px-3 py-2 text-xs font-bold outline-none"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-surface)",
                }}
              >
                {ANNOUNCEMENT_TAGS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={annRoute}
                onChange={(e) => setAnnRoute(e.target.value)}
                placeholder="Target route (e.g. /bots/matrix-grid)"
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
              value={annSummary}
              onChange={(e) => setAnnSummary(e.target.value)}
              placeholder="Concise message summary for users..."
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
                  checked={annActive}
                  onChange={(e) => setAnnActive(e.target.checked)}
                  className="accent-[#FF5416]"
                />
                <span>Active in User Topbar</span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAnnFormOpen(false)}
                  className="rounded-xl border px-3 py-1.5 text-xs font-bold"
                  style={{ borderColor: "var(--ti-border-subtle)" }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#FF5416] px-4 py-1.5 text-xs font-extrabold text-white"
                >
                  {isLiveAdmin ? "Save Announcement" : "Stage Announcement"}
                </button>
              </div>
            </div>
          </form>
        )}

        <div className="space-y-2.5">
          {announcements.map((ann) => {
            const active = ann.is_active !== false;
            return (
              <div
                key={ann.id}
                className="flex flex-col justify-between gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-elevated)",
                }}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold">{ann.title}</span>
                    <span className="rounded bg-[#FF5416]/15 px-1.5 py-0.5 text-[9.5px] font-bold text-[#FF5416]">
                      {ann.tag}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[9.5px] font-bold ${
                        active
                          ? "bg-[#16A34A]/15 text-[var(--ti-profit)]"
                          : "bg-slate-500/15 text-[var(--ti-text-muted)]"
                      }`}
                    >
                      {active ? "Active" : "Hidden"}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--ti-text-secondary)]">{ann.summary}</p>
                  <span className="inline-block font-mono-num text-[10px] text-[var(--ti-text-muted)]">
                    Route: {ann.target_route}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleAnnouncement(ann.id)}
                    className="rounded-lg border px-2.5 py-1 text-[11px] font-bold"
                    style={{
                      borderColor: "var(--ti-border-subtle)",
                      backgroundColor: "var(--ti-bg-surface)",
                    }}
                  >
                    {active ? "Disable" : "Enable"}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditAnnouncement(ann)}
                    className="rounded-lg border p-1.5 hover:border-[#FF5416]"
                    style={{
                      borderColor: "var(--ti-border-subtle)",
                      backgroundColor: "var(--ti-bg-surface)",
                    }}
                    aria-label="Edit announcement"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteAnnouncement(ann.id)}
                    className="rounded-lg border p-1.5 text-[var(--ti-danger)] hover:bg-[var(--ti-danger-soft)]"
                    style={{
                      borderColor: "rgba(220, 38, 38, 0.25)",
                      backgroundColor: "var(--ti-bg-surface)",
                    }}
                    aria-label="Delete announcement"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
          {announcements.length === 0 && (
            <p className="text-xs text-[var(--ti-text-muted)]">
              {isLiveAdmin
                ? "No announcements returned by backend."
                : "No announcements staged or returned by backend."}
            </p>
          )}
        </div>
      </section>

      <ConfirmDangerModal
        open={maintenanceModalOpen}
        title={
          guardrails.maintenance_mode
            ? "Disable Platform Maintenance Mode?"
            : "Enable Platform Maintenance Mode?"
        }
        description={
          guardrails.maintenance_mode
            ? "Restoring operational status allows traders to resume normal bot launches."
            : "Turning ON Maintenance Mode flags all trader workspaces via /platform/bootstrap to pause normal operations."
        }
        confirmPhrase="MAINTENANCE"
        confirmButtonLabel={
          guardrails.maintenance_mode ? "Restore Operational" : "Activate Maintenance"
        }
        requireReason
        tone={guardrails.maintenance_mode ? "warning" : "danger"}
        onCancel={() => setMaintenanceModalOpen(false)}
        onConfirm={handleConfirmMaintenance}
      />
    </div>
  );
}
