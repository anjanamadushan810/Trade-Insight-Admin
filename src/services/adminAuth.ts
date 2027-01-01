import { AdminApiError, adminFetch } from "@/services/adminClient";
import { useAdminAuthStore } from "@/stores/adminAuthStore";
import type {
  AdminStatusResponse,
  AuthSessionDto,
  BackendHealth,
  PlatformBootstrapDto,
  UserProfileDto,
} from "@/types/admin";

/**
 * Verify that an issued JWT passes Trade-Insight-Backend `require_admin` RBAC guard
 * (`GET /api/v1/admin/status`) and belongs to an admin user (`GET /api/v1/auth/me`).
 */
export async function verifyAdminAccessToken(
  accessToken: string,
  refreshToken: string | null = null
): Promise<{ user: UserProfileDto; status: AdminStatusResponse }> {
  const cleanToken = accessToken.trim();
  if (!cleanToken) {
    throw new Error("Admin access token is required.");
  }

  const [status, user] = await Promise.all([
    adminFetch<AdminStatusResponse>(
      "/api/v1/admin/status",
      { tokenOverride: cleanToken },
      false
    ),
    adminFetch<UserProfileDto>(
      "/api/v1/auth/me",
      { tokenOverride: cleanToken },
      false
    ),
  ]);

  if (user.role !== "admin") {
    throw new Error("Access denied: account role is not 'admin'.");
  }

  useAdminAuthStore.getState().setAdminSession({
    accessToken: cleanToken,
    refreshToken: refreshToken?.trim() || null,
    user,
    adminSub: status.admin_sub,
  });

  return { user, status };
}

export async function revalidateCurrentAdminSession(): Promise<boolean> {
  const { accessToken, isPreviewMode, clearSession } = useAdminAuthStore.getState();
  if (isPreviewMode) return true;
  if (!accessToken) return false;

  try {
    const [status, user] = await Promise.all([
      adminFetch<AdminStatusResponse>("/api/v1/admin/status"),
      adminFetch<UserProfileDto>("/api/v1/auth/me"),
    ]);
    if (user.role !== "admin") {
      clearSession();
      return false;
    }
    useAdminAuthStore.getState().setAdminSession({
      accessToken: useAdminAuthStore.getState().accessToken ?? accessToken,
      refreshToken: useAdminAuthStore.getState().refreshToken,
      user,
      adminSub: status.admin_sub,
    });
    return true;
  } catch (err) {
    if (err instanceof AdminApiError && (err.status === 401 || err.status === 403)) {
      clearSession();
      return false;
    }
    return true;
  }
}

export async function logoutAdminSession(): Promise<void> {
  const { accessToken, isPreviewMode, clearSession } = useAdminAuthStore.getState();
  if (!isPreviewMode && accessToken) {
    try {
      await adminFetch<{ status: string }>("/api/v1/auth/logout", { method: "POST" }, false);
    } catch {
      // clear local session regardless
    }
  }
  if (typeof window !== "undefined") {
    try {
      for (const key of [
        "ti-admin-config-drafts-v1",
        "ti-admin-catalog-drafts-v1",
        "ti-admin-users-drafts-v1",
        "ti-admin-fleet-drafts-v1",
        "ti-admin-copy-drafts-v1",
      ]) {
        window.localStorage.removeItem(key);
      }
    } catch {
      // ignore storage cleanup errors
    }
  }
  clearSession();
}

export async function fetchBackendHealth(): Promise<BackendHealth> {
  const started = performance.now();
  const data = await adminFetch<BackendHealth>("/health", { skipAuth: true }, false);
  const latencyMs = Math.max(1, Math.round(performance.now() - started));
  return { ...data, latencyMs };
}

export async function fetchPublicBootstrap(): Promise<PlatformBootstrapDto> {
  return adminFetch<PlatformBootstrapDto>(
    "/api/v1/platform/bootstrap",
    { skipAuth: true },
    false
  );
}

export const DEV_SAMPLE_ADMIN_EMAIL = "admin@tradeinsight.local";
export const DEV_SAMPLE_ADMIN_PASSWORD = "Admin@TradeInsight2027";

export function isLocalPreviewAllowed(): boolean {
  if (typeof window === "undefined") {
    return process.env.NODE_ENV === "development";
  }
  const host = window.location.hostname;
  return (
    process.env.NODE_ENV === "development" ||
    host === "localhost" ||
    host === "127.0.0.1"
  );
}

export async function loginWithCredentials(
  email: string,
  password: string
): Promise<AuthSessionDto> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) {
    throw new Error("Admin email and password are required.");
  }

  const session = await adminFetch<AuthSessionDto>(
    "/api/v1/admin/auth/login",
    {
      method: "POST",
      skipAuth: true,
      body: JSON.stringify({ email: cleanEmail, password }),
    },
    false
  );

  if (session.user.role !== "admin") {
    throw new Error("Access denied: admin role required.");
  }

  useAdminAuthStore.getState().setAdminSession({
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    user: session.user,
    adminSub: String(session.user.id),
  });

  return session;
}

export function loginWithDevSampleCredentials(email: string, password: string): void {
  if (!isLocalPreviewAllowed()) {
    throw new Error(
      "Dev sample credentials are disabled outside local development. Use a backend-issued RBAC Admin JWT."
    );
  }
  if (
    email.trim().toLowerCase() !== DEV_SAMPLE_ADMIN_EMAIL.toLowerCase() ||
    password !== DEV_SAMPLE_ADMIN_PASSWORD
  ) {
    throw new Error("Invalid sample admin email or password.");
  }
  useAdminAuthStore.getState().setPreviewSession();
}

export function loginOfflinePreview(): void {
  if (!isLocalPreviewAllowed()) {
    throw new Error("Offline preview is disabled outside local development.");
  }
  useAdminAuthStore.getState().setPreviewSession();
}
