"use client";

import { AdminShell } from "@/components/layout/AdminShell";
import { UsersDirectoryView } from "@/components/domain/UsersDirectoryView";

export default function AdminUsersPage() {
  return (
    <AdminShell>
      {() => <UsersDirectoryView />}
    </AdminShell>
  );
}
