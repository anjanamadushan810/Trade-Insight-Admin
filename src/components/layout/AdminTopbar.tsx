"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ExternalLink,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { TRADER_APP_URL } from "@/services/adminClient";
import { logoutAdminSession } from "@/services/adminAuth";
import { useAdminAuthStore } from "@/stores/adminAuthStore";
import { useAdminUiStore } from "@/stores/adminUiStore";
import type { BackendHealth } from "@/types/admin";

interface AdminTopbarProps {
  health: BackendHealth | null;
  maintenanceMode: boolean;
  onRefreshHealth?: () => void;
  refreshing?: boolean;
}

export function AdminTopbar({
  health,
  maintenanceMode,
  onRefreshHealth,
  refreshing = false,
}: AdminTopbarProps) {
  const router = useRouter();
  const { theme, toggleTheme, setMobileMenuOpen } = useAdminUiStore();
  const { user, rbacVerified, isPreviewMode } = useAdminAuthStore();
  const [signingOut, setSigningOut] = useState(false);

  async function handleLogout() {
    setSigningOut(true);
    try {
      await logoutAdminSession();
      router.replace("/login");
    } finally {
      setSigningOut(false);
    }
  }

  const isHealthy = health?.status === "ok";

  return (
    <header
      className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b px-4 backdrop-blur-md lg:px-6"
      style={{
        backgroundColor: "var(--ti-bg-topbar)",
        borderColor: "var(--ti-border-subtle)",
      }}
    >
      {/* Left: Mobile drawer trigger + Live Backend Health Pill + Maintenance Indicator */}
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border lg:hidden"
          style={{
            borderColor: "var(--ti-border-subtle)",
            backgroundColor: "var(--ti-bg-surface)",
          }}
          aria-label="Open admin menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div
          className="inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs"
          style={{
            borderColor: isHealthy ? "rgba(22, 163, 74, 0.35)" : "rgba(220, 38, 38, 0.35)",
            backgroundColor: "var(--ti-bg-surface)",
          }}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              isHealthy ? "bg-[#16A34A] animate-pulse" : "bg-[#DC2626]"
            }`}
          />
          <Activity className="h-3.5 w-3.5 text-[var(--ti-accent-primary)]" />
          <span className="font-bold">
            {isHealthy ? "Backend Online" : "Backend Unreachable"}
          </span>
          {health && (
            <>
              <span className="hidden rounded bg-[var(--ti-bg-elevated)] px-1.5 py-0.5 font-mono-num text-[10px] font-bold uppercase text-[var(--ti-text-secondary)] sm:inline">
                {health.environment}
              </span>
              {health.latencyMs !== undefined && (
                <span className="hidden font-mono-num text-[10.5px] text-[var(--ti-text-muted)] md:inline">
                  {health.latencyMs}ms
                </span>
              )}
            </>
          )}
          {onRefreshHealth && (
            <button
              type="button"
              onClick={onRefreshHealth}
              className="ml-0.5 rounded p-0.5 text-[var(--ti-text-muted)] transition hover:text-[var(--ti-accent-primary)]"
              aria-label="Refresh backend health"
              title="Refresh backend telemetry"
            >
              <RefreshCw className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`} />
            </button>
          )}
        </div>

        {maintenanceMode && (
          <span className="hidden items-center gap-1.5 rounded-xl bg-[#DC2626] px-2.5 py-1 text-[11px] font-extrabold text-white sm:inline-flex">
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>MAINTENANCE ON</span>
          </span>
        )}
      </div>

      {/* Right: Mode Tag, Trader App Link, Theme Toggle, Sign Out */}
      <div className="flex items-center gap-2">
        {isPreviewMode ? (
          <span className="hidden rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/14 px-2.5 py-1.5 text-[11px] font-bold text-[#D97706] sm:inline-flex">
            UI Preview Mode
          </span>
        ) : rbacVerified ? (
          <span className="hidden items-center gap-1.5 rounded-xl border border-[#16A34A]/35 bg-[#16A34A]/12 px-2.5 py-1.5 text-[11px] font-bold text-[var(--ti-profit)] sm:inline-flex">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{user?.deriv_user_id ?? "Admin"}</span>
          </span>
        ) : null}

        <a
          href={TRADER_APP_URL}
          target="_blank"
          rel="noreferrer"
          className="hidden items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold text-[var(--ti-text-secondary)] transition hover:border-[var(--ti-border-strong)] hover:text-[var(--ti-text-primary)] md:inline-flex"
          style={{
            borderColor: "var(--ti-border-subtle)",
            backgroundColor: "var(--ti-bg-surface)",
          }}
        >
          <span>Trader App</span>
          <ExternalLink className="h-3 w-3" />
        </a>

        <button
          type="button"
          onClick={toggleTheme}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border transition hover:border-[var(--ti-border-strong)]"
          style={{
            borderColor: "var(--ti-border-subtle)",
            backgroundColor: "var(--ti-bg-surface)",
          }}
          aria-label="Toggle theme"
          title="Switch Dark / Light theme"
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4 text-[#FF6B35]" />
          ) : (
            <Moon className="h-4 w-4 text-[#EA4C1D]" />
          )}
        </button>

        <button
          type="button"
          disabled={signingOut}
          onClick={() => void handleLogout()}
          className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold text-[var(--ti-danger)] transition hover:bg-[var(--ti-danger-soft)] disabled:opacity-50"
          style={{
            borderColor: "rgba(220, 38, 38, 0.28)",
            backgroundColor: "var(--ti-bg-surface)",
          }}
        >
          <LogOut className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{signingOut ? "Signing out..." : "Sign Out"}</span>
        </button>
      </div>
    </header>
  );
}
