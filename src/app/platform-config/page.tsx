"use client";

import { AdminShell } from "@/components/layout/AdminShell";
import { PlatformConfigView } from "@/components/domain/PlatformConfigView";

export default function AdminPlatformConfigPage() {
  return (
    <AdminShell>
      {() => <PlatformConfigView />}
    </AdminShell>
  );
}
