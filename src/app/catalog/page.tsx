import { PlannedPhaseView } from "@/components/domain/PlannedPhaseView";

export default function AdminCatalogPage() {
  return (
    <PlannedPhaseView
      phase="Phase A4"
      title="9-Bot Catalog & Store Presets CMS"
      summary="Manage bot availability flags (is_enabled), sort order, risk tags, visual badges, and curated preset templates shown in the Trader Dashboard and Bot Store."
      endpoints={[
        "GET /api/v1/platform/bootstrap (tools: BotCatalogOut[])",
        "GET /api/v1/store/presets (BotPresetOut[])",
      ]}
    />
  );
}
