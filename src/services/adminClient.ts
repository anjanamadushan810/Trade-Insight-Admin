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

export function extractFastApiErrorDetail(rawBody: unknown, status: number): string {
  if (rawBody && typeof rawBody === "object" && "detail" in rawBody) {
    const detail = (rawBody as { detail: unknown }).detail;
    if (typeof detail === "string" && detail.trim()) {
      return detail;
    }
    if (Array.isArray(detail) && detail.length > 0) {
      const parts = detail
        .map((item) => {
          if (typeof item === "string") return item;
          if (item && typeof item === "object") {
            const loc = Array.isArray((item as { loc?: unknown }).loc)
              ? ((item as { loc: unknown[] }).loc)
                  .filter((x) => x !== "body")
                  .join(".")
              : "";
            const msg = String((item as { msg?: unknown }).msg ?? "Invalid value");
            return loc ? `${loc}: ${msg}` : msg;
          }
          return String(item);
        })
        .filter(Boolean);
      if (parts.length > 0) return parts.join(" | ");
    }
    if (detail && typeof detail === "object") {
      return JSON.stringify(detail);
    }
  }
  return `Request failed (${status})`;
}

let refreshPromise: Promise<{ token: string | null; authRejected: boolean }> | null = null;

export async function refreshAdminToken(): Promise<string | null> {
  const res = await refreshAdminTokenDetailed();
  return res.token;
}

async function refreshAdminTokenDetailed(): Promise<{
  token: string | null;
  authRejected: boolean;
}> {
  if (refreshPromise) return refreshPromise;

  const { refreshToken, adminSub, setAdminSession, clearSession } =
    useAdminAuthStore.getState();
  if (!refreshToken) {
    return { token: null, authRejected: true };
  }

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      if (!res.ok) {
        const rejected = res.status === 401 || res.status === 403;
        if (rejected) {
          clearSession();
        }
        return { token: null, authRejected: rejected };
      }
      const data = (await res.json()) as AuthSessionDto;
      if (data.user.role !== "admin") {
        clearSession();
        return { token: null, authRejected: true };
      }
      setAdminSession({
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        user: data.user,
        adminSub,
      });
      return { token: data.access_token, authRejected: false };
    } catch {
      return { token: null, authRejected: false };
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function executeAuthorizedFetch(
  path: string,
  options: RequestInit & { tokenOverride?: string | null; skipAuth?: boolean } = {},
  retryOn401 = true
): Promise<Response> {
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
    const refreshed = await refreshAdminTokenDetailed();
    if (refreshed.token) {
      return executeAuthorizedFetch(path, options, false);
    }
    if (refreshed.authRejected) {
      useAdminAuthStore.getState().clearSession();
    }
  }

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const errBody = (await res.json()) as unknown;
      detail = extractFastApiErrorDetail(errBody, res.status);
    } catch {
      // ignore non-json error responses
    }
    throw new AdminApiError(detail, res.status);
  }

  return res;
}

export async function adminFetch<T>(
  path: string,
  options: RequestInit & { tokenOverride?: string | null; skipAuth?: boolean } = {},
  retryOn401 = true
): Promise<T> {
  const res = await executeAuthorizedFetch(path, options, retryOn401);
  if (res.status === 204) {
    return undefined as T;
  }
  const text = await res.text();
  if (!text.trim()) {
    return undefined as T;
  }
  return JSON.parse(text) as T;
}

export async function adminFetchBlob(
  path: string,
  options: RequestInit & { tokenOverride?: string | null; skipAuth?: boolean } = {}
): Promise<Blob> {
  const res = await executeAuthorizedFetch(path, options, true);
  return res.blob();
}
