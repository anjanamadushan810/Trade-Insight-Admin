"use client";

import { AdminShell } from "@/components/layout/AdminShell";
import { CommandCenterView } from "@/components/domain/CommandCenterView";

export default function AdminHomePage() {
  return (
    <AdminShell>
      {({ health, bootstrap, refreshTelemetry }) => (
        <CommandCenterView
          shellHealth={health}
          shellBootstrap={bootstrap}
          onRefreshShell={refreshTelemetry}
        />
      )}
    </AdminShell>
  );
}
