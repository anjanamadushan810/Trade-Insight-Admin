"use client";

import { AdminShell } from "@/components/layout/AdminShell";
import { BotFleetView } from "@/components/domain/BotFleetView";

export default function AdminBotsPage() {
  return (
    <AdminShell>
      {() => <BotFleetView />}
    </AdminShell>
  );
}
