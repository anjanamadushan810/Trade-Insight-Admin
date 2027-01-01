"use client";

import { AdminShell } from "@/components/layout/AdminShell";
import { SignalStudioView } from "@/components/domain/SignalStudioView";

export default function AdminSignalsPage() {
  return (
    <AdminShell>
      {() => <SignalStudioView />}
    </AdminShell>
  );
}
