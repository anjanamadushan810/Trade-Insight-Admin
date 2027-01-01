"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import {
  clearAdminUsersDraft,
  fetchTraderDirectory,
  type TraderDirectoryEntry,
} from "@/services/adminApi";

export function UsersDirectoryView() {
  const [traders, setTraders] = useState<TraderDirectoryEntry[]>([]);
  const [serverTotal, setServerTotal] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [hasDraft, setHasDraft] = useState(false);
  const [liveConnected, setLiveConnected] = useState(false);

  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | "user" | "admin">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "suspended">("all");
  const [accountTypeFilter, setAccountTypeFilter] = useState<"all" | "real" | "demo">("all");

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchTraderDirectory({
        search: query,
        role: roleFilter,
        isActive: statusFilter,
        accountType: accountTypeFilter,
        limit: 100,
      });
      setTraders(res.traders);
      setServerTotal(res.total);
      setHasDraft(res.hasDraft);
      setLiveConnected(res.liveConnected);
    } finally {
      setLoading(false);
    }
  }, [query, roleFilter, statusFilter, accountTypeFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadDirectory();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadDirectory]);

  const filtered = useMemo(() => {
    if (liveConnected) return traders;
    const q = query.trim().toLowerCase();
    return traders.filter(({ user }) => {
      const roleOk = roleFilter === "all" || user.role === roleFilter;
      const isActive = user.is_active !== false;
      const statusOk =
        statusFilter === "all" ||
        (statusFilter === "active" && isActive) ||
        (statusFilter === "suspended" && !isActive);

      const accTypeOk =
        accountTypeFilter === "all" ||
        user.accounts.some((a) => a.account_type === accountTypeFilter);

      const qOk =
        !q ||
        user.deriv_user_id.toLowerCase().includes(q) ||
        (user.display_name ?? "").toLowerCase().includes(q) ||
        (user.email ?? "").toLowerCase().includes(q) ||
        user.accounts.some((a) => a.login_id.toLowerCase().includes(q));

      return roleOk && statusOk && accTypeOk && qOk;
    });
  }, [traders, liveConnected, query, roleFilter, statusFilter, accountTypeFilter]);

  const metrics = useMemo(() => {
    const total = liveConnected ? serverTotal : traders.length;
    const realCount = traders.filter((t) =>
      t.user.accounts.some((a) => a.account_type === "real")
    ).length;
    const reconnectCount = traders.filter((t) => t.user.needs_reconnect).length;
    const suspendedCount = traders.filter((t) => t.user.is_active === false).length;
    return { total, realCount, reconnectCount, suspendedCount };
  }, [traders, liveConnected, serverTotal]);

  function handleResetDrafts() {
    clearAdminUsersDraft();
    void loadDirectory();
  }

  function handleExportUsersJson() {
    const safeRows = filtered.map((t) => ({
      id: t.user.id,
      deriv_user_id: t.user.deriv_user_id,
      display_name: t.user.display_name,
      email: t.user.email,
      role: t.user.role,
      is_active: t.user.is_active !== false,
      needs_reconnect: t.user.needs_reconnect,
      accounts: t.user.accounts.map((a) => ({
        login_id: a.masked_login_id || a.login_id,
        account_type: a.account_type,
        currency: a.currency,
        needs_reconnect: a.needs_reconnect,
      })),
      source: t.source,
    }));
    const blob = new Blob([JSON.stringify(safeRows, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `trade-insight-traders-${new Date().toISOString().slice(0, 10)}.json`;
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
              <span className="rounded-full bg-[#8B5CF6]/15 px-2.5 py-0.5 font-mono-num text-[10px] font-bold uppercase text-[#8B5CF6]">
                Phase A5 · Trader Directory
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  liveConnected
                    ? "bg-[#16A34A]/15 text-[var(--ti-profit)]"
                    : "bg-[#F59E0B]/15 text-[var(--ti-warning)]"
                }`}
              >
                {liveConnected
                  ? "Live /api/v1/admin/users"
                  : "Adapter Directory Preview"}
              </span>
              {hasDraft && (
                <span className="rounded-full bg-[#F59E0B]/15 px-2.5 py-0.5 text-[10px] font-bold text-[var(--ti-warning)]">
                  Moderation Drafts Active
                </span>
              )}
            </div>
            <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              Traders &amp; Linked Deriv Accounts
            </h1>
            <p className="max-w-3xl text-xs text-[var(--ti-text-secondary)]">
              Inspect trader profiles, Real vs Demo <code>DerivAccount</code>s, and OAuth
              token reconnect health. Encrypted OAuth tokens are never returned or exposed in
              the Admin UI.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadDirectory()}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold hover:border-[var(--ti-border-strong)]"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-elevated)",
              }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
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
              onClick={handleExportUsersJson}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF5416] to-[#E11D48] px-3.5 py-2 text-xs font-extrabold text-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Safe JSON</span>
            </button>
          </div>
        </div>
      </section>

      {/* Summary KPI Row */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div
          className="rounded-2xl border p-4"
          style={{
            backgroundColor: "var(--ti-bg-surface)",
            borderColor: "var(--ti-border-subtle)",
            boxShadow: "var(--ti-shadow-card)",
          }}
        >
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-[var(--ti-text-muted)]">
            <span>Listed Traders</span>
            <Users className="h-4 w-4 text-[#8B5CF6]" />
          </div>
          <p className="mt-2 font-mono-num text-xl font-extrabold">{metrics.total}</p>
        </div>

        <div
          className="rounded-2xl border p-4"
          style={{
            backgroundColor: "var(--ti-bg-surface)",
            borderColor: "var(--ti-border-subtle)",
            boxShadow: "var(--ti-shadow-card)",
          }}
        >
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-[var(--ti-text-muted)]">
            <span>Real-Linked Traders</span>
            <ShieldCheck className="h-4 w-4 text-[#FF5416]" />
          </div>
          <p className="mt-2 font-mono-num text-xl font-extrabold">{metrics.realCount}</p>
        </div>

        <div
          className="rounded-2xl border p-4"
          style={{
            backgroundColor: "var(--ti-bg-surface)",
            borderColor: "var(--ti-border-subtle)",
            boxShadow: "var(--ti-shadow-card)",
          }}
        >
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-[var(--ti-text-muted)]">
            <span>Needs Reconnect</span>
            <AlertTriangle className="h-4 w-4 text-[#F59E0B]" />
          </div>
          <p className="mt-2 font-mono-num text-xl font-extrabold text-[var(--ti-warning)]">
            {metrics.reconnectCount}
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
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-[var(--ti-text-muted)]">
            <span>Suspended</span>
            <UserX className="h-4 w-4 text-[#DC2626]" />
          </div>
          <p className="mt-2 font-mono-num text-xl font-extrabold text-[var(--ti-danger)]">
            {metrics.suspendedCount}
          </p>
        </div>
      </section>

      {/* Filters & Table */}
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
            className="flex items-center gap-2 rounded-xl border px-3 py-2 lg:w-80"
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
              placeholder="Search name, email, CR/VRTC login_id..."
              className="w-full bg-transparent text-xs outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as "all" | "user" | "admin")}
              aria-label="Filter by role"
              className="rounded-xl border px-3 py-1.5 font-bold outline-none"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-elevated)",
              }}
            >
              <option value="all">All Roles</option>
              <option value="user">Trader (user)</option>
              <option value="admin">Admin (admin)</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "all" | "active" | "suspended")
              }
              aria-label="Filter by status"
              className="rounded-xl border px-3 py-1.5 font-bold outline-none"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-elevated)",
              }}
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>

            <select
              value={accountTypeFilter}
              onChange={(e) =>
                setAccountTypeFilter(e.target.value as "all" | "real" | "demo")
              }
              aria-label="Filter by Deriv account type"
              className="rounded-xl border px-3 py-1.5 font-bold outline-none"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-elevated)",
              }}
            >
              <option value="all">Real &amp; Demo</option>
              <option value="real">Real Accounts</option>
              <option value="demo">Demo Accounts</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] text-left text-xs">
            <thead>
              <tr
                className="border-b text-[10.5px] font-bold uppercase tracking-wider text-[var(--ti-text-muted)]"
                style={{ borderColor: "var(--ti-border-subtle)" }}
              >
                <th className="py-2.5 pr-3">Trader</th>
                <th className="py-2.5 px-3">Role</th>
                <th className="py-2.5 px-3">Linked Deriv Accounts</th>
                <th className="py-2.5 px-3">Token Health</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Source</th>
                <th className="py-2.5 pl-3 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--ti-border-subtle)" }}>
              {filtered.map(({ user, source }) => {
                const active = user.is_active !== false;
                return (
                  <tr key={user.id} className="hover:bg-[var(--ti-bg-elevated)]/60">
                    <td className="py-3 pr-3">
                      <div className="font-extrabold">
                        {user.display_name || user.deriv_user_id}
                      </div>
                      <div className="font-mono-num text-[10.5px] text-[var(--ti-text-muted)]">
                        #{user.id} &bull; {user.deriv_user_id}
                        {user.email ? ` · ${user.email}` : ""}
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                          user.role === "admin"
                            ? "bg-[#FF5416] text-white"
                            : "bg-[var(--ti-bg-elevated)] text-[var(--ti-text-secondary)]"
                        }`}
                      >
                        {user.role}
                      </span>
                    </td>

                    <td className="py-3 px-3">
                      <div className="flex flex-wrap gap-1.5">
                        {user.accounts.map((acc) => (
                          <span
                            key={acc.login_id}
                            className={`rounded-md border px-2 py-0.5 font-mono-num text-[10px] font-bold ${
                              acc.account_type === "real"
                                ? "border-[#FF5416]/40 bg-[#FF5416]/12 text-[#FF5416]"
                                : "border-[#16A34A]/35 bg-[#16A34A]/12 text-[var(--ti-profit)]"
                            }`}
                          >
                            {acc.masked_login_id || acc.login_id} ({acc.account_type})
                          </span>
                        ))}
                        {user.accounts.length === 0 && (
                          <span className="text-[var(--ti-text-muted)]">No accounts</span>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      {user.needs_reconnect ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F59E0B]/15 px-2 py-0.5 text-[10px] font-bold text-[var(--ti-warning)]">
                          <AlertTriangle className="h-3 w-3" />
                          Reconnect Needed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#16A34A]/15 px-2 py-0.5 text-[10px] font-bold text-[var(--ti-profit)]">
                          <CheckCircle2 className="h-3 w-3" />
                          Valid
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          active
                            ? "bg-[#16A34A]/15 text-[var(--ti-profit)]"
                            : "bg-[#DC2626]/15 text-[var(--ti-danger)]"
                        }`}
                      >
                        {active ? (
                          <UserCheck className="h-3 w-3" />
                        ) : (
                          <UserX className="h-3 w-3" />
                        )}
                        {active ? "Active" : "Suspended"}
                      </span>
                    </td>

                    <td className="py-3 px-3">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                          source === "live_session"
                            ? "bg-[#16A34A]/12 text-[var(--ti-profit)]"
                            : "bg-[var(--ti-bg-elevated)] text-[var(--ti-text-muted)]"
                        }`}
                      >
                        {source === "live_session" ? "Live API" : "Preview"}
                      </span>
                    </td>

                    <td className="py-3 pl-3 text-right">
                      <Link
                        href={`/users/${user.id}`}
                        className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition hover:border-[#FF5416] hover:text-[#FF5416]"
                        style={{
                          borderColor: "var(--ti-border-subtle)",
                          backgroundColor: "var(--ti-bg-elevated)",
                        }}
                      >
                        <span>Inspect 360°</span>
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                );
              })}

              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-[var(--ti-text-muted)]">
                    No traders match current search or filter criteria.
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
