import { API_BASE_URL, adminFetch } from "@/services/adminClient";
import { fetchBackendHealth, fetchPublicBootstrap } from "@/services/adminAuth";
import { useAdminAuthStore } from "@/stores/adminAuthStore";
import type {
  BackendHealth,
  BotPresetDto,
  BotSessionDto,
  CopyStrategyDto,
  CopySubscriptionDto,
  DerivAppDto,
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
