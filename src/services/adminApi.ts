import { adminFetch, adminFetchBlob } from "@/services/adminClient";
import { fetchBackendHealth, fetchPublicBootstrap } from "@/services/adminAuth";
import { useAdminAuthStore } from "@/stores/adminAuthStore";
import type {
  AdminAuditLogsListDto,
  AdminKillSwitchOutDto,
  AdminOverviewDto,
  AdminTradesListDto,
  AdminUser360Dto,
  AdminUsersListDto,
  AdminUserSummaryDto,
  AuditLogDto,
  BackendHealth,
  BotCatalogItemDto,
  BotPresetDto,
  BotSessionDto,
  CopyStrategyDto,
  CopySubscriptionDto,
  DerivAccountDto,
  DerivAppDto,
  DerivOAuthClientDto,
  PlatformAnnouncementDto,
  PlatformBootstrapDto,
  SignalDto,
  TradeLogDto,
  UserProfileDto,
} from "@/types/admin";

function canQueryLiveAdmin(): boolean {
  const { accessToken, rbacVerified, isPreviewMode } = useAdminAuthStore.getState();
  return Boolean(accessToken && rbacVerified && !isPreviewMode);
}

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
  overview: AdminOverviewDto | null;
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
  minConfidence = 80,
  market?: string,
  windowSize = 100
): Promise<{ broadcasted: number; recipients?: number }> {
  const qs = new URLSearchParams();
  qs.set("min_confidence", String(minConfidence));
  qs.set("window", String(windowSize));
  if (market && market !== "ALL") {
    qs.set("market", market);
  }
  return adminFetch<{ broadcasted: number; recipients?: number }>(
    `/api/v1/admin/signals/broadcast?${qs.toString()}`,
    { method: "POST" }
  );
}

export async function fetchCommandCenterSnapshot(
  signalMarket?: string
): Promise<CommandCenterSnapshot> {
  const canQueryAuth = canQueryLiveAdmin();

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

  let overview: AdminOverviewDto | null = null;
  let activeBots: BotSessionDto[] = [];
  let recentSessions: BotSessionDto[] = [];
  let tradeSummary: TradeSummaryDto | null = null;
  let botStats: BotStatsBucketDto[] = [];
  let subscriptions: CopySubscriptionDto[] = [];
  let adminApps = appsRes.status === "fulfilled" ? appsRes.value : [];
  let adminStrats = strategiesRes.status === "fulfilled" ? strategiesRes.value : [];
  let adminPresets = presetsRes.status === "fulfilled" ? presetsRes.value : [];

  if (canQueryAuth) {
    const [ovRes, sessionsRes, tradesRes, subsRes, liveAppsRes, liveStratsRes, livePresetsRes] =
      await Promise.allSettled([
        adminFetch<AdminOverviewDto>("/api/v1/admin/overview"),
        adminFetch<BotSessionDto[]>("/api/v1/admin/bots/sessions?limit=30"),
        adminFetch<AdminTradesListDto>("/api/v1/admin/trades?limit=40"),
        adminFetch<CopySubscriptionDto[]>("/api/v1/admin/copy-subscriptions"),
        adminFetch<DerivAppDto[]>("/api/v1/admin/deriv-apps"),
        adminFetch<CopyStrategyDto[]>("/api/v1/admin/copy-strategies"),
        adminFetch<BotPresetDto[]>("/api/v1/admin/presets"),
      ]);

    if (ovRes.status === "fulfilled") {
      overview = ovRes.value;
      botStats = ovRes.value.bot_metrics.map((m) => ({
        bot_slug: m.bot_slug,
        bot_name: m.bot_name,
        trades_count: m.trades_count,
        wins_count: m.wins_count,
        losses_count: m.losses_count,
        win_rate: m.win_rate,
        net_pnl: m.net_pnl,
      }));
    }
    if (sessionsRes.status === "fulfilled") {
      recentSessions = sessionsRes.value;
      activeBots = sessionsRes.value.filter(
        (s) => s.status === "running" || s.status === "paused"
      );
    }
    if (tradesRes.status === "fulfilled") {
      const tr = tradesRes.value;
      const total = overview ? overview.total_trades : tr.total;
      const wins = overview
        ? overview.won_trades
        : tr.items.filter((i) => i.status === "won").length;
      const losses = tr.items.filter((i) => i.status === "lost").length;
      tradeSummary = {
        total_trades: total,
        wins,
        losses: overview ? Math.max(0, total - wins) : losses,
        win_rate: total > 0 ? Math.round((wins / total) * 1000) / 10 : 0,
        net_pnl: overview ? overview.platform_net_pnl : tr.net_pnl,
        trades: tr.items,
      };
    } else if (overview) {
      tradeSummary = {
        total_trades: overview.total_trades,
        wins: overview.won_trades,
        losses: Math.max(0, overview.total_trades - overview.won_trades),
        win_rate:
          overview.total_trades > 0
            ? Math.round((overview.won_trades / overview.total_trades) * 1000) / 10
            : 0,
        net_pnl: overview.platform_net_pnl,
        trades: [],
      };
    }
    if (subsRes.status === "fulfilled") subscriptions = subsRes.value;
    if (liveAppsRes.status === "fulfilled") adminApps = liveAppsRes.value;
    if (liveStratsRes.status === "fulfilled") adminStrats = liveStratsRes.value;
    if (livePresetsRes.status === "fulfilled") adminPresets = livePresetsRes.value;
  }

  return {
    health: healthRes.status === "fulfilled" ? healthRes.value : null,
    bootstrap: bootstrapRes.status === "fulfilled" ? bootstrapRes.value : null,
    overview,
    signals: signalsRes.status === "fulfilled" ? signalsRes.value : [],
    strategies: adminStrats,
    derivApps: adminApps,
    presets: adminPresets,
    activeBots,
    recentSessions,
    tradeSummary,
    botStats,
    subscriptions,
    authenticatedTelemetry: canQueryAuth,
    fetchedAt: new Date().toISOString(),
  };
}

export async function downloadAdminTradesCsv(filters?: {
  bot_slug?: string;
  market?: string;
  status?: string;
  high_risk_only?: boolean;
}): Promise<void> {
  if (!canQueryLiveAdmin()) {
    throw new Error("Live RBAC Admin token required to export trade CSV from backend.");
  }

  const qs = new URLSearchParams();
  if (filters?.bot_slug && filters.bot_slug !== "all") qs.set("bot_slug", filters.bot_slug);
  if (filters?.market && filters.market !== "all") qs.set("market", filters.market);
  if (filters?.status && filters.status !== "all") qs.set("status", filters.status);
  if (filters?.high_risk_only) qs.set("high_risk_only", "true");

  const queryStr = qs.toString();
  const blob = await adminFetchBlob(
    `/api/v1/admin/trades/export${queryStr ? `?${queryStr}` : ""}`
  );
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
  announcements: PlatformAnnouncementDto[];
  backendOnline: boolean;
  liveAdminConnected: boolean;
}

export interface AdminConfigDraftState {
  guardrails?: Partial<PlatformGuardrailsDto>;
  derivApps?: DerivAppDto[];
  announcements?: PlatformAnnouncementDto[];
  updatedAt?: string;
}

const CONFIG_DRAFT_KEY = "ti-admin-config-drafts-v1";

export async function fetchPlatformConfigBundle(): Promise<PlatformConfigBundle> {
  const liveAdmin = canQueryLiveAdmin();
  const [bootRes, oauthRes, appsRes, adminAppsRes, adminAnnsRes] = await Promise.allSettled([
    fetchPublicBootstrap(),
    adminFetch<DerivOAuthClientDto>("/api/v1/deriv/oauth/client", { skipAuth: true }, false),
    adminFetch<DerivAppDto[]>("/api/v1/deriv/apps", { skipAuth: true }, false),
    liveAdmin ? adminFetch<DerivAppDto[]>("/api/v1/admin/deriv-apps") : Promise.reject("preview"),
    liveAdmin
      ? adminFetch<PlatformAnnouncementDto[]>("/api/v1/admin/announcements")
      : Promise.reject("preview"),
  ]);

  const bootVal = bootRes.status === "fulfilled" ? bootRes.value : null;
  const derivApps =
    adminAppsRes.status === "fulfilled"
      ? adminAppsRes.value
      : appsRes.status === "fulfilled"
        ? appsRes.value
        : [];
  const announcements =
    adminAnnsRes.status === "fulfilled"
      ? adminAnnsRes.value
      : bootVal?.announcements ?? [];

  return {
    bootstrap: bootVal,
    oauthClient: oauthRes.status === "fulfilled" ? oauthRes.value : null,
    derivApps,
    announcements,
    backendOnline:
      bootRes.status === "fulfilled" ||
      oauthRes.status === "fulfilled" ||
      appsRes.status === "fulfilled",
    liveAdminConnected:
      liveAdmin &&
      adminAppsRes.status === "fulfilled" &&
      adminAnnsRes.status === "fulfilled",
  };
}

export async function saveAdminGuardrails(payload: {
  platform_name: string;
  default_stake: number;
  max_stake: number;
  default_take_profit: number;
  default_stop_loss: number;
}): Promise<PlatformGuardrailsDto> {
  return adminFetch<PlatformGuardrailsDto>("/api/v1/admin/guardrails", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function toggleAdminMaintenance(
  enabled: boolean,
  reason: string
): Promise<{ maintenance_mode: boolean; status: string }> {
  return adminFetch<{ maintenance_mode: boolean; status: string }>(
    "/api/v1/admin/maintenance",
    {
      method: "POST",
      body: JSON.stringify({ enabled, confirm_phrase: "MAINTENANCE", reason }),
    }
  );
}

export async function createAdminAnnouncement(payload: {
  title: string;
  summary: string;
  tag: string;
  target_route: string;
  is_active: boolean;
}): Promise<PlatformAnnouncementDto> {
  return adminFetch<PlatformAnnouncementDto>("/api/v1/admin/announcements", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateAdminAnnouncement(
  id: number,
  payload: Partial<{
    title: string;
    summary: string;
    tag: string;
    target_route: string;
    is_active: boolean;
  }>
): Promise<PlatformAnnouncementDto> {
  return adminFetch<PlatformAnnouncementDto>(`/api/v1/admin/announcements/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteAdminAnnouncement(id: number): Promise<void> {
  await adminFetch<Record<string, unknown>>(`/api/v1/admin/announcements/${id}`, {
    method: "DELETE",
  });
}

export async function createAdminDerivApp(payload: {
  app_key: string;
  name: string;
  app_id: string;
  client_id: string;
  client_secret?: string;
  redirect_uri: string;
  scopes: string;
  is_default: boolean;
  is_active: boolean;
}): Promise<DerivAppDto> {
  return adminFetch<DerivAppDto>("/api/v1/admin/deriv-apps", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateAdminDerivApp(
  appKey: string,
  payload: Partial<{
    name: string;
    app_id: string;
    client_id: string;
    client_secret: string;
    redirect_uri: string;
    scopes: string;
    is_default: boolean;
    is_active: boolean;
  }>
): Promise<DerivAppDto> {
  return adminFetch<DerivAppDto>(
    `/api/v1/admin/deriv-apps/${encodeURIComponent(appKey)}`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    }
  );
}

export async function deleteAdminDerivApp(appKey: string): Promise<void> {
  await adminFetch<Record<string, unknown>>(
    `/api/v1/admin/deriv-apps/${encodeURIComponent(appKey)}`,
    { method: "DELETE" }
  );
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
  liveAdminConnected: boolean;
}

export interface AdminCatalogDraftState {
  tools?: BotCatalogItemDto[];
  presets?: BotPresetDto[];
  updatedAt?: string;
}

const CATALOG_DRAFT_KEY = "ti-admin-catalog-drafts-v1";

export async function fetchCatalogCmsBundle(): Promise<CatalogCmsBundle> {
  const liveAdmin = canQueryLiveAdmin();
  if (liveAdmin) {
    const [catRes, presetsRes] = await Promise.allSettled([
      adminFetch<BotCatalogItemDto[]>("/api/v1/admin/catalog"),
      adminFetch<BotPresetDto[]>("/api/v1/admin/presets"),
    ]);
    if (catRes.status === "fulfilled" || presetsRes.status === "fulfilled") {
      return {
        tools: catRes.status === "fulfilled" ? catRes.value : [],
        presets: presetsRes.status === "fulfilled" ? presetsRes.value : [],
        backendOnline: true,
        liveAdminConnected: true,
      };
    }
  }

  const [bootRes, presetsRes] = await Promise.allSettled([
    fetchPublicBootstrap(),
    adminFetch<BotPresetDto[]>("/api/v1/store/presets", { skipAuth: true }, false),
  ]);

  return {
    tools: bootRes.status === "fulfilled" ? bootRes.value.tools : [],
    presets: presetsRes.status === "fulfilled" ? presetsRes.value : [],
    backendOnline:
      bootRes.status === "fulfilled" || presetsRes.status === "fulfilled",
    liveAdminConnected: false,
  };
}

export async function updateAdminCatalogBot(
  slug: string,
  payload: Partial<{
    name: string;
    tagline: string;
    badge: string | null;
    risk_level: string;
    sort_order: number;
    is_enabled: boolean;
  }>
): Promise<BotCatalogItemDto> {
  return adminFetch<BotCatalogItemDto>(
    `/api/v1/admin/catalog/${encodeURIComponent(slug)}`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    }
  );
}

export async function reorderAdminCatalogBots(
  slugs: string[]
): Promise<BotCatalogItemDto[]> {
  return adminFetch<BotCatalogItemDto[]>("/api/v1/admin/catalog/reorder", {
    method: "POST",
    body: JSON.stringify({ slugs }),
  });
}

export async function createAdminPreset(
  payload: BotPresetDto & { is_active?: boolean }
): Promise<BotPresetDto> {
  return adminFetch<BotPresetDto>("/api/v1/admin/presets", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateAdminPreset(
  slug: string,
  payload: Partial<BotPresetDto & { is_active: boolean }>
): Promise<BotPresetDto> {
  return adminFetch<BotPresetDto>(
    `/api/v1/admin/presets/${encodeURIComponent(slug)}`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    }
  );
}

export async function deleteAdminPreset(slug: string): Promise<void> {
  await adminFetch<{ status: string; slug: string }>(
    `/api/v1/admin/presets/${encodeURIComponent(slug)}`,
    { method: "DELETE" }
  );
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

export interface TraderDirectoryEntry {
  user: UserProfileDto;
  source: "live_session" | "adapter_preview";
  sessions: BotSessionDto[];
  trades: TradeLogDto[];
  subscriptions: CopySubscriptionDto[];
  auditLogs: AuditLogDto[];
}

export interface AdminUsersDraftState {
  overridesByUserId?: Record<
    number,
    {
      role?: "user" | "admin";
      is_active?: boolean;
      accountReconnect?: Record<string, boolean>;
      sandboxBalances?: Record<string, number>;
      auditEntries?: AuditLogDto[];
    }
  >;
  updatedAt?: string;
}

const USERS_DRAFT_KEY = "ti-admin-users-drafts-v1";

const PREVIEW_TRADERS: TraderDirectoryEntry[] = [
  {
    user: {
      id: 101,
      deriv_user_id: "CR4489201",
      email: "kasun.trader@example.com",
      display_name: "Kasun Perera",
      role: "user",
      is_active: true,
      created_at: "2026-11-12T08:15:00Z",
      last_login_at: "2027-01-01T06:40:00Z",
      needs_reconnect: false,
      active_account: {
        login_id: "CR9021844",
        account_type: "real",
        currency: "USD",
        is_active: true,
        needs_reconnect: false,
        token_expires_at: "2027-01-01T07:40:00Z",
      },
      accounts: [
        {
          login_id: "CR9021844",
          account_type: "real",
          currency: "USD",
          is_active: true,
          needs_reconnect: false,
          token_expires_at: "2027-01-01T07:40:00Z",
        },
        {
          login_id: "VRTC9021844",
          account_type: "demo",
          currency: "USD",
          is_active: false,
          needs_reconnect: false,
          sandbox_balance: 9840.5,
        },
      ],
    },
    source: "adapter_preview",
    sessions: [
      {
        id: 501,
        user_id: 101,
        account_login_id: "CR9021844",
        bot_slug: "digit-pulse",
        mode: "server",
        market: "1HZ100V",
        status: "running",
        stake: 2.0,
        current_stake: 2.0,
        step: 0,
        cum_loss: 0,
        take_profit: 25,
        stop_loss: 30,
        net_pnl: 14.2,
        trades_count: 11,
        wins_count: 10,
        started_at: "2027-01-01T06:10:00Z",
        config: { contract_type: "DIGITDIFF", strategy: "martingale" },
      },
    ],
    trades: [
      {
        id: 9001,
        session_id: 501,
        user_id: 101,
        bot_slug: "digit-pulse",
        bot_name: "Digit Pulse",
        account_login_id: "CR9021844",
        deriv_contract_id: "2681904412",
        market: "1HZ100V",
        contract_type: "DIGITDIFF",
        barrier: "4",
        duration: 1,
        duration_unit: "t",
        buy_price: 2.0,
        payout: 2.18,
        profit: 0.18,
        status: "won",
        executed_at: "2027-01-01T06:35:00Z",
      },
    ],
    subscriptions: [
      {
        id: 301,
        user_id: 101,
        strategy_id: 1,
        strategy_name: "V100 Cold Differs Shield",
        account_login_id: "CR9021844",
        stake_override: 1.5,
        take_profit: 20,
        stop_loss: 15,
        status: "active",
        net_pnl: 8.4,
      },
    ],
    auditLogs: [
      {
        id: 7001,
        user_id: 101,
        action: "bot_start",
        resource_type: "bot_session",
        resource_id: "501",
        account_login_id: "CR9021844",
        ip_address: "192.0.2.14",
        detail_json: JSON.stringify({ bot_slug: "digit-pulse", confirm_real: true }),
        created_at: "2027-01-01T06:10:00Z",
      },
    ],
  },
  {
    user: {
      id: 102,
      deriv_user_id: "VR7710293",
      email: "nimali.fx@example.com",
      display_name: "Nimali Jayawardena",
      role: "user",
      is_active: true,
      created_at: "2026-12-03T11:20:00Z",
      last_login_at: "2027-01-01T05:15:00Z",
      needs_reconnect: true,
      active_account: {
        login_id: "VRTC7710293",
        account_type: "demo",
        currency: "USD",
        is_active: true,
        needs_reconnect: true,
        sandbox_balance: 10420.0,
      },
      accounts: [
        {
          login_id: "VRTC7710293",
          account_type: "demo",
          currency: "USD",
          is_active: true,
          needs_reconnect: true,
          sandbox_balance: 10420.0,
        },
      ],
    },
    source: "adapter_preview",
    sessions: [],
    trades: [
      {
        id: 9002,
        user_id: 102,
        bot_slug: "growth-engine",
        bot_name: "Growth Engine",
        account_login_id: "VRTC7710293",
        deriv_contract_id: "SANDBOX-ACCU-8812",
        market: "1HZ100V",
        contract_type: "ACCU",
        duration: 1,
        duration_unit: "t",
        buy_price: 10.0,
        payout: 12.6,
        profit: 2.6,
        status: "won",
        executed_at: "2027-01-01T05:12:00Z",
      },
    ],
    subscriptions: [
      {
        id: 302,
        user_id: 102,
        strategy_id: 2,
        strategy_name: "Accumulator 2% Compounder",
        account_login_id: "VRTC7710293",
        stake_override: 2.0,
        take_profit: 15,
        stop_loss: 10,
        status: "paused_tp",
        net_pnl: 15.2,
      },
    ],
    auditLogs: [
      {
        id: 7002,
        user_id: 102,
        action: "oauth_reconnect_flagged",
        resource_type: "deriv_account",
        resource_id: "VRTC7710293",
        account_login_id: "VRTC7710293",
        ip_address: "198.51.100.8",
        detail_json: JSON.stringify({ reason: "Deriv token expired" }),
        created_at: "2027-01-01T05:14:00Z",
      },
    ],
  },
  {
    user: {
      id: 103,
      deriv_user_id: "CR5501928",
      email: "rohan.quant@example.com",
      display_name: "Rohan Silva",
      role: "user",
      is_active: false,
      created_at: "2026-10-21T16:00:00Z",
      last_login_at: "2026-12-29T19:45:00Z",
      needs_reconnect: true,
      active_account: {
        login_id: "CR5501928",
        account_type: "real",
        currency: "USD",
        is_active: true,
        needs_reconnect: true,
      },
      accounts: [
        {
          login_id: "CR5501928",
          account_type: "real",
          currency: "USD",
          is_active: true,
          needs_reconnect: true,
        },
      ],
    },
    source: "adapter_preview",
    sessions: [],
    trades: [],
    subscriptions: [],
    auditLogs: [
      {
        id: 7003,
        user_id: 103,
        action: "admin_suspend_preview",
        resource_type: "user",
        resource_id: "103",
        account_login_id: "CR5501928",
        ip_address: "203.0.113.42",
        detail_json: JSON.stringify({ reason: "Rate limit abuse review" }),
        created_at: "2026-12-29T20:00:00Z",
      },
    ],
  },
];

export function readAdminUsersDraft(): AdminUsersDraftState {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(USERS_DRAFT_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as AdminUsersDraftState;
  } catch {
    return {};
  }
}

export function writeAdminUsersDraft(
  patch: AdminUsersDraftState
): AdminUsersDraftState {
  const prev = readAdminUsersDraft();
  const next: AdminUsersDraftState = {
    overridesByUserId: {
      ...(prev.overridesByUserId ?? {}),
      ...(patch.overridesByUserId ?? {}),
    },
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(USERS_DRAFT_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

export function clearAdminUsersDraft(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(USERS_DRAFT_KEY);
  } catch {
    // ignore storage errors
  }
}

function applyUserDraftOverrides(
  entry: TraderDirectoryEntry,
  draft: AdminUsersDraftState
): TraderDirectoryEntry {
  const ov = draft.overridesByUserId?.[entry.user.id];
  if (!ov) return entry;

  const accounts: DerivAccountDto[] = entry.user.accounts.map((acc) => ({
    ...acc,
    needs_reconnect:
      ov.accountReconnect?.[acc.login_id] !== undefined
        ? ov.accountReconnect[acc.login_id]
        : acc.needs_reconnect,
    sandbox_balance:
      acc.account_type === "demo" && ov.sandboxBalances?.[acc.login_id] !== undefined
        ? ov.sandboxBalances[acc.login_id]
        : acc.sandbox_balance,
  }));

  const active =
    accounts.find((a) => a.is_active) ?? accounts[0] ?? entry.user.active_account ?? null;

  return {
    ...entry,
    user: {
      ...entry.user,
      role: ov.role ?? entry.user.role,
      is_active: ov.is_active !== undefined ? ov.is_active : entry.user.is_active,
      accounts,
      active_account: active,
      needs_reconnect: accounts.some((a) => a.needs_reconnect),
    },
    auditLogs: [...(ov.auditEntries ?? []), ...entry.auditLogs],
  };
}

function mapAdminSummaryToDirectoryEntry(u: AdminUserSummaryDto): TraderDirectoryEntry {
  return {
    user: {
      ...u,
      active_account: u.active_account ?? null,
      accounts: u.accounts ?? [],
    },
    source: "live_session",
    sessions: [],
    trades: [],
    subscriptions: [],
    auditLogs: [],
  };
}

export async function fetchTraderDirectory(params?: {
  search?: string;
  role?: "all" | "user" | "admin";
  isActive?: "all" | "active" | "suspended";
  accountType?: "all" | "real" | "demo";
  limit?: number;
  offset?: number;
}): Promise<{
  traders: TraderDirectoryEntry[];
  total: number;
  hasDraft: boolean;
  liveConnected: boolean;
}> {
  const canQueryAuth = canQueryLiveAdmin();
  const draft = readAdminUsersDraft();
  const hasDraft = Boolean(
    draft.overridesByUserId && Object.keys(draft.overridesByUserId).length > 0
  );

  if (canQueryAuth) {
    try {
      const qs = new URLSearchParams();
      qs.set("limit", String(params?.limit ?? 100));
      if (params?.offset) qs.set("offset", String(params.offset));
      if (params?.search?.trim()) qs.set("search", params.search.trim());
      if (params?.role && params.role !== "all") qs.set("role", params.role);
      if (params?.isActive === "active") qs.set("is_active", "true");
      if (params?.isActive === "suspended") qs.set("is_active", "false");
      if (params?.accountType && params.accountType !== "all") {
        qs.set("account_type", params.accountType);
      }
      const page = await adminFetch<AdminUsersListDto>(
        `/api/v1/admin/users?${qs.toString()}`
      );
      return {
        traders: page.items.map(mapAdminSummaryToDirectoryEntry),
        total: page.total,
        hasDraft: false,
        liveConnected: true,
      };
    } catch {
      // fall through to preview list if endpoint unavailable
    }
  }

      const list: TraderDirectoryEntry[] = PREVIEW_TRADERS.map((entry) =>
        applyUserDraftOverrides(entry, draft)
      );
      return {
        traders: list,
        total: list.length,
        hasDraft,
        liveConnected: false,
      };
    }

export async function fetchTraderInspector360(
      userId: number
    ): Promise<TraderDirectoryEntry | null> {
      if (canQueryLiveAdmin()) {
        try {
          const res = await adminFetch<AdminUser360Dto>(`/api/v1/admin/users/${userId}`);
          return {
            user: {
              ...res.user,
              accounts: res.accounts ?? res.user.accounts ?? [],
              active_account: res.user.active_account ?? res.accounts?.[0] ?? null,
            },
            source: "live_session",
          sessions: res.sessions ?? [],
            trades: res.trades ?? [],
              subscriptions: res.subscriptions ?? [],
                auditLogs: res.audit_logs ?? [],
      };
      } catch {
        return null;
      }
    }

        const { traders } = await fetchTraderDirectory();
        return traders.find((t) => t.user.id === userId) ?? null;
      }

      export async function patchAdminUserStatus(
        userId: number,
        isActive: boolean,
        reason: string
      ): Promise<AdminUserSummaryDto> {
        return adminFetch<AdminUserSummaryDto>(`/api/v1/admin/users/${userId}/status`, {
          method: "PATCH",
          body: JSON.stringify({ is_active: isActive, reason }),
        });
      }

      export async function patchAdminUserRole(
        userId: number,
        role: "user" | "admin",
        reason: string
      ): Promise<AdminUserSummaryDto> {
        return adminFetch<AdminUserSummaryDto>(`/api/v1/admin/users/${userId}/role`, {
          method: "PATCH",
          body: JSON.stringify({ role, reason }),
        });
      }

      export async function forceAdminAccountReconnect(
        loginId: string,
        reason: string
      ): Promise<DerivAccountDto> {
        return adminFetch<DerivAccountDto>(
          `/api/v1/admin/accounts/${encodeURIComponent(loginId)}/force-reconnect`,
          {
            method: "POST",
            body: JSON.stringify({ reason }),
          }
  );
    }

    export async function patchAdminSandboxBalance(
      loginId: string,
      sandboxBalance: number,
      reason?: string
    ): Promise<DerivAccountDto> {
      return adminFetch<DerivAccountDto>(
        `/api/v1/admin/accounts/${encodeURIComponent(loginId)}/sandbox-balance`,
        {
          method: "PATCH",
          body: JSON.stringify({ sandbox_balance: sandboxBalance, reason }),
        }
      );
    }

    export interface FleetSessionRecord extends BotSessionDto {
      source: "live_api" | "adapter_preview";
    }

    export interface SurveillanceTradeRecord extends TradeLogDto {
      source: "live_api" | "adapter_preview";
    }

    const FLEET_DRAFT_KEY = "ti-admin-fleet-drafts-v1";

    interface FleetDraftState {
      statusOverrides?: Record<number, string>;
      updatedAt?: string;
    }

    function readFleetDraft(): FleetDraftState {
      if (typeof window === "undefined") return {};
      try {
        const raw = window.localStorage.getItem(FLEET_DRAFT_KEY);
        if (!raw) return {};
        return JSON.parse(raw) as FleetDraftState;
      } catch {
        return {};
      }
    }

    export function clearAdminFleetDraft(): void {
      if (typeof window === "undefined") return;
      try {
        window.localStorage.removeItem(FLEET_DRAFT_KEY);
      } catch {
        // ignore storage errors
      }
    }

    const PREVIEW_FLEET_EXTRA: FleetSessionRecord[] = [
      {
        id: 502,
        user_id: 102,
        account_login_id: "VRTC7710293",
        bot_slug: "matrix-grid",
        mode: "server",
        market: "R_100",
        status: "paused",
        stake: 5.0,
        current_stake: 15.6,
        step: 2,
        cum_loss: 15.0,
        take_profit: 50.0,
        stop_loss: 80.0,
        net_pnl: -15.0,
        trades_count: 6,
        wins_count: 4,
        started_at: "2027-01-01T05:50:00Z",
        config: { contract_type: "DIGITDIFF", strategy: "martingale", multiplier: 3.12 },
        source: "adapter_preview",
      },
      {
        id: 503,
        user_id: 101,
        account_login_id: "CR9021844",
        bot_slug: "growth-engine",
        mode: "cloud_pilot",
        market: "JD100",
        status: "running",
        stake: 25.0,
        current_stake: 25.0,
        step: 0,
        cum_loss: 0,
        take_profit: 120.0,
        stop_loss: 100.0,
        net_pnl: 32.5,
        trades_count: 4,
        wins_count: 3,
        started_at: "2027-01-01T06:22:00Z",
        config: { contract_type: "ACCU", growth_rate: 0.03, accu_target_ticks: 8 },
        source: "adapter_preview",
      },
    ];

    const PREVIEW_SURVEILLANCE_TRADES: SurveillanceTradeRecord[] = [
      {
        id: 9010,
        session_id: 502,
        user_id: 102,
        bot_slug: "matrix-grid",
        bot_name: "Matrix Grid",
        account_login_id: "VRTC7710293",
        deriv_contract_id: "2681904998",
        market: "R_100",
        contract_type: "DIGITDIFF",
        barrier: "7",
        duration: 1,
        duration_unit: "t",
        buy_price: 1250.0,
        payout: 0.0,
        profit: -1250.0,
        status: "lost",
        executed_at: "2027-01-01T06:42:00Z",
        source: "adapter_preview",
      },
      {
        id: 9011,
        session_id: 503,
        user_id: 101,
        bot_slug: "growth-engine",
        bot_name: "Growth Engine",
        account_login_id: "CR9021844",
        deriv_contract_id: "2681905120",
        market: "JD100",
        contract_type: "ACCU",
        duration: 1,
        duration_unit: "t",
        buy_price: 25.0,
        payout: 34.4,
        profit: 9.4,
        status: "won",
        executed_at: "2027-01-01T06:44:00Z",
        source: "adapter_preview",
      },
      {
        id: 9012,
        session_id: 502,
        user_id: 102,
        bot_slug: "matrix-grid",
        bot_name: "Matrix Grid",
        account_login_id: "VRTC7710293",
        deriv_contract_id: "2681904880",
        market: "R_100",
        contract_type: "DIGITDIFF",
        barrier: "2",
        duration: 1,
        duration_unit: "t",
        buy_price: 150.0,
        payout: 0.0,
        profit: -150.0,
        status: "lost",
        executed_at: "2027-01-01T06:40:00Z",
        source: "adapter_preview",
      },
    ];

    export async function fetchBotFleetBundle(): Promise<{
      sessions: FleetSessionRecord[];
      liveConnected: boolean;
      hasDraft: boolean;
    }> {
      const canQueryAuth = canQueryLiveAdmin();
      const draft = readFleetDraft();
      const hasDraft = Boolean(
        draft.statusOverrides && Object.keys(draft.statusOverrides).length > 0
      );

      if (canQueryAuth) {
          try {
            const liveSessions = await adminFetch<BotSessionDto[]>(
              "/api/v1/admin/bots/sessions?limit=200"
            );
            return {
              sessions: liveSessions.map((s) => ({ ...s, source: "live_api" })),
              liveConnected: true,
              hasDraft: false,
            };
          } catch {
            // fallback to preview if unreachable
          }
        }

        const sessions: FleetSessionRecord[] = [];
        for (const t of PREVIEW_TRADERS) {
          for (const s of t.sessions) {
            if (!sessions.some((x) => x.id === s.id)) {
              sessions.push({ ...s, source: "adapter_preview" });
            }
          }
        }
        for (const s of PREVIEW_FLEET_EXTRA) {
          if (!sessions.some((x) => x.id === s.id)) {
            sessions.push(s);
          }
        }

        return {
          sessions: sessions.map((s) => ({
            ...s,
            status:
              s.source === "adapter_preview" && draft.statusOverrides?.[s.id]
                ? draft.statusOverrides[s.id]
                : s.status,
          })),
          liveConnected: false,
          hasDraft,
        };
      }

      export async function controlBotSession(
        session: FleetSessionRecord,
  action: "pause" | "resume" | "stop",
        reason?: string
      ): Promise<{ ok: boolean; mode: "live_api" | "adapter_preview" }> {
            if(session.source === "live_api" || canQueryLiveAdmin()) {
            await adminFetch<BotSessionDto>(`/api/v1/admin/bots/${session.id}/${action}`, {
              method: "POST",
              body: JSON.stringify(reason ? { reason } : {}),
            });
            return { ok: true, mode: "live_api" };
          }

          const prev = readFleetDraft();
          const nextStatus =
            action === "pause" ? "paused" : action === "resume" ? "running" : "stopped_admin";
          if (typeof window !== "undefined") {
            try {
              window.localStorage.setItem(
                FLEET_DRAFT_KEY,
                JSON.stringify({
                  statusOverrides: {
                    ...(prev.statusOverrides ?? {}),
                    [session.id]: nextStatus,
                  },
                  updatedAt: new Date().toISOString(),
                })
              );
            } catch {
              // ignore storage errors
            }
          }
          return { ok: true, mode: "adapter_preview" };
        }

        export async function triggerAdminKillSwitch(
          reason: string
        ): Promise<AdminKillSwitchOutDto> {
          return adminFetch<AdminKillSwitchOutDto>("/api/v1/admin/bots/kill-switch", {
            method: "POST",
            body: JSON.stringify({ confirm_phrase: "KILLSWITCH", reason }),
          });
        }

        export async function fetchTradeSurveillanceBundle(): Promise<{
          trades: SurveillanceTradeRecord[];
          total: number;
          totalVolume: number;
          netPnl: number;
          flaggedCount: number;
          liveConnected: boolean;
        }> {
            if (canQueryLiveAdmin()) {
              try {
                const page = await adminFetch<AdminTradesListDto>("/api/v1/admin/trades?limit=250");
                return {
                  trades: page.items.map((tr) => ({ ...tr, source: "live_api" })),
                  total: page.total,
                  totalVolume: page.total_volume,
                  netPnl: page.net_pnl,
                  flaggedCount: page.flagged_count,
                  liveConnected: true,
                };
              } catch {
                // fallback to preview rows
              }
            }

            const trades: SurveillanceTradeRecord[] = [];
            for (const t of PREVIEW_TRADERS) {
              for (const tr of t.trades) {
                if (!trades.some((x) => x.id === tr.id)) {
                  trades.push({ ...tr, source: "adapter_preview" });
                }
              }
            }
            for (const tr of PREVIEW_SURVEILLANCE_TRADES) {
              if (!trades.some((x) => x.id === tr.id)) {
                trades.push(tr);
              }
            }

            trades.sort(
              (a, b) => new Date(b.executed_at).getTime() - new Date(a.executed_at).getTime()
            );

            return {
              trades,
              total: trades.length,
              totalVolume: trades.reduce((acc, t) => acc + t.buy_price, 0),
              netPnl: trades.reduce((acc, t) => acc + t.profit, 0),
              flaggedCount: trades.filter((t) => t.buy_price >= 1000 || t.profit <= -1000).length,
              liveConnected: false,
            };
          }

          export interface CopyTradingAdminBundle {
            strategies: CopyStrategyDto[];
            subscriptions: (CopySubscriptionDto & { source: "live_api" | "adapter_preview" })[];
            liveStrategiesConnected: boolean;
            liveSubsConnected: boolean;
            hasDraft: boolean;
          }

          const COPY_DRAFT_KEY = "ti-admin-copy-drafts-v1";

          interface CopyDraftState {
            strategies?: CopyStrategyDto[];
            subStatusOverrides?: Record<number, string>;
            updatedAt?: string;
          }

          const FALLBACK_COPY_STRATEGIES: CopyStrategyDto[] = [
            {
              id: 1,
              slug: "quantum-trend-alpha",
              name: "Quantum Trend Alpha",
              description: "Volatility 100 (1s) directional trend follower with strict drawdown guard.",
              risk_level: "medium",
              win_rate: 68.4,
              total_pnl: 1420.5,
              drawdown: 6.8,
              is_featured: true,
              is_active: true,
              sparkline: [100, 112, 109, 125, 141, 136, 152, 168, 174, 190, 205, 224],
            },
            {
              id: 2,
              slug: "digit-shield-conservative",
              name: "Digit Shield Conservative",
              description: "Coldest-digit Differs strategy tuned for low-variance compounding.",
              risk_level: "low",
              win_rate: 89.2,
              total_pnl: 840.2,
              drawdown: 3.4,
              is_featured: true,
              is_active: true,
              sparkline: [100, 104, 108, 112, 115, 121, 125, 130, 134, 140, 144, 150],
            },
            {
              id: 3,
              slug: "volatility-scalper-pro",
              name: "Volatility Scalper Pro",
              description: "High-frequency multi-index scalper targeting momentum bursts.",
              risk_level: "high",
              win_rate: 61.5,
              total_pnl: 2150.0,
              drawdown: 14.2,
              is_featured: false,
              is_active: true,
              sparkline: [100, 118, 97, 129, 145, 131, 168, 195, 179, 218, 241, 271],
            },
          ];

          export function readAdminCopyDraft(): CopyDraftState {
            if (typeof window === "undefined") return {};
            try {
              const raw = window.localStorage.getItem(COPY_DRAFT_KEY);
              if (!raw) return {};
              return JSON.parse(raw) as CopyDraftState;
            } catch {
              return {};
            }
          }

          export function writeAdminCopyDraft(patch: CopyDraftState): CopyDraftState {
            const prev = readAdminCopyDraft();
            const next: CopyDraftState = {
              strategies: patch.strategies ?? prev.strategies,
              subStatusOverrides: {
                ...(prev.subStatusOverrides ?? {}),
                ...(patch.subStatusOverrides ?? {}),
              },
              updatedAt: new Date().toISOString(),
            };
            if (typeof window !== "undefined") {
              try {
                window.localStorage.setItem(COPY_DRAFT_KEY, JSON.stringify(next));
              } catch {
                // ignore storage errors
              }
            }
            return next;
          }

          export function clearAdminCopyDraft(): void {
            if (typeof window === "undefined") return;
            try {
              window.localStorage.removeItem(COPY_DRAFT_KEY);
            } catch {
              // ignore storage errors
            }
          }

          export async function fetchCopyTradingAdminBundle(): Promise<CopyTradingAdminBundle> {
            const canQueryAuth = canQueryLiveAdmin();

            if (canQueryAuth) {
              try {
                const [liveStrats, liveSubs] = await Promise.all([
                  adminFetch<CopyStrategyDto[]>("/api/v1/admin/copy-strategies"),
                  adminFetch<CopySubscriptionDto[]>("/api/v1/admin/copy-subscriptions"),
                ]);
                return {
                  strategies: liveStrats,
                  subscriptions: liveSubs.map((s) => ({ ...s, source: "live_api" })),
                  liveStrategiesConnected: true,
                  liveSubsConnected: true,
                  hasDraft: false,
                };
              } catch {
                // fallback to public/preview
              }
            }

            const draft = readAdminCopyDraft();
            const hasDraft = Boolean(
              draft.strategies ||
              (draft.subStatusOverrides && Object.keys(draft.subStatusOverrides).length > 0)
            );

            let liveStrategiesConnected = false;
            let strategies: CopyStrategyDto[] = FALLBACK_COPY_STRATEGIES;

            try {
              const liveStrats = await adminFetch<CopyStrategyDto[]>(
                "/api/v1/copy-trading/strategies",
                { skipAuth: true },
                false
              );
              liveStrategiesConnected = true;
              strategies = liveStrats.map((s) => ({ ...s, is_active: s.is_active ?? true }));
            } catch {
              // fallback if backend offline
            }

            if (draft.strategies && draft.strategies.length > 0) {
              strategies = draft.strategies;
            }

            const subs: (CopySubscriptionDto & { source: "live_api" | "adapter_preview" })[] = [];
            for (const t of PREVIEW_TRADERS) {
              for (const s of t.subscriptions) {
                if (!subs.some((x) => x.id === s.id)) {
                  subs.push({ ...s, source: "adapter_preview" });
                }
              }
            }

            return {
              strategies,
              subscriptions: subs.map((s) => ({
                ...s,
                status:
                  draft.subStatusOverrides?.[s.id] !== undefined
                    ? draft.subStatusOverrides[s.id]
                    : s.status,
              })),
              liveStrategiesConnected,
              liveSubsConnected: false,
              hasDraft,
            };
          }

          export async function createAdminCopyStrategy(payload: {
            slug: string;
            name: string;
            description: string;
            risk_level: string;
            win_rate: number;
            total_pnl: number;
            drawdown: number;
            is_featured: boolean;
            is_active?: boolean;
          }): Promise<CopyStrategyDto> {
            return adminFetch<CopyStrategyDto>("/api/v1/admin/copy-strategies", {
              method: "POST",
              body: JSON.stringify(payload),
            });
          }

          export async function updateAdminCopyStrategy(
            slug: string,
            payload: Partial<{
              name: string;
              description: string;
              risk_level: string;
              win_rate: number;
              total_pnl: number;
              drawdown: number;
              is_featured: boolean;
              is_active: boolean;
            }>
          ): Promise<CopyStrategyDto> {
            return adminFetch<CopyStrategyDto>(
              `/api/v1/admin/copy-strategies/${encodeURIComponent(slug)}`,
              {
                method: "PUT",
                body: JSON.stringify(payload),
              }
            );
          }

          export async function toggleAdminCopySubscription(
            subId: number,
            reason?: string
          ): Promise<CopySubscriptionDto> {
            return adminFetch<CopySubscriptionDto>(
              `/api/v1/admin/copy-subscriptions/${subId}/toggle`,
              {
                method: "POST",
                body: JSON.stringify(reason ? { reason } : {}),
              }
            );
          }

          const PREVIEW_SYSTEM_AUDIT_LOGS: AuditLogDto[] = [
            {
              id: 7010,
              user_id: 1,
              action: "auth_token_refresh",
              resource_type: "auth",
              resource_id: "jwt-rotate",
              account_login_id: null,
              ip_address: "127.0.0.1",
              detail_json: JSON.stringify({ issuer: "trade-insight-api", rotated: true }),
              created_at: "2027-01-01T06:48:00Z",
            },
            {
              id: 7011,
              user_id: 101,
              action: "deriv_account_switch",
              resource_type: "accounts",
              resource_id: "CR9021844",
              account_login_id: "CR9021844",
              ip_address: "192.0.2.14",
              detail_json: JSON.stringify({ from_login_id: "VRTC9021844", to_login_id: "CR9021844" }),
              created_at: "2027-01-01T06:08:00Z",
            },
            {
              id: 7012,
              user_id: 101,
              action: "trade_execute_live",
              resource_type: "trades",
              resource_id: "2681904412",
              account_login_id: "CR9021844",
              ip_address: "192.0.2.14",
              detail_json: JSON.stringify({ market: "1HZ100V", contract_type: "DIGITDIFF", stake: 2.0 }),
              created_at: "2027-01-01T06:35:00Z",
            },
            {
              id: 7013,
              user_id: 102,
              action: "copy_subscribe",
              resource_type: "copy_trading",
              resource_id: "302",
              account_login_id: "VRTC7710293",
              ip_address: "198.51.100.8",
              detail_json: JSON.stringify({ strategy_id: 2, stake_override: 2.0, take_profit: 15.0 }),
              created_at: "2027-01-01T05:05:00Z",
            },
          ];

          export function fetchAuditLogsBundle(): { logs: AuditLogDto[] } {
            const collected: AuditLogDto[] = [];
            const seen = new Set<number>();

            const draft = readAdminUsersDraft();
            if (draft.overridesByUserId) {
              for (const ov of Object.values(draft.overridesByUserId)) {
                for (const item of ov.auditEntries ?? []) {
                  if (!seen.has(item.id)) {
                    seen.add(item.id);
                    collected.push(item);
                  }
                }
              }
            }

            for (const t of PREVIEW_TRADERS) {
              for (const item of t.auditLogs) {
                if (!seen.has(item.id)) {
                  seen.add(item.id);
                  collected.push(item);
                }
              }
            }

            for (const item of PREVIEW_SYSTEM_AUDIT_LOGS) {
              if (!seen.has(item.id)) {
                seen.add(item.id);
                collected.push(item);
              }
            }

            collected.sort(
              (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
            );

            return { logs: collected };
          }

          export async function fetchLiveAuditLogsBundle(params?: {
            category?: string;
            search?: string;
            limit?: number;
          }): Promise<{ logs: AuditLogDto[]; total: number; liveConnected: boolean }> {
            if (canQueryLiveAdmin()) {
              try {
                const qs = new URLSearchParams();
                qs.set("limit", String(params?.limit ?? 250));
                if (params?.category && params.category !== "all") {
                  const mapped =
                    params.category === "accounts"
                      ? "account"
                      : params.category === "bots"
                        ? "bot"
                        : params.category === "trades"
                          ? "trade"
                          : params.category;
                  qs.set("category", mapped);
                }
                if (params?.search?.trim()) {
                  qs.set("search", params.search.trim());
                }
                const res = await adminFetch<AdminAuditLogsListDto>(
                  `/api/v1/admin/audit-logs?${qs.toString()}`
                );
                return { logs: res.items, total: res.total, liveConnected: true };
              } catch {
                // fall through cleanly
              }
            }
            const preview = fetchAuditLogsBundle();
            return { logs: preview.logs, total: preview.logs.length, liveConnected: false };
          }

          export async function downloadAdminAuditLogs(
            format: "csv" | "json",
            params?: { category?: string; search?: string }
          ): Promise<void> {
            if (!canQueryLiveAdmin()) {
              throw new Error("Live RBAC Admin token required to export compliance audit logs.");
            }

            const qs = new URLSearchParams();
            qs.set("format", format);
            if (params?.category && params.category !== "all") {
              const mapped =
                params.category === "accounts"
                  ? "account"
                  : params.category === "bots"
                    ? "bot"
                    : params.category === "trades"
                      ? "trade"
                      : params.category;
              qs.set("category", mapped);
            }
            if (params?.search?.trim()) {
              qs.set("search", params.search.trim());
            }

            const blob = await adminFetchBlob(`/api/v1/admin/audit-logs/export?${qs.toString()}`);
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `trade-insight-audit-logs-${new Date().toISOString().slice(0, 10)}.${format}`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
          }
