"use client";

import { AdminShell } from "@/components/layout/AdminShell";
import { AuditLogsView } from "@/components/domain/AuditLogsView";

export default function AdminAuditLogsPage() {
  return (
    <AdminShell>
      {() => <AuditLogsView />}
    </AdminShell>
  );
}
