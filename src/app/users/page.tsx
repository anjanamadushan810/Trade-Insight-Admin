import { PlannedPhaseView } from "@/components/domain/PlannedPhaseView";

export default function AdminUsersPage() {
  return (
    <PlannedPhaseView
      phase="Phase A5"
      title="Traders & Linked Deriv Accounts"
      summary="Searchable trader directory, Real vs Demo login_id inspector, Deriv OAuth token reconnect health, and RBAC moderation controls (without exposing encrypted OAuth secrets)."
      endpoints={[
        "User model: id, deriv_user_id, email, display_name, role, is_active, created_at, last_login_at",
        "DerivAccount model: login_id, account_type, currency, needs_reconnect, is_active, sandbox_balance",
      ]}
    />
  );
}
