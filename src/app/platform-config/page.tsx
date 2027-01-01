import { PlannedPhaseView } from "@/components/domain/PlannedPhaseView";

export default function AdminPlatformConfigPage() {
  return (
    <PlannedPhaseView
      phase="Phase A3"
      title="Platform Guardrails, Deriv OAuth Apps & Announcements"
      summary="Configure global risk bounds (default_stake, max_stake up to $5,000), maintenance_mode kill banner, registered Deriv OAuth apps, and user topbar announcements."
      endpoints={[
        "GET /api/v1/platform/bootstrap (SiteSetting & PlatformAnnouncement[])",
        "GET /api/v1/deriv/apps (DerivAppOut[])",
      ]}
    />
  );
}
