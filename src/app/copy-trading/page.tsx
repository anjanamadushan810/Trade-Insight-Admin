import { PlannedPhaseView } from "@/components/domain/PlannedPhaseView";

export default function AdminCopyTradingPage() {
  return (
    <PlannedPhaseView
      phase="Phase A7"
      title="Copy-Trading Leaderboard & Subscribers"
      summary="Administer featured master strategies, inspect follower CopySubscription TP/SL pause locks, and track cumulative strategy performance."
      endpoints={[
        "GET /api/v1/copy-trading/strategies (CopyStrategyOut[])",
        "CopySubscription model: strategy_id, account_login_id, stake_override, take_profit, stop_loss, status",
      ]}
    />
  );
}
