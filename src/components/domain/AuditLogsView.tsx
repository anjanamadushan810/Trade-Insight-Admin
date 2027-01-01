"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  Eye,
  FileSearch,
  Lock,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
} from "lucide-react";
import { JsonDrawer } from "@/components/ui/JsonDrawer";
import {
  downloadAdminAuditLogs,
  fetchLiveAuditLogsBundle,
} from "@/services/adminApi";
import { API_BASE_URL, adminFetch } from "@/services/adminClient";
import { fetchBackendHealth } from "@/services/adminAuth";
import { useAdminAuthStore } from "@/stores/adminAuthStore";
import type { AdminStatusResponse, AuditLogDto, BackendHealth } from "@/types/admin";

const AUDIT_CATEGORIES = [
  { key: "all", label: "All Events" },
  { key: "auth", label: "Auth" },
  { key: "accounts", label: "Accounts" },
  { key: "trades", label: "Trades" },
  { key: "bots", label: "Bots" },
  { key: "copy_trading", label: "Copy Trading" },
  { key: "admin", label: "Admin Actions" },
] as const;

function matchesCategory(log: AuditLogDto, cat: string): boolean {
  if (cat === "all") return true;
  const action = log.action.toLowerCase();
  const res = log.resource_type.toLowerCase();
  if (cat === "auth") return res.includes("auth") || action.includes("auth") || action.includes("oauth");
  if (cat === "accounts") return res.includes("deriv_account") || res.includes("account");
  if (cat === "trades") return res.includes("trade") || action.includes("trade");
  if (cat === "bots") return res.includes("bot") || action.includes("bot");
  if (cat === "copy_trading") return res.includes("copy") || action.includes("copy");
  if (cat === "admin") return action.startsWith("admin_") || res === "user";
  return true;
}

export function AuditLogsView() {
  const { accessToken, rbacVerified, isPreviewMode } = useAdminAuthStore();

  const [logs, setLogs] = useState<AuditLogDto[]>([]);
  const [liveConnected, setLiveConnected] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [category, setCategory] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [selectedLog, setSelectedLog] = useState<AuditLogDto | null>(null);

  // Ops & Security Diagnostics state
  const [health, setHealth] = useState<BackendHealth | null>(null);
  const [rbacProbe, setRbacProbe] = useState<string>("Not checked");
  const [storageClean, setStorageClean] = useState<boolean>(true);
  const [checkingOps, setCheckingOps] = useState(false);

  const runDiagnostics = useCallback(async () => {
    setCheckingOps(true);
    try {
      const h = await fetchBackendHealth().catch(() => null);
      setHealth(h);

      if (accessToken && !isPreviewMode) {
        try {
          const st = await adminFetch<AdminStatusResponse>("/api/v1/admin/status");
          setRbacProbe(`Verified (${st.status})`);
        } catch (err) {
          setRbacProbe(err instanceof Error ? err.message : "RBAC check failed");
        }
      } else {
        setRbacProbe(isPreviewMode ? "Skipped (Local UI Preview)" : "No JWT loaded");
      }

      if (typeof window !== "undefined") {
        let leaks = false;
        for (let i = 0; i < window.localStorage.length; i += 1) {
          const key = window.localStorage.key(i) ?? "";
          if (!key.startsWith("ti-admin-")) continue;
          const val = window.localStorage.getItem(key) ?? "";
          if (val.includes("encrypted_oauth_token") || val.includes("client_secret")) {
            leaks = true;
          }
        }
        setStorageClean(!leaks);
      }
    } finally {
      setCheckingOps(false);
    }
  }, [accessToken, isPreviewMode]);

  const loadLogs = useCallback(async () => {
    const res = await fetchLiveAuditLogsBundle({ category, search: query });
    setLogs(res.logs);
    setLiveConnected(res.liveConnected);
  }, [category, query]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadLogs();
    }, 250);
    return () => clearTimeout(timer);
  }, [loadLogs]);

  useEffect(() => {
    void runDiagnostics();
  }, [runDiagnostics]);

  const filtered = useMemo(() => {
    if (liveConnected) return logs;
    const q = query.trim().toLowerCase();
    return logs.filter((log) => {
      const catOk = matchesCategory(log, category);
      const qOk =
        !q ||
        log.action.toLowerCase().includes(q) ||
        log.resource_type.toLowerCase().includes(q) ||
        (log.resource_id ?? "").toLowerCase().includes(q) ||
        (log.account_login_id ?? "").toLowerCase().includes(q) ||
        (log.ip_address ?? "").toLowerCase().includes(q) ||
        (log.detail_json ?? "").toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [logs, liveConnected, category, query]);

  async function handleExportJson() {
    setExportError(null);
    if (accessToken && rbacVerified && !isPreviewMode) {
      try {
        await downloadAdminAuditLogs("json", { category, search: query });
        return;
      } catch (err) {
        setExportError(err instanceof Error ? err.message : "JSON export failed.");
        return;
      }
    }
    const blob = new Blob([JSON.stringify(filtered, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `trade-insight-audit-logs-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleExportCsv() {
    setExportError(null);
    if (accessToken && rbacVerified && !isPreviewMode) {
      try {
        await downloadAdminAuditLogs("csv", { category, search: query });
        return;
      } catch (err) {
        setExportError(err instanceof Error ? err.message : "CSV export failed.");
        return;
      }
    }
    const header = [
      "id",
      "created_at",
      "user_id",
      "action",
      "resource_type",
      "resource_id",
      "account_login_id",
      "ip_address",
      "detail_json",
    ];
    const rows = filtered.map((l) =>
      [
        l.id,
        l.created_at,
        l.user_id ?? "",
        l.action,
        l.resource_type,
        l.resource_id ?? "",
        l.account_login_id ?? "",
        l.ip_address ?? "",
        l.detail_json,
      ]
        .map((v) => `"${String(v).replaceAll('"', '""')}"`)
        .join(",")
    );
    const blob = new Blob([[header.join(","), ...rows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `trade-insight-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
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
              <span className="rounded-full bg-[#3B82F6]/15 px-2.5 py-0.5 font-mono-num text-[10px] font-bold uppercase text-[#3B82F6]">
                Phase A8 · Compliance &amp; Ops
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  liveConnected
                    ? "bg-[#16A34A]/15 text-[var(--ti-profit)]"
                    : "bg-[#F59E0B]/15 text-[var(--ti-warning)]"
                }`}
              >
                {liveConnected
                  ? "Live /api/v1/admin/audit-logs"
                  : "Adapter Preview · Offline Logs"}
              </span>
            </div>
            <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              Immutable Security Audit Logs &amp; Dual-Port Ops
            </h1>
            <p className="max-w-3xl text-xs text-[var(--ti-text-secondary)]">
              Explore <code>AuditLog</code> trails for auth, account switches, real trades,
              bot launches, copy subscriptions, and admin actions, plus live security &amp;
              CORS diagnostics for running Trader (<code>:3000</code>) and Admin (
              <code>:3001</code>) side by side.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={checkingOps}
              onClick={() => {
                void loadLogs();
                void runDiagnostics();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-elevated)",
              }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checkingOps ? "animate-spin" : ""}`} />
              <span>Re-run Checks</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold hover:border-[var(--ti-border-strong)]"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-elevated)",
              }}
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => void handleExportJson()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF5416] to-[#E11D48] px-3.5 py-2 text-xs font-extrabold text-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export JSON</span>
            </button>
          </div>
        </div>
        {exportError && (
          <div className="rounded-xl border border-[#DC2626]/40 bg-[#DC2626]/12 px-3.5 py-2 text-xs text-[var(--ti-danger)]">
            {exportError}
          </div>
        )}
      </section>

      {/* Dual-Port Security & CORS Diagnostics */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div
          className="rounded-2xl border p-4 space-y-2"
          style={{
            backgroundColor: "var(--ti-bg-surface)",
            borderColor: "var(--ti-border-subtle)",
            boxShadow: "var(--ti-shadow-card)",
          }}
        >
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="inline-flex items-center gap-1.5">
              <Server className="h-4 w-4 text-[#16A34A]" />
              Backend Connectivity
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                health?.status === "ok"
                  ? "bg-[#16A34A]/15 text-[var(--ti-profit)]"
                  : "bg-[#DC2626]/15 text-[var(--ti-danger)]"
              }`}
            >
              {health?.status === "ok" ? "Reachable" : "Offline"}
            </span>
          </div>
          <p className="font-mono-num text-[11px] text-[var(--ti-text-secondary)]">
            {API_BASE_URL} {health ? `(${health.latencyMs}ms · ${health.environment})` : ""}
          </p>
        </div>

        <div
          className="rounded-2xl border p-4 space-y-2"
          style={{
            backgroundColor: "var(--ti-bg-surface)",
            borderColor: "var(--ti-border-subtle)",
            boxShadow: "var(--ti-shadow-card)",
          }}
        >
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-[#FF5416]" />
              RBAC Guard (/admin/status)
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                rbacVerified
                  ? "bg-[#16A34A]/15 text-[var(--ti-profit)]"
                  : "bg-[#F59E0B]/15 text-[var(--ti-warning)]"
              }`}
            >
              {rbacVerified ? "Verified" : "Pending JWT"}
            </span>
          </div>
          <p className="font-mono-num text-[11px] text-[var(--ti-text-secondary)]">
            {rbacProbe}
          </p>
        </div>

        <div
          className="rounded-2xl border p-4 space-y-2"
          style={{
            backgroundColor: "var(--ti-bg-surface)",
            borderColor: "var(--ti-border-subtle)",
            boxShadow: "var(--ti-shadow-card)",
          }}
        >
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="h-4 w-4 text-[#8B5CF6]" />
              Storage Secret Hygiene
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                storageClean
                  ? "bg-[#16A34A]/15 text-[var(--ti-profit)]"
                  : "bg-[#DC2626]/15 text-[var(--ti-danger)]"
              }`}
            >
              <CheckCircle2 className="h-3 w-3" />
              {storageClean ? "Clean" : "Check Required"}
            </span>
          </div>
          <p className="text-[11px] text-[var(--ti-text-secondary)]">
            Zero raw Deriv OAuth tokens or client secrets in browser storage.
          </p>
        </div>
      </section>

      {/* Dual-Port CORS Reminder Box */}
      <section
        className="rounded-2xl border p-4 text-xs space-y-1.5"
        style={{
          borderColor: "var(--ti-border-subtle)",
          backgroundColor: "var(--ti-bg-elevated)",
        }}
      >
        <p className="font-extrabold text-[var(--ti-text-primary)]">
          Dual-Port Local Development Note (Trader :3000 + Admin :3001 + Backend :8000)
        </p>
        <p className="text-[var(--ti-text-secondary)]">
          When running Admin on port <code>3001</code> against a live backend, ensure{" "}
          <code>Trade-Insight-Backend/.env</code> allows both origins in{" "}
          <code>CORS_ORIGINS</code>:
        </p>
        <code className="block overflow-x-auto rounded-lg bg-black/15 px-3 py-2 font-mono-num text-[11px]">
          CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001,http://127.0.0.1:3001
        </code>
      </section>

      {/* Filter & Audit Table */}
      <section
        className="rounded-2xl border p-5 space-y-4"
        style={{
          backgroundColor: "var(--ti-bg-surface)",
          borderColor: "var(--ti-border-subtle)",
          boxShadow: "var(--ti-shadow-card)",
        }}
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {AUDIT_CATEGORIES.map((cat) => (
              <button
                key={cat.key}
                type="button"
                onClick={() => setCategory(cat.key)}
                className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  category === cat.key
                    ? "bg-[#FF5416] text-white"
                    : "bg-[var(--ti-bg-elevated)] text-[var(--ti-text-secondary)] hover:text-[var(--ti-text-primary)]"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div
            className="flex items-center gap-2 rounded-xl border px-3 py-1.5 lg:w-72"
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
              placeholder="Filter action, IP, login_id..."
              className="w-full bg-transparent text-xs outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead>
              <tr
                className="border-b text-[10.5px] font-bold uppercase tracking-wider text-[var(--ti-text-muted)]"
                style={{ borderColor: "var(--ti-border-subtle)" }}
              >
                <th className="py-2.5 pr-3">Timestamp</th>
                <th className="py-2.5 px-3">Action</th>
                <th className="py-2.5 px-3">Resource</th>
                <th className="py-2.5 px-3">User / Account</th>
                <th className="py-2.5 px-3">IP Address</th>
                <th className="py-2.5 pl-3 text-right">Payload</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--ti-border-subtle)" }}>
              {filtered.map((log) => (
                <tr key={log.id} className="hover:bg-[var(--ti-bg-elevated)]/60">
                  <td className="py-3 pr-3 font-mono-num text-[11px] text-[var(--ti-text-secondary)]">
                    {new Date(log.created_at).toLocaleString()}
                  </td>
                  <td className="py-3 px-3">
                    <span className="inline-flex items-center gap-1.5 font-mono-num font-bold text-[#FF5416]">
                      <FileSearch className="h-3.5 w-3.5" />
                      {log.action}
                    </span>
                  </td>
                  <td className="py-3 px-3 font-mono-num">
                    {log.resource_type}
                    {log.resource_id ? ` #${log.resource_id}` : ""}
                  </td>
                  <td className="py-3 px-3 font-mono-num">
                    {log.user_id !== null && log.user_id !== undefined
                      ? `User #${log.user_id}`
                      : "System"}
                    {log.account_login_id ? ` · ${log.account_login_id}` : ""}
                  </td>
                  <td className="py-3 px-3 font-mono-num text-[var(--ti-text-muted)]">
                    {log.ip_address || "—"}
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedLog(log)}
                      className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold hover:border-[#FF5416]"
                      style={{
                        borderColor: "var(--ti-border-subtle)",
                        backgroundColor: "var(--ti-bg-elevated)",
                      }}
                    >
                      <Eye className="h-3 w-3" />
                      <span>Inspect JSON</span>
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-[var(--ti-text-muted)]">
                    No audit log entries match active filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <JsonDrawer
        open={selectedLog !== null}
        title={selectedLog ? `Audit Event · ${selectedLog.action}` : "Audit Payload"}
        subtitle={
          selectedLog
            ? `${selectedLog.resource_type} ${selectedLog.resource_id ?? ""} · ${new Date(
                selectedLog.created_at
              ).toLocaleString()}`
            : undefined
        }
        jsonString={selectedLog?.detail_json ?? "{}"}
        onClose={() => setSelectedLog(null)}
      />
    </div>
  );
}
