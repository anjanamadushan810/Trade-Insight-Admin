import { useAdminAuthStore } from "@/stores/adminAuthStore";
import type { AuthSessionDto } from "@/types/admin";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

export const TRADER_APP_URL =
  process.env.NEXT_PUBLIC_TRADER_URL || "http://127.0.0.1:3000";

export class AdminApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "AdminApiError";
    this.status = status;
  }
}

let refreshPromise: Promise<string | null> | null = null;

export async function refreshAdminToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;

  const { refreshToken, adminSub, setAdminSession, clearSession } =
    useAdminAuthStore.getState();
  if (!refreshToken) return null;

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      if (!res.ok) {
        clearSession();
        return null;
      }
      const data = (await res.json()) as AuthSessionDto;
      if (data.user.role !== "admin") {
        clearSession();
        return null;
      }
      setAdminSession({
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        user: data.user,
        adminSub,
      });
      return data.access_token;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function adminFetch<T>(
  path: string,
  options: RequestInit & { tokenOverride?: string | null; skipAuth?: boolean } = {},
  retryOn401 = true
): Promise<T> {
  const { tokenOverride, skipAuth, ...fetchOpts } = options;
  const storeToken = useAdminAuthStore.getState().accessToken;
  const token = tokenOverride !== undefined ? tokenOverride : storeToken;

  const headers = new Headers(fetchOpts.headers);
  if (!headers.has("Content-Type") && fetchOpts.body) {
    headers.set("Content-Type", "application/json");
  }
  if (!skipAuth && token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...fetchOpts,
    headers,
  });

  if (res.status === 401 && retryOn401 && !skipAuth && tokenOverride === undefined) {
    const rotated = await refreshAdminToken();
    if (rotated) {
      return adminFetch<T>(path, options, false);
    }
    useAdminAuthStore.getState().clearSession();
  }

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const errBody = (await res.json()) as { detail?: string };
      if (errBody.detail) detail = errBody.detail;
    } catch {
      // ignore non-json responses
    }
    throw new AdminApiError(detail, res.status);
  }

  return (await res.json()) as T;
}
