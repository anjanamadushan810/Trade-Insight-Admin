"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, ShieldAlert } from "lucide-react";
import { AdminSidebar } from "@/components/layout/AdminSidebar";
import { AdminTopbar } from "@/components/layout/AdminTopbar";
import {
  fetchBackendHealth,
  fetchPublicBootstrap,
  revalidateCurrentAdminSession,
} from "@/services/adminAuth";
import { useAdminAuthStore } from "@/stores/adminAuthStore";
import type { BackendHealth, PlatformBootstrapDto } from "@/types/admin";

export interface AdminShellContext {
  health: BackendHealth | null;
  bootstrap: PlatformBootstrapDto | null;
  refreshTelemetry: () => Promise<void>;
}

export function AdminShell({
  children,
}: {
  children: (ctx: AdminShellContext) => React.ReactNode;
}) {
  const router = useRouter();
  const { hydrated, user, accessToken, rbacVerified, isPreviewMode } =
    useAdminAuthStore();

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [health, setHealth] = useState<BackendHealth | null>(null);
  const [bootstrap, setBootstrap] = useState<PlatformBootstrapDto | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const refreshTelemetry = useCallback(async () => {
    setRefreshing(true);
    try {
      const [hRes, bRes] = await Promise.allSettled([
        fetchBackendHealth(),
        fetchPublicBootstrap(),
      ]);
      setHealth(hRes.status === "fulfilled" ? hRes.value : null);
      setBootstrap(bRes.status === "fulfilled" ? bRes.value : null);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;

    let cancelled = false;
    async function checkAccess() {
      if (!isPreviewMode && (!accessToken || !rbacVerified)) {
        router.replace("/login");
        return;
      }

      if (!isPreviewMode) {
        const valid = await revalidateCurrentAdminSession();
        if (!valid && !cancelled) {
          router.replace("/login");
          return;
        }
      }

      if (!cancelled) {
        setCheckingAuth(false);
        void refreshTelemetry();
      }
    }

    void checkAccess();
    return () => {
      cancelled = true;
    };
  }, [hydrated, accessToken, rbacVerified, isPreviewMode, router, refreshTelemetry]);

  if (!hydrated || checkingAuth) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6">
        <Loader2 className="h-7 w-7 animate-spin text-[#FF5416]" />
        <p className="text-xs font-semibold text-[var(--ti-text-secondary)]">
          Verifying Trade Insight Admin RBAC session...
        </p>
      </div>
    );
  }

  if (user && user.role !== "admin") {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div
          className="max-w-md rounded-2xl border p-6 text-center space-y-3"
          style={{
            backgroundColor: "var(--ti-bg-surface)",
            borderColor: "rgba(220, 38, 38, 0.35)",
          }}
        >
          <ShieldAlert className="mx-auto h-10 w-10 text-[var(--ti-danger)]" />
          <h1 className="text-lg font-extrabold">403 · Admin Role Required</h1>
          <p className="text-xs text-[var(--ti-text-secondary)]">
            Your signed-in account does not hold the <code>admin</code> role enforced by
            the backend control guard.
          </p>
          <button
            type="button"
            onClick={() => router.replace("/login")}
            className="rounded-xl bg-[#FF5416] px-4 py-2 text-xs font-bold text-white"
          >
            Return to Admin Sign-In
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full">
      <AdminSidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <AdminTopbar
          health={health}
          maintenanceMode={Boolean(bootstrap?.maintenance_mode)}
          onRefreshHealth={() => void refreshTelemetry()}
          refreshing={refreshing}
        />

        <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-6 p-4 sm:p-6">
          {isPreviewMode && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/12 px-4 py-2.5 text-xs text-[var(--ti-warning)]">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  <strong>Local UI Preview Mode:</strong> Read-only public endpoints (
                  <code>/health</code>, <code>/platform/bootstrap</code>) fetch live when
                  backend is running; RBAC-protected admin calls require a verified{" "}
                  <code>role=&quot;admin&quot;</code> JWT.
                </span>
              </div>
            </div>
          )}

          {children({ health, bootstrap, refreshTelemetry })}

          <footer
            className="mt-8 border-t pt-5 text-xs text-[var(--ti-text-muted)] flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
            style={{ borderColor: "var(--ti-border-subtle)" }}
          >
            <span>
              Trade Insight Admin Control Plane &bull; Port 3001 &bull; RBAC Isolated
            </span>
            <span className="font-mono-num">
              API: {health?.service ?? "trade-insight-backend"} ({health?.environment ?? "offline"})
            </span>
          </footer>
        </main>
      </div>
    </div>
  );
}
