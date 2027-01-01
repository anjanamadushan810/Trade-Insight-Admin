"use client";

import { AdminShell } from "@/components/layout/AdminShell";
import { CatalogCmsView } from "@/components/domain/CatalogCmsView";

export default function AdminCatalogPage() {
  return (
    <AdminShell>
      {() => <CatalogCmsView />}
    </AdminShell>
  );
}
