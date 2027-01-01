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
  account_type: "demo" | "real" | string;
  currency: string;
  is_active: boolean;
  needs_reconnect: boolean;
  token_expires_at?: string | null;
  sandbox_balance?: number | null;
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
  sparkline: number[];
}

export interface CopySubscriptionDto {
  id: number;
  user_id?: number;
  strategy_id: number;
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
  account_login_id: string;
  bot_slug: string;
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
