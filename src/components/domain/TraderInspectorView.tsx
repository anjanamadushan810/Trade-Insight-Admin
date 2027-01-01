"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Bot,
  CheckCircle2,
  Copy,
  FileSearch,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserX,
  Wallet,
} from "lucide-react";
import { ConfirmDangerModal } from "@/components/ui/ConfirmDangerModal";
import { JsonDrawer } from "@/components/ui/JsonDrawer";
import {
  fetchTraderInspector360,
  forceAdminAccountReconnect,
  patchAdminSandboxBalance,
  patchAdminUserRole,
  patchAdminUserStatus,
  readAdminUsersDraft,
  writeAdminUsersDraft,
  type TraderDirectoryEntry,
} from "@/services/adminApi";
import { useAdminAuthStore } from "@/stores/adminAuthStore";
import type { AuditLogDto } from "@/types/admin";

type InspectorTab = "sessions" | "trades" | "subscriptions" | "audit";

type ModerationModalState =
  | null
  | { kind: "status"; nextActive: boolean }
  | { kind: "role"; nextRole: "user" | "admin" }
  | { kind: "reconnect"; loginId: string };

export function TraderInspectorView() {
  const params = useParams<{ id: string }>();
  const targetId = Number(params?.id);
  const currentAdmin = useAdminAuthStore((s) => s.user);
  const { accessToken, rbacVerified, isPreviewMode } = useAdminAuthStore();
  const isLiveAdmin = Boolean(accessToken && rbacVerified && !isPreviewMode);

  const [entry, setEntry] = useState<TraderDirectoryEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<InspectorTab>("sessions");
  const [modal, setModal] = useState<ModerationModalState>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorFeedback, setErrorFeedback] = useState<string | null>(null);
  const [sandboxEdits, setSandboxEdits] = useState<Record<string, string>>({});
  const [selectedAudit, setSelectedAudit] = useState<AuditLogDto | null>(null);

  const loadTrader = useCallback(async () => {
    if (!Number.isInteger(targetId) || targetId <= 0) {
      setEntry(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const matched = await fetchTraderInspector360(targetId);
      setEntry(matched);
      if (matched) {
        const balances: Record<string, string> = {};
        for (const acc of matched.user.accounts) {
          if (acc.account_type === "demo" && acc.sandbox_balance !== undefined && acc.sandbox_balance !== null) {
            balances[acc.login_id] = String(acc.sandbox_balance);
          }
        }
        setSandboxEdits(balances);
      }
    } finally {
      setLoading(false);
    }
  }, [targetId]);

  useEffect(() => {
    void loadTrader();
  }, [loadTrader]);

  function recordDraftOverride(
    action: string,
    resourceType: string,
    resourceId: string,
    reason: string,
    accountLoginId: string | null,
    mutate: (
      prev: NonNullable<ReturnType<typeof readAdminUsersDraft>["overridesByUserId"]>[number]
    ) => NonNullable<ReturnType<typeof readAdminUsersDraft>["overridesByUserId"]>[number]
  ) {
    if (!entry) return;
    const draft = readAdminUsersDraft();
    const currentOv = draft.overridesByUserId?.[entry.user.id] ?? {};
    const auditItem = {
      id: Date.now(),
      user_id: entry.user.id,
      action,
      resource_type: resourceType,
      resource_id: resourceId,
      account_login_id: accountLoginId,
      ip_address: "admin-console",
      detail_json: JSON.stringify({
        reason,
        staged_by: currentAdmin?.deriv_user_id ?? "admin",
        adapter_preview: true,
      }),
      created_at: new Date().toISOString(),
    };

    const updatedOv = mutate(currentOv);
    writeAdminUsersDraft({
      overridesByUserId: {
        [entry.user.id]: {
          ...updatedOv,
          auditEntries: [auditItem, ...(currentOv.auditEntries ?? [])],
        },
      },
    });
    void loadTrader();
  }

  async function handleConfirmModal(reason: string) {
    if (!modal || !entry) return;
    setFeedback(null);
    setErrorFeedback(null);

    if (isLiveAdmin) {
      try {
        if (modal.kind === "status") {
          await patchAdminUserStatus(entry.user.id, modal.nextActive, reason);
          setFeedback(
            `User ${modal.nextActive ? "reactivated" : "suspended"} in backend (AuditLog recorded).`
          );
        } else if (modal.kind === "role") {
          await patchAdminUserRole(entry.user.id, modal.nextRole, reason);
          setFeedback(`Role updated to '${modal.nextRole}' in backend (AuditLog recorded).`);
        } else if (modal.kind === "reconnect") {
          await forceAdminAccountReconnect(modal.loginId, reason);
          setFeedback(`Marked ${modal.loginId} as needs_reconnect=true in backend.`);
        }
        setModal(null);
        await loadTrader();
        return;
      } catch (err) {
        setErrorFeedback(err instanceof Error ? err.message : "Moderation update failed.");
        setModal(null);
        return;
      }
    }

    if (modal.kind === "status") {
      recordDraftOverride(
        modal.nextActive ? "admin_reactivate_user" : "admin_suspend_user",
        "user",
        String(entry.user.id),
        reason,
        entry.user.active_account?.login_id ?? null,
        (prev) => ({ ...prev, is_active: modal.nextActive })
      );
      setFeedback(
        `User ${modal.nextActive ? "reactivated" : "suspended"} in Adapter Preview (Reason: "${reason}").`
      );
    } else if (modal.kind === "role") {
      recordDraftOverride(
        "admin_change_role",
        "user",
        String(entry.user.id),
        reason,
        null,
        (prev) => ({ ...prev, role: modal.nextRole })
      );
      setFeedback(
        `Role updated to '${modal.nextRole}' in Adapter Preview (Reason: "${reason}").`
      );
    } else if (modal.kind === "reconnect") {
      recordDraftOverride(
        "admin_flag_oauth_reconnect",
        "deriv_account",
        modal.loginId,
        reason,
        modal.loginId,
        (prev) => ({
          ...prev,
          accountReconnect: {
            ...(prev.accountReconnect ?? {}),
            [modal.loginId]: true,
          },
        })
      );
      setFeedback(
        `Marked ${modal.loginId} as needs_reconnect=true in Adapter Preview.`
      );
    }

    setModal(null);
  }

  async function handleSaveSandboxBalance(loginId: string) {
    if (!entry) return;
    setFeedback(null);
    setErrorFeedback(null);
    const raw = Number(sandboxEdits[loginId]);
    if (!Number.isFinite(raw) || raw < 0 || raw > 100000) {
      setErrorFeedback("Demo sandbox balance must be between $0 and $100,000.");
      return;
    }
    const rounded = Math.round(raw * 100) / 100;
    if (isLiveAdmin) {
      try {
        await patchAdminSandboxBalance(
          loginId,
          rounded,
          `Sandbox balance adjusted to $${rounded.toFixed(2)}`
        );
        setFeedback(`Demo balance for ${loginId} updated to $${rounded.toFixed(2)} in backend.`);
        await loadTrader();
        return;
      } catch (err) {
        setErrorFeedback(err instanceof Error ? err.message : "Failed to update sandbox balance.");
        return;
      }
    }
    recordDraftOverride(
      "admin_adjust_sandbox_balance",
      "deriv_account",
      loginId,
      `Sandbox balance adjusted to $${rounded}`,
      loginId,
      (prev) => ({
        ...prev,
        sandboxBalances: {
          ...(prev.sandboxBalances ?? {}),
          [loginId]: rounded,
        },
      })
    );
    setFeedback(`Demo balance for ${loginId} staged to $${rounded.toFixed(2)}.`);
  }

  if (loading) {
    return (
      <div className="p-8 text-center text-xs text-[var(--ti-text-secondary)]">
        Loading trader 360° profile...
      </div>
    );
  }

  if (!entry) {
    return (
      <div
        className="rounded-2xl border p-8 text-center space-y-3"
        style={{
          backgroundColor: "var(--ti-bg-surface)",
          borderColor: "var(--ti-border-subtle)",
        }}
      >
        <h1 className="text-lg font-extrabold">Trader Not Found (#{params?.id})</h1>
        <p className="text-xs text-[var(--ti-text-secondary)]">
          No matching user record in live session or Adapter Directory.
        </p>
        <Link
          href="/users"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF5416] px-4 py-2 text-xs font-extrabold text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Directory</span>
        </Link>
      </div>
    );
  }

  const { user, sessions, trades, subscriptions, auditLogs, source } = entry;
  const isActive = user.is_active !== false;
  const isSelf = currentAdmin?.id === user.id;

  return (
    <div className="space-y-6">
      {/* Top Bar + Profile Card */}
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
              <Link
                href="/users"
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold hover:border-[#FF5416]"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-elevated)",
                }}
              >
                <ArrowLeft className="h-3 w-3" />
                <span>Directory</span>
              </Link>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                  user.role === "admin"
                    ? "bg-[#FF5416] text-white"
                    : "bg-[#8B5CF6]/15 text-[#8B5CF6]"
                }`}
              >
                Role: {user.role}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  isActive
                    ? "bg-[#16A34A]/15 text-[var(--ti-profit)]"
                    : "bg-[#DC2626]/15 text-[var(--ti-danger)]"
                }`}
              >
                {isActive ? "Active Account" : "Suspended"}
              </span>
              <span className="rounded-full bg-[var(--ti-bg-elevated)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--ti-text-muted)]">
                {source === "live_session" ? "Live API" : "Adapter Preview"}
              </span>
            </div>

            <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              {user.display_name || user.deriv_user_id}
            </h1>
            <p className="font-mono-num text-xs text-[var(--ti-text-secondary)]">
              User ID: #{user.id} &bull; Deriv User: {user.deriv_user_id} &bull;{" "}
              {user.email || "No email"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isSelf}
              onClick={() =>
                setModal({
                  kind: "role",
                  nextRole: user.role === "admin" ? "user" : "admin",
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition hover:border-[#8B5CF6] disabled:opacity-45"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-elevated)",
              }}
              title={isSelf ? "Cannot change your own admin role" : undefined}
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#8B5CF6]" />
              <span>
                {user.role === "admin" ? "Demote to User" : "Promote to Admin"}
              </span>
            </button>

            <button
              type="button"
              disabled={isSelf}
              onClick={() =>
                setModal({ kind: "status", nextActive: !isActive })
              }
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold text-white transition disabled:opacity-45 ${
                isActive ? "bg-[#DC2626] hover:bg-[#B91C1C]" : "bg-[#16A34A] hover:bg-[#15803D]"
              }`}
              title={isSelf ? "Cannot suspend your own active admin session" : undefined}
            >
              {isActive ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
              <span>{isActive ? "Suspend User" : "Reactivate User"}</span>
            </button>
          </div>
        </div>

        {feedback && (
          <div className="flex items-center gap-2 rounded-xl border border-[#16A34A]/35 bg-[#16A34A]/12 px-3.5 py-2 text-xs text-[var(--ti-profit)]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}
        {errorFeedback && (
          <div className="flex items-center gap-2 rounded-xl border border-[#DC2626]/40 bg-[#DC2626]/12 px-3.5 py-2 text-xs text-[var(--ti-danger)]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorFeedback}</span>
          </div>
        )}
      </section>

      {/* Linked Deriv Accounts */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold">
            Linked Deriv Accounts ({user.accounts.length})
          </h2>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ti-text-muted)]">
            <Lock className="h-3.5 w-3.5 text-[#16A34A]" />
            <span>OAuth Tokens AES-256-GCM Encrypted Server-Side</span>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {user.accounts.map((acc) => {
            const isReal = acc.account_type === "real";
            return (
              <div
                key={acc.login_id}
                className="rounded-2xl border p-4 space-y-3"
                style={{
                  backgroundColor: "var(--ti-bg-surface)",
                  borderColor: isReal
                    ? "rgba(255, 84, 22, 0.35)"
                    : "var(--ti-border-subtle)",
                  boxShadow: "var(--ti-shadow-card)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Wallet
                      className={`h-4 w-4 ${
                        isReal ? "text-[#FF5416]" : "text-[var(--ti-profit)]"
                      }`}
                    />
                    <span className="font-mono-num text-sm font-extrabold">
                      {acc.login_id}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[9.5px] font-extrabold uppercase text-white ${
                        isReal ? "bg-[#FF5416]" : "bg-[#16A34A]"
                      }`}
                    >
                      {acc.account_type} &bull; {acc.currency}
                    </span>
                  </div>

                  {acc.is_active && (
                    <span className="rounded bg-[#16A34A]/15 px-2 py-0.5 text-[10px] font-bold text-[var(--ti-profit)]">
                      Active
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      acc.needs_reconnect
                        ? "text-[var(--ti-warning)]"
                        : "text-[var(--ti-profit)]"
                    }`}
                  >
                    {acc.needs_reconnect ? (
                      <>
                        <AlertTriangle className="h-3.5 w-3.5" />
                        <span>Reconnect Required</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Token Healthy</span>
                      </>
                    )}
                  </span>

                  <button
                    type="button"
                    disabled={acc.needs_reconnect}
                    onClick={() => setModal({ kind: "reconnect", loginId: acc.login_id })}
                    className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold hover:border-[#F59E0B] disabled:opacity-45"
                    style={{
                      borderColor: "var(--ti-border-subtle)",
                      backgroundColor: "var(--ti-bg-elevated)",
                    }}
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Force Reconnect</span>
                  </button>
                </div>

                {!isReal && (
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 border-t pt-3"
                    style={{ borderColor: "var(--ti-border-subtle)" }}
                  >
                    <span className="text-[11px] font-bold text-[var(--ti-text-secondary)]">
                      Demo Sandbox Balance ($):
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        step="0.01"
                        value={sandboxEdits[acc.login_id] ?? "10000"}
                        onChange={(e) =>
                          setSandboxEdits((s) => ({ ...s, [acc.login_id]: e.target.value }))
                        }
                        className="w-28 rounded-lg border px-2.5 py-1 font-mono-num text-xs outline-none"
                        style={{
                          borderColor: "var(--ti-border-subtle)",
                          backgroundColor: "var(--ti-bg-elevated)",
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveSandboxBalance(acc.login_id)}
                        className="rounded-lg bg-[#16A34A] px-2.5 py-1 text-[11px] font-bold text-white"
                      >
                        {isLiveAdmin ? "Save" : "Stage"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 360 Tabs */}
      <section
        className="rounded-2xl border p-5 space-y-4"
        style={{
          backgroundColor: "var(--ti-bg-surface)",
          borderColor: "var(--ti-border-subtle)",
          boxShadow: "var(--ti-shadow-card)",
        }}
      >
        <div className="flex flex-wrap items-center gap-2 border-b pb-3" style={{ borderColor: "var(--ti-border-subtle)" }}>
          {(
            [
              { key: "sessions", label: `Bot Sessions (${sessions.length})`, icon: Bot },
              { key: "trades", label: `Trade Logs (${trades.length})`, icon: Activity },
              { key: "subscriptions", label: `Copy Subs (${subscriptions.length})`, icon: Copy },
              { key: "audit", label: `Audit Trail (${auditLogs.length})`, icon: FileSearch },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? "bg-[#FF5416] text-white"
                    : "bg-[var(--ti-bg-elevated)] text-[var(--ti-text-secondary)] hover:text-[var(--ti-text-primary)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {tab === "sessions" && (
          <div className="space-y-2">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-elevated)",
                }}
              >
                <div>
                  <span className="font-extrabold">{s.bot_name || s.bot_slug}</span> &bull;{" "}
                  <span className="font-mono-num">{s.market}</span> &bull;{" "}
                  <span className="font-mono-num text-[var(--ti-text-muted)]">
                    {s.account_login_id}
                  </span>
                </div>
                <div className="flex items-center gap-3 font-mono-num">
                  <span>
                    {s.wins_count}/{s.trades_count}W
                  </span>
                  <span
                    className={`font-bold ${
                      s.net_pnl >= 0 ? "text-[var(--ti-profit)]" : "text-[var(--ti-danger)]"
                    }`}
                  >
                    {s.net_pnl >= 0 ? "+" : ""}${s.net_pnl.toFixed(2)}
                  </span>
                  <span className="rounded bg-[var(--ti-bg-surface)] px-2 py-0.5 text-[10px] font-bold uppercase">
                    {s.status}
                  </span>
                </div>
              </div>
            ))}
            {sessions.length === 0 && (
              <p className="text-xs text-[var(--ti-text-muted)]">No bot sessions recorded.</p>
            )}
          </div>
        )}

        {tab === "trades" && (
          <div className="space-y-2">
            {trades.map((tr) => (
              <div
                key={tr.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs"
                style={{
                  borderColor: tr.high_risk_flag
                    ? "rgba(220, 38, 38, 0.4)"
                    : "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-elevated)",
                }}
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-extrabold">{tr.bot_name || tr.bot_slug || "Terminal"}</span>{" "}
                    &bull; <span className="font-mono-num">{tr.market}</span> &bull;{" "}
                    <span className="font-mono-num">{tr.contract_type}</span>
                    {tr.high_risk_flag && (
                      <span
                        title={tr.risk_alert ?? "Flagged high-risk trade"}
                        className="inline-flex items-center gap-1 rounded bg-[#DC2626]/15 px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--ti-danger)]"
                      >
                        <AlertTriangle className="h-3 w-3" />
                        <span>{tr.risk_alert || "HIGH RISK"}</span>
                      </span>
                    )}
                  </div>
                  <div className="font-mono-num text-[10.5px] text-[var(--ti-text-muted)]">
                    {tr.deriv_contract_id ? `Contract #${tr.deriv_contract_id} · ` : ""}
                    {new Date(tr.executed_at).toLocaleString()}
                  </div>
                </div>
                <div className="flex items-center gap-3 font-mono-num">
                  <span>Stake ${tr.buy_price.toFixed(2)}</span>
                  <span
                    className={`font-bold ${
                      tr.profit >= 0 ? "text-[var(--ti-profit)]" : "text-[var(--ti-danger)]"
                    }`}
                  >
                    {tr.profit >= 0 ? "+" : ""}${tr.profit.toFixed(2)}
                  </span>
                  <span className="uppercase text-[10px] font-bold">{tr.status}</span>
                </div>
              </div>
            ))}
            {trades.length === 0 && (
              <p className="text-xs text-[var(--ti-text-muted)]">No trade logs recorded.</p>
            )}
          </div>
        )}

        {tab === "subscriptions" && (
          <div className="space-y-2">
            {subscriptions.map((sub) => (
              <div
                key={sub.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-elevated)",
                }}
              >
                <div>
                  <span className="font-extrabold">{sub.strategy_name}</span> &bull;{" "}
                  <span className="font-mono-num">{sub.account_login_id}</span>
                </div>
                <div className="flex items-center gap-3 font-mono-num">
                  <span>
                    ${sub.stake_override} (TP ${sub.take_profit} / SL ${sub.stop_loss})
                  </span>
                  <span className="rounded bg-[var(--ti-bg-surface)] px-2 py-0.5 text-[10px] font-bold uppercase">
                    {sub.status}
                  </span>
                </div>
              </div>
            ))}
            {subscriptions.length === 0 && (
              <p className="text-xs text-[var(--ti-text-muted)]">
                No copy-trading subscriptions recorded.
              </p>
            )}
          </div>
        )}

        {tab === "audit" && (
          <div className="space-y-2">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-xl border p-3 text-xs space-y-1"
                style={{
                  borderColor: "var(--ti-border-subtle)",
                  backgroundColor: "var(--ti-bg-elevated)",
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono-num font-bold text-[#FF5416]">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    {log.action}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num text-[10.5px] text-[var(--ti-text-muted)]">
                      {new Date(log.created_at).toLocaleString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedAudit(log)}
                      className="inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10.5px] font-bold transition hover:border-[#FF5416]"
                      style={{
                        borderColor: "var(--ti-border-subtle)",
                        backgroundColor: "var(--ti-bg-surface)",
                      }}
                    >
                      <FileSearch className="h-3 w-3" />
                      <span>Inspect JSON</span>
                    </button>
                  </div>
                </div>
                <div className="font-mono-num text-[11px] text-[var(--ti-text-secondary)] truncate">
                  {log.detail_json}
                </div>
              </div>
            ))}
            {auditLogs.length === 0 && (
              <p className="text-xs text-[var(--ti-text-muted)]">
                No audit events staged or fetched for this user.
              </p>
            )}
          </div>
        )}
      </section>

      <ConfirmDangerModal
        open={modal !== null}
        title={
          modal?.kind === "status"
            ? modal.nextActive
              ? "Reactivate Trader Account?"
              : "Suspend Trader Account?"
            : modal?.kind === "role"
              ? `Change Role to '${modal.nextRole}'?`
              : `Force OAuth Reconnect on ${modal?.loginId ?? ""}?`
        }
        description={
          modal?.kind === "status"
            ? "Suspending blocks API authentication and bot launches for this user."
            : modal?.kind === "role"
              ? "Promoting a user to 'admin' grants access to the RBAC-protected Admin Control Plane."
              : "Flags needs_reconnect=true so the trader must complete fresh Deriv OAuth consent before live trading."
        }
        confirmPhrase={
          modal?.kind === "status"
            ? modal.nextActive
              ? "ACTIVATE"
              : "SUSPEND"
            : modal?.kind === "role"
              ? "ROLE"
              : "REVOKE"
        }
        requireReason
        tone={modal?.kind === "role" ? "warning" : "danger"}
        onCancel={() => setModal(null)}
        onConfirm={handleConfirmModal}
      />

      <JsonDrawer
        open={selectedAudit !== null}
        title={selectedAudit?.action ?? "Audit Detail"}
        subtitle={
          selectedAudit
            ? `${selectedAudit.resource_type}${selectedAudit.resource_id ? ` #${selectedAudit.resource_id}` : ""} · ${new Date(selectedAudit.created_at).toLocaleString()}`
            : undefined
        }
        jsonString={selectedAudit?.detail_json ?? "{}"}
        onClose={() => setSelectedAudit(null)}
      />
    </div>
  );
}
