import { PlannedPhaseView } from "@/components/domain/PlannedPhaseView";

export default function AdminAuditLogsPage() {
  return (
    <PlannedPhaseView
      phase="Phase A8"
      title="Immutable Security Audit Logs"
      summary="Compliance explorer for money-critical and security events recorded in audit_logs, with JSON payload inspection and CSV/JSON export."
      endpoints={[
        "AuditLog model: id, user_id, action, resource_type, resource_id, account_login_id, ip_address, detail_json, created_at",
      ]}
    />
  );
}
