import { PlannedPhaseView } from "@/components/domain/PlannedPhaseView";

export default function AdminBotsPage() {
  return (
    <PlannedPhaseView
      phase="Phase A6"
      title="Live Bot Fleet & Emergency Kill-Switch"
      summary="Concurrent session monitor across all 9 active bots with recovery state inspection and per-session or global emergency pause/stop controls."
      endpoints={[
        "GET /api/v1/bots/active-all · GET /api/v1/bots/sessions",
        "POST /api/v1/bots/{session_id}/pause|resume|stop · WS /ws/bots",
      ]}
    />
  );
}
