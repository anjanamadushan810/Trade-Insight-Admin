import { PlannedPhaseView } from "@/components/domain/PlannedPhaseView";

export default function AdminSignalsPage() {
  return (
    <PlannedPhaseView
      phase="Phase A7"
      title="Live Signal Engine & Console Broadcast Studio"
      summary="Inspect real-time TickHub signal confidence across all 17 markets and trigger high-confidence WebSocket alerts over /ws/console."
      endpoints={[
        "GET /api/v1/signals/live · POST /api/v1/signals/broadcast",
        "WS /ws/console",
      ]}
    />
  );
}
