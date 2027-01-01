import { PlannedPhaseView } from "@/components/domain/PlannedPhaseView";

export default function AdminTradesPage() {
  return (
    <PlannedPhaseView
      phase="Phase A6"
      title="Trade Surveillance & Risk Alerts"
      summary="Cross-platform execution ledger across all 17 Deriv markets, monitoring stake proximity to the $5,000 ceiling, martingale streaks, and CSV compliance export."
      endpoints={[
        "GET /api/v1/trades · GET /api/v1/trades/summary-by-bot",
        "GET /api/v1/trades/export",
      ]}
    />
  );
}
