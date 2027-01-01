"use client";

import { AdminShell } from "@/components/layout/AdminShell";
import { CopyTradingAdminView } from "@/components/domain/CopyTradingAdminView";

export default function AdminCopyTradingPage() {
  return (
    <AdminShell>
      {() => <CopyTradingAdminView />}
    </AdminShell>
  );
}
