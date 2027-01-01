"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
} from "lucide-react";
import { AdminLogo } from "@/components/brand/AdminLogo";
import { API_BASE_URL } from "@/services/adminClient";
import {
  DEV_SAMPLE_ADMIN_EMAIL,
  DEV_SAMPLE_ADMIN_PASSWORD,
  fetchBackendHealth,
  isLocalPreviewAllowed,
  loginWithCredentials,
  loginWithDevSampleCredentials,
  verifyAdminAccessToken,
} from "@/services/adminAuth";
import { useAdminAuthStore } from "@/stores/adminAuthStore";
import { useAdminUiStore } from "@/stores/adminUiStore";
import type { BackendHealth } from "@/types/admin";

export default function AdminLoginPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useAdminUiStore();
  const { hydrated, accessToken, rbacVerified, isPreviewMode } = useAdminAuthStore();

  const [authTab, setAuthTab] = useState<"credentials" | "jwt">("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [tokenInput, setTokenInput] = useState("");
  const [refreshInput, setRefreshInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [health, setHealth] = useState<BackendHealth | null>(null);
  const [healthChecked, setHealthChecked] = useState(false);
  const [previewAllowed, setPreviewAllowed] = useState(false);

  useEffect(() => {
    const allowed = isLocalPreviewAllowed();
    setPreviewAllowed(allowed);
    fetchBackendHealth()
      .then((h) => setHealth(h))
      .catch(() => setHealth(null))
      .finally(() => setHealthChecked(true));
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (isPreviewMode || (accessToken && rbacVerified)) {
      router.replace("/");
    }
  }, [hydrated, accessToken, rbacVerified, isPreviewMode, router]);

  async function handleCredentialLogin(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await loginWithCredentials(email, password);
      router.replace("/");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to sign in with Admin Backend."
      );
    } finally {
      setBusy(false);
    }
  }

  function handleOfflinePreview() {
    setError(null);
    try {
      loginWithDevSampleCredentials(
        email.trim() || DEV_SAMPLE_ADMIN_EMAIL,
        password || DEV_SAMPLE_ADMIN_PASSWORD
      );
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid dev preview credentials.");
    }
  }

  function handleFillSample() {
    setEmail(DEV_SAMPLE_ADMIN_EMAIL);
    setPassword(DEV_SAMPLE_ADMIN_PASSWORD);
    setError(null);
  }

  async function handleJwtLogin(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await verifyAdminAccessToken(tokenInput, refreshInput || null);
      router.replace("/");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to verify admin token with backend."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center p-4 sm:p-6">
      <button
        type="button"
        onClick={toggleTheme}
        className="fixed right-5 top-5 inline-flex h-10 w-10 items-center justify-center rounded-xl border transition hover:border-[var(--ti-border-strong)]"
        style={{
          borderColor: "var(--ti-border-subtle)",
          backgroundColor: "var(--ti-bg-surface)",
        }}
        aria-label="Toggle theme"
      >
        {theme === "dark" ? (
          <Sun className="h-4 w-4 text-[#FF6B35]" />
        ) : (
          <Moon className="h-4 w-4 text-[#EA4C1D]" />
        )}
      </button>

      <div
        className="grid w-full max-w-4xl grid-cols-1 overflow-hidden rounded-3xl border lg:grid-cols-12"
        style={{
          backgroundColor: "var(--ti-bg-surface)",
          borderColor: "var(--ti-border-subtle)",
          boxShadow: "var(--ti-shadow-card)",
        }}
      >
        {/* Left: Obsidian Security Panel */}
        <div
          className="relative flex flex-col justify-between gap-6 p-6 text-white lg:col-span-5 lg:p-8"
          style={{
            background: "linear-gradient(155deg, #171015 0%, #241013 55%, #110b0e 100%)",
          }}
        >
          <div className="space-y-5">
            <AdminLogo />

            <div className="space-y-2 pt-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FF5416]/40 bg-[#FF5416]/15 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-[#FF7A45]">
                <ShieldCheck className="h-3.5 w-3.5" />
                RBAC Protected Control Plane
              </span>
              <h1 className="text-2xl font-extrabold leading-tight tracking-tight">
                Trade Insight Operations &amp; Risk Portal
              </h1>
              <p className="text-xs leading-relaxed text-slate-300">
                Isolated administrative surface connected to{" "}
                <code className="text-[#FF7A45]">Trade-Insight-Backend</code>. Use dev
                sample credentials on localhost or verify a backend-issued{" "}
                <code className="text-white">role=&quot;admin&quot;</code> JWT.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="flex items-center gap-1.5 text-slate-300">
                <Activity className="h-3.5 w-3.5 text-[#FF5416]" />
                Backend Connection
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                  !healthChecked
                    ? "bg-white/10 text-slate-300"
                    : health?.status === "ok"
                      ? "bg-[#16A34A] text-white"
                      : "bg-[#DC2626] text-white"
                }`}
              >
                {!healthChecked
                  ? "PROBING..."
                  : health?.status === "ok"
                    ? "ONLINE"
                    : "OFFLINE"}
              </span>
            </div>
            <div className="font-mono-num text-[11px] text-slate-300 break-all">
              {API_BASE_URL}
            </div>
            {health && (
              <div className="flex items-center justify-between text-[10.5px] text-slate-400">
                <span>Env: {health.environment}</span>
                <span>{health.latencyMs}ms</span>
              </div>
            )}
          </div>
        </div>

        {/* Right: Admin Sign-In Form */}
        <div className="flex flex-col justify-center gap-5 p-6 lg:col-span-7 lg:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-extrabold tracking-tight">
                Admin Sign-In
              </h2>
              <p className="mt-0.5 text-xs text-[var(--ti-text-secondary)]">
                Choose sample dev sign-in or live RBAC JWT verification.
              </p>
            </div>

            <div
              className="inline-flex rounded-xl border p-0.5 text-xs font-bold"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-elevated)",
              }}
              role="tablist"
            >
              <button
                type="button"
                role="tab"
                aria-selected={authTab === "credentials"}
                onClick={() => {
                  setAuthTab("credentials");
                  setError(null);
                }}
                className={`rounded-lg px-3 py-1.5 transition ${
                  authTab === "credentials"
                    ? "bg-[#FF5416] text-white"
                    : "text-[var(--ti-text-secondary)]"
                }`}
              >
                Email &amp; Password
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authTab === "jwt"}
                onClick={() => {
                  setAuthTab("jwt");
                  setError(null);
                }}
                className={`rounded-lg px-3 py-1.5 transition ${
                  authTab === "jwt"
                    ? "bg-[#FF5416] text-white"
                    : "text-[var(--ti-text-secondary)]"
                }`}
              >
                Bearer JWT
              </button>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-[#DC2626]/40 bg-[#DC2626]/12 p-3 text-xs text-[var(--ti-danger)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {authTab === "credentials" ? (
            <form onSubmit={(e) => void handleCredentialLogin(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-email"
                  className="block text-xs font-bold text-[var(--ti-text-secondary)]"
                >
                  Admin Email
                </label>
                <div
                  className="flex items-center gap-2 rounded-xl border px-3 py-2 focus-within:border-[#FF5416]"
                  style={{
                    borderColor: "var(--ti-border-subtle)",
                    backgroundColor: "var(--ti-bg-elevated)",
                  }}
                >
                  <Mail className="h-4 w-4 text-[var(--ti-text-muted)]" />
                  <input
                    id="admin-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@tradeinsight.local"
                    className="w-full bg-transparent text-xs outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="admin-password"
                  className="block text-xs font-bold text-[var(--ti-text-secondary)]"
                >
                  Password
                </label>
                <div
                  className="flex items-center gap-2 rounded-xl border px-3 py-2 focus-within:border-[#FF5416]"
                  style={{
                    borderColor: "var(--ti-border-subtle)",
                    backgroundColor: "var(--ti-bg-elevated)",
                  }}
                >
                  <Lock className="h-4 w-4 text-[var(--ti-text-muted)]" />
                  <input
                    id="admin-password"
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter admin password"
                    className="w-full bg-transparent text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="text-[var(--ti-text-muted)] hover:text-[var(--ti-text-primary)]"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF5416] to-[#E11D48] px-4 py-2.5 text-xs font-extrabold text-white shadow-[0_10px_24px_-6px_rgba(255,84,22,0.5)] transition hover:brightness-110 disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ArrowRight className="h-3.5 w-3.5" />
                )}
                <span>{busy ? "Authenticating Admin..." : "Sign In to Admin Portal"}</span>
              </button>

              {previewAllowed && (
                /* Sample Credentials Helper (Dev/Localhost Only) */
                <div
                  className="rounded-xl border p-3.5 space-y-2 text-xs"
                  style={{
                    borderColor: "rgba(245, 158, 11, 0.35)",
                    backgroundColor: "var(--ti-bg-elevated)",
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-extrabold text-[var(--ti-warning)]">
                      <Sparkles className="h-3.5 w-3.5" />
                      Dev Sample Admin (Localhost Only)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleFillSample}
                        className="rounded-lg bg-[#FF5416]/15 px-2.5 py-1 text-[11px] font-bold text-[#FF5416] hover:bg-[#FF5416]/25 transition"
                      >
                        Auto-Fill
                      </button>
                      {healthChecked && health?.status !== "ok" && (
                        <button
                          type="button"
                          onClick={handleOfflinePreview}
                          className="rounded-lg border border-amber-500/40 px-2.5 py-1 text-[11px] font-bold text-[var(--ti-warning)] hover:bg-amber-500/10 transition"
                        >
                          Offline Preview
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-1 font-mono-num text-[11px] sm:grid-cols-2">
                    <div>
                      <span className="text-[var(--ti-text-muted)]">Email: </span>
                      <span className="font-bold">{DEV_SAMPLE_ADMIN_EMAIL}</span>
                    </div>
                    <div>
                      <span className="text-[var(--ti-text-muted)]">Password: </span>
                      <span className="font-bold">{DEV_SAMPLE_ADMIN_PASSWORD}</span>
                    </div>
                  </div>
                </div>
              )}
            </form>
          ) : (
            <form onSubmit={(e) => void handleJwtLogin(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-access-token"
                  className="block text-xs font-bold text-[var(--ti-text-secondary)]"
                >
                  Admin Access Token (Bearer JWT)
                </label>
                <textarea
                  id="admin-access-token"
                  rows={3}
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                  className="w-full rounded-xl border px-3 py-2 font-mono-num text-xs outline-none transition focus:border-[#FF5416]"
                  style={{
                    borderColor: "var(--ti-border-subtle)",
                    backgroundColor: "var(--ti-bg-elevated)",
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="admin-refresh-token"
                  className="block text-xs font-bold text-[var(--ti-text-secondary)]"
                >
                  Refresh Token (Optional — enables auto-rotation)
                </label>
                <input
                  id="admin-refresh-token"
                  type="password"
                  value={refreshInput}
                  onChange={(e) => setRefreshInput(e.target.value)}
                  placeholder="Optional refresh JWT"
                  className="w-full rounded-xl border px-3 py-2 font-mono-num text-xs outline-none transition focus:border-[#FF5416]"
                  style={{
                    borderColor: "var(--ti-border-subtle)",
                    backgroundColor: "var(--ti-bg-elevated)",
                  }}
                />
              </div>

              <button
                type="submit"
                disabled={busy || !tokenInput.trim()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF5416] to-[#E11D48] px-4 py-2.5 text-xs font-extrabold text-white shadow-[0_10px_24px_-6px_rgba(255,84,22,0.5)] transition hover:brightness-110 disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <KeyRound className="h-4 w-4" />
                )}
                <span>
                  {busy ? "Verifying RBAC Claim..." : "Verify & Enter Control Plane"}
                </span>
                {!busy && <ArrowRight className="h-3.5 w-3.5" />}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
