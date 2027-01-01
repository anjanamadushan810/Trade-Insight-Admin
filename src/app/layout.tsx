import type { Metadata } from "next";
import "./globals.css";
import { AdminThemeProvider } from "@/components/providers/AdminThemeProvider";

export const metadata: Metadata = {
  title: "Trade Insight Admin — Control Plane & Risk Operations",
  description:
    "Restricted administrative console for Trade Insight: RBAC governance, trader telemetry, bot fleet oversight, and security audit logs.",
};

export default function AdminRootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        <AdminThemeProvider>{children}</AdminThemeProvider>
      </body>
    </html>
  );
}
