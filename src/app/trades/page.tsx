"use client";

import { AdminShell } from "@/components/layout/AdminShell";
import { TradeSurveillanceView } from "@/components/domain/TradeSurveillanceView";

export default function AdminTradesPage() {
  return (
    <AdminShell>
      {() => <TradeSurveillanceView />}
    </AdminShell>
  );
}
