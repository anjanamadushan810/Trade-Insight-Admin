"use client";

import { useEffect } from "react";
import { useAdminUiStore } from "@/stores/adminUiStore";

export function AdminThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useAdminUiStore((s) => s.theme);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  return <>{children}</>;
}
