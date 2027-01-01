import { API_BASE_URL, adminFetch } from "@/services/adminClient";
import { fetchBackendHealth, fetchPublicBootstrap } from "@/services/adminAuth";
import { useAdminAuthStore } from "@/stores/adminAuthStore";
import type {
  BackendHealth,
  BotCatalogItemDto,
  BotPresetDto,
  BotSessionDto,
  CopyStrategyDto,
  CopySubscriptionDto,
  DerivAppDto,
  DerivOAuthClientDto,
  PlatformAnnouncementDto,
  PlatformBootstrapDto,
  SignalDto,
  TradeLogDto,
} from "@/types/admin";

export interface BotStatsBucketDto {
  bot_slug: string;
  bot_name: string;
  account_login_id?: string | null;
  trades_count: number;
  wins_count: number;
  losses_count: number;
  win_rate: number;
  net_pnl: number;
}

export interface TradeSummaryDto {
  total_trades: number;
  wins: number;
  losses: number;
  win_rate: number;
  net_pnl: number;
  trades: TradeLogDto[];
}

export interface CommandCenterSnapshot {
  health: BackendHealth | null;
  bootstrap: PlatformBootstrapDto | null;
  signals: SignalDto[];
  strategies: CopyStrategyDto[];
  derivApps: DerivAppDto[];
  presets: BotPresetDto[];
  activeBots: BotSessionDto[];
  recentSessions: BotSessionDto[];
  tradeSummary: TradeSummaryDto | null;
  botStats: BotStatsBucketDto[];
  subscriptions: CopySubscriptionDto[];
  authenticatedTelemetry: boolean;
  fetchedAt: string;
}

export async function fetchLiveSignals(
  market?: string,
  windowSize = 100
): Promise<SignalDto[]> {
  const params = new URLSearchParams();
  params.set("window", String(windowSize));
  if (market && market !== "ALL") {
    params.set("market", market);
  }
  return adminFetch<SignalDto[]>(
    `/api/v1/signals/live?${params.toString()}`,
    { skipAuth: true },
    false
  );
}

export async function broadcastLiveSignals(
  minConfidence = 80
): Promise<{ broadcasted: number }> {
  return adminFetch<{ broadcasted: number }>(
    `/api/v1/signals/broadcast?min_confidence=${encodeURIComponent(String(minConfidence))}`,
    { method: "POST" }
  );
}

export async function fetchCommandCenterSnapshot(
  signalMarket?: string
): Promise<CommandCenterSnapshot> {
  const { accessToken, rbacVerified, isPreviewMode } = useAdminAuthStore.getState();
  const canQueryAuth = Boolean(accessToken && rbacVerified && !isPreviewMode);

  const [
    healthRes,
    bootstrapRes,
    signalsRes,
    strategiesRes,
    appsRes,
    presetsRes,
  ] = await Promise.allSettled([
    fetchBackendHealth(),
    fetchPublicBootstrap(),
    fetchLiveSignals(signalMarket),
    adminFetch<CopyStrategyDto[]>(
      "/api/v1/copy-trading/strategies",
      { skipAuth: true },
      false
    ),
    adminFetch<DerivAppDto[]>("/api/v1/deriv/apps", { skipAuth: true }, false),
    adminFetch<BotPresetDto[]>("/api/v1/store/presets", { skipAuth: true }, false),
  ]);

  let activeBots: BotSessionDto[] = [];
  let recentSessions: BotSessionDto[] = [];
  let tradeSummary: TradeSummaryDto | null = null;
  let botStats: BotStatsBucketDto[] = [];
  let subscriptions: CopySubscriptionDto[] = [];

  if (canQueryAuth) {
    const [activeRes, sessionsRes, tradesRes, statsRes, subsRes] =
      await Promise.allSettled([
        adminFetch<BotSessionDto[]>("/api/v1/bots/active-all"),
        adminFetch<BotSessionDto[]>("/api/v1/bots/sessions?limit=25"),
        adminFetch<TradeSummaryDto>("/api/v1/trades?limit=40"),
        adminFetch<{ buckets: BotStatsBucketDto[] }>("/api/v1/trades/summary-by-bot"),
        adminFetch<CopySubscriptionDto[]>("/api/v1/copy-trading/subscriptions"),
      ]);

    if (activeRes.status === "fulfilled") activeBots = activeRes.value;
    if (sessionsRes.status === "fulfilled") recentSessions = sessionsRes.value;
    if (tradesRes.status === "fulfilled") tradeSummary = tradesRes.value;
    if (statsRes.status === "fulfilled") botStats = statsRes.value.buckets ?? [];
    if (subsRes.status === "fulfilled") subscriptions = subsRes.value;
  }

  return {
    health: healthRes.status === "fulfilled" ? healthRes.value : null,
    bootstrap: bootstrapRes.status === "fulfilled" ? bootstrapRes.value : null,
    signals: signalsRes.status === "fulfilled" ? signalsRes.value : [],
    strategies: strategiesRes.status === "fulfilled" ? strategiesRes.value : [],
    derivApps: appsRes.status === "fulfilled" ? appsRes.value : [],
    presets: presetsRes.status === "fulfilled" ? presetsRes.value : [],
    activeBots,
    recentSessions,
    tradeSummary,
    botStats,
    subscriptions,
    authenticatedTelemetry: canQueryAuth,
    fetchedAt: new Date().toISOString(),
  };
}

export async function downloadAdminTradesCsv(): Promise<void> {
  const { accessToken, isPreviewMode } = useAdminAuthStore.getState();
  if (!accessToken || isPreviewMode) {
    throw new Error("Live RBAC Admin token required to export trade CSV from backend.");
  }

  const res = await fetch(`${API_BASE_URL}/api/v1/trades/export`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`Export failed (${res.status})`);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `trade-insight-admin-trades-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export interface PlatformGuardrailsDto {
  platform_name: string;
  maintenance_mode: boolean;
  default_stake: number;
  max_stake: number;
  default_take_profit: number;
  default_stop_loss: number;
  deriv_public_ws_url: string;
}

export interface PlatformConfigBundle {
  bootstrap: PlatformBootstrapDto | null;
  oauthClient: DerivOAuthClientDto | null;
  derivApps: DerivAppDto[];
  backendOnline: boolean;
}

export interface AdminConfigDraftState {
  guardrails?: Partial<PlatformGuardrailsDto>;
  derivApps?: DerivAppDto[];
  announcements?: PlatformAnnouncementDto[];
  updatedAt?: string;
}

const CONFIG_DRAFT_KEY = "ti-admin-config-drafts-v1";

export async function fetchPlatformConfigBundle(): Promise<PlatformConfigBundle> {
  const [bootRes, oauthRes, appsRes] = await Promise.allSettled([
    fetchPublicBootstrap(),
    adminFetch<DerivOAuthClientDto>("/api/v1/deriv/oauth/client", { skipAuth: true }, false),
    adminFetch<DerivAppDto[]>("/api/v1/deriv/apps", { skipAuth: true }, false),
  ]);

  return {
    bootstrap: bootRes.status === "fulfilled" ? bootRes.value : null,
    oauthClient: oauthRes.status === "fulfilled" ? oauthRes.value : null,
    derivApps: appsRes.status === "fulfilled" ? appsRes.value : [],
    backendOnline:
      bootRes.status === "fulfilled" ||
      oauthRes.status === "fulfilled" ||
      appsRes.status === "fulfilled",
  };
}

export function readAdminConfigDraft(): AdminConfigDraftState {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(CONFIG_DRAFT_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as AdminConfigDraftState;
  } catch {
    return {};
  }
}

export function writeAdminConfigDraft(patch: AdminConfigDraftState): AdminConfigDraftState {
  const next: AdminConfigDraftState = {
    ...readAdminConfigDraft(),
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(CONFIG_DRAFT_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota failures
    }
  }
  return next;
}

export function clearAdminConfigDraft(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(CONFIG_DRAFT_KEY);
  } catch {
    // ignore storage errors
  }
}

export interface CatalogCmsBundle {
  tools: BotCatalogItemDto[];
  presets: BotPresetDto[];
  backendOnline: boolean;
}

export interface AdminCatalogDraftState {
  tools?: BotCatalogItemDto[];
  presets?: BotPresetDto[];
  updatedAt?: string;
}

const CATALOG_DRAFT_KEY = "ti-admin-catalog-drafts-v1";

export async function fetchCatalogCmsBundle(): Promise<CatalogCmsBundle> {
  const [bootRes, presetsRes] = await Promise.allSettled([
    fetchPublicBootstrap(),
    adminFetch<BotPresetDto[]>("/api/v1/store/presets", { skipAuth: true }, false),
  ]);

  return {
    tools: bootRes.status === "fulfilled" ? bootRes.value.tools : [],
    presets: presetsRes.status === "fulfilled" ? presetsRes.value : [],
    backendOnline:
      bootRes.status === "fulfilled" || presetsRes.status === "fulfilled",
  };
}

export function readAdminCatalogDraft(): AdminCatalogDraftState {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(CATALOG_DRAFT_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as AdminCatalogDraftState;
  } catch {
    return {};
  }
}

export function writeAdminCatalogDraft(
  patch: AdminCatalogDraftState
): AdminCatalogDraftState {
  const next: AdminCatalogDraftState = {
    ...readAdminCatalogDraft(),
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(CATALOG_DRAFT_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }
  return next;
}

export function clearAdminCatalogDraft(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(CATALOG_DRAFT_KEY);
  } catch {
    // ignore storage errors
  }
}
