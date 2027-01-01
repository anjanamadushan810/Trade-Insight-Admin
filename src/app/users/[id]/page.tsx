"use client";

import { AdminShell } from "@/components/layout/AdminShell";
import { TraderInspectorView } from "@/components/domain/TraderInspectorView";

export default function AdminUserDetailPage() {
  return (
    <AdminShell>
      {() => <TraderInspectorView />}
    </AdminShell>
  );
}
