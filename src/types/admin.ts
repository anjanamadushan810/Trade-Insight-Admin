/* ============================================================================
   Trade Insight Admin — Shared TypeScript Contracts
   Mirrors Trade-Insight-Backend app/models/domain.py & app/schemas/*.py
   ============================================================================ */

export interface BackendHealth {
  status: string;
  service: string;
  environment: string;
  latencyMs?: number;
}

export interface AdminStatusResponse {
  status: string;
  admin_sub: string | null;
}

export interface DerivAccountDto {
  login_id: string;
  masked_login_id?: string;
  account_type: "demo" | "real" | string;
  currency: string;
  is_active: boolean;
  needs_reconnect: boolean;
  token_expires_at?: string | null;
  sandbox_balance?: number | null;
  updated_at?: string | null;
}

export interface UserProfileDto {
  id: number;
  deriv_user_id: string;
  email?: string | null;
  display_name?: string | null;
  role: "user" | "admin" | string;
  is_active?: boolean;
  created_at?: string;
  last_login_at?: string;
  active_account?: DerivAccountDto | null;
  accounts: DerivAccountDto[];
  needs_reconnect: boolean;
}

export interface AuthSessionDto {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  user: UserProfileDto;
}

export interface DerivOAuthClientDto {
  configured: boolean;
  environment: string;
  app_id: string;
  client_id: string;
  authorize_url: string;
  redirect_uri: string;
  scopes: string;
}

export interface DerivAppDto {
  app_key: string;
  name: string;
  app_id: string;
  client_id: string;
  redirect_uri: string;
  scopes: string;
  is_default: boolean;
  is_active?: boolean;
  has_client_secret?: boolean;
}

export interface BotCatalogItemDto {
  slug: string;
  name: string;
  tagline: string;
  category: "analyzers" | "multi-market" | "auto-traders" | "accumulators" | string;
  contract_type: string;
  badge?: string | null;
  risk_level: "low" | "medium" | "high" | string;
  route: string;
  icon_key: string;
  sort_order?: number;
  is_enabled?: boolean;
}

export interface PlatformAnnouncementDto {
  id: number;
  title: string;
  summary: string;
  tag: string;
  target_route: string;
  is_active?: boolean;
  created_at?: string;
}

export interface PlatformBootstrapDto {
  platform_name: string;
  maintenance_mode: boolean;
  default_stake: number;
  max_stake: number;
  default_take_profit: number;
  default_stop_loss: number;
  deriv_public_ws_url: string;
  tools: BotCatalogItemDto[];
  announcements: PlatformAnnouncementDto[];
}

export interface BotPresetDto {
  slug: string;
  name: string;
  tier: string;
  category: string;
  market: string;
  contract_type: string;
  strategy: string;
  stake: number;
  take_profit: number;
  stop_loss: number;
  multiplier: number;
  max_steps: number;
  barrier?: string | null;
  description: string;
  bot_route: string;
}

export interface SignalDto {
  id: string;
  market: string;
  market_label: string;
  contract_type: string;
  barrier?: string | null;
  confidence: number;
  timeframe: string;
  rationale: string;
  source: string;
  generated_at: string;
}

export interface CopyStrategyDto {
  id: number;
  slug: string;
  name: string;
  description: string;
  risk_level: string;
  win_rate: number;
  total_pnl: number;
  drawdown: number;
  is_featured: boolean;
  is_active?: boolean;
  subscribers_count?: number;
  active_subscribers_count?: number;
  sparkline: number[];
}

export interface CopySubscriptionDto {
  id: number;
  user_id?: number;
  user_display_name?: string | null;
  user_deriv_id?: string | null;
  strategy_id: number;
  strategy_slug?: string;
  strategy_name: string;
  account_login_id: string;
  stake_override: number;
  take_profit: number;
  stop_loss: number;
  status: string;
  net_pnl: number;
}

export interface BotSessionDto {
  id: number;
  user_id?: number;
  user_display_name?: string | null;
  user_deriv_id?: string | null;
  account_login_id: string;
  bot_slug: string;
  bot_name?: string | null;
  mode: string;
  market: string;
  status: string;
  stake: number;
  current_stake?: number | null;
  step: number;
  cum_loss: number;
  take_profit: number;
  stop_loss: number;
  net_pnl: number;
  trades_count: number;
  wins_count: number;
  started_at: string;
  ended_at?: string | null;
  config: Record<string, unknown>;
}

export interface TradeLogDto {
  id: number;
  session_id?: number | null;
  user_id?: number;
  user_display_name?: string | null;
  user_deriv_id?: string | null;
  bot_slug?: string | null;
  bot_name?: string | null;
  account_login_id?: string | null;
  deriv_contract_id?: string | null;
  market: string;
  contract_type: string;
  barrier?: string | null;
  duration: number;
  duration_unit: string;
  buy_price: number;
  payout: number;
  profit: number;
  status: string;
  executed_at: string;
  settled_at?: string | null;
  high_risk_flag?: boolean;
  risk_alert?: string | null;
}

export interface AuditLogDto {
  id: number;
  user_id?: number | null;
  action: string;
  resource_type: string;
  resource_id?: string | null;
  account_login_id?: string | null;
  ip_address?: string | null;
  detail_json: string;
  created_at: string;
}

export interface AdminBotMetricDto {
  bot_slug: string;
  bot_name: string;
  trades_count: number;
  wins_count: number;
  losses_count: number;
  win_rate: number;
  net_pnl: number;
  active_sessions: number;
}

export interface AdminOverviewDto {
  total_users: number;
  active_users: number;
  suspended_users: number;
  total_accounts: number;
  real_accounts: number;
  demo_accounts: number;
  reconnect_flagged_accounts: number;
  running_sessions: number;
  paused_sessions: number;
  total_trades: number;
  won_trades: number;
  platform_net_pnl: number;
  copy_strategies_count: number;
  active_copy_subscriptions: number;
  enabled_bots_count: number;
  active_announcements_count: number;
  maintenance_mode: boolean;
  max_stake: number;
  bot_metrics: AdminBotMetricDto[];
}

export interface AdminUserSummaryDto extends UserProfileDto {
  is_active: boolean;
  created_at: string;
  last_login_at: string;
  running_sessions_count: number;
  trades_count: number;
  net_pnl: number;
  active_subscriptions_count: number;
}

export interface AdminUsersListDto {
  items: AdminUserSummaryDto[];
  total: number;
  limit: number;
  offset: number;
}

export interface AdminUser360Dto {
  user: AdminUserSummaryDto;
  accounts: DerivAccountDto[];
  sessions: BotSessionDto[];
  trades: TradeLogDto[];
  subscriptions: CopySubscriptionDto[];
  audit_logs: AuditLogDto[];
}

export interface AdminTradesListDto {
  items: TradeLogDto[];
  total: number;
  total_volume: number;
  net_pnl: number;
  flagged_count: number;
  limit: number;
  offset: number;
}

export interface AdminAuditLogsListDto {
  items: AuditLogDto[];
  total: number;
  limit: number;
  offset: number;
}

export interface AdminKillSwitchOutDto {
  status: string;
  stopped_count: number;
  reason: string;
  executed_at: string;
}
