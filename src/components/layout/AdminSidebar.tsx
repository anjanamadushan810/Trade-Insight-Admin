"use client";

import { useLayoutEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Bot,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileSearch,
  LayoutDashboard,
  Moon,
  Radio,
  ShieldAlert,
  SlidersHorizontal,
  Store,
  Sun,
  Users,
  X,
} from "lucide-react";
import { AdminLogo } from "@/components/brand/AdminLogo";
import { useAdminAuthStore } from "@/stores/adminAuthStore";
import { useAdminUiStore } from "@/stores/adminUiStore";

interface AdminNavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  iconColor: string;
  badge?: string | null;
}

const CONTROL_NAV: AdminNavItem[] = [
  {
    label: "Command Center",
    href: "/",
    icon: LayoutDashboard,
    iconColor: "text-[#FF5416]",
    badge: "LIVE",
  },
  {
    label: "Traders & Accounts",
    href: "/users",
    icon: Users,
    iconColor: "text-[#8B5CF6]",
    badge: "LIVE",
  },
  {
    label: "Bot Fleet Control",
    href: "/bots",
    icon: Bot,
    iconColor: "text-[#10B981]",
    badge: "LIVE",
  },
  {
    label: "Trade Surveillance",
    href: "/trades",
    icon: Activity,
    iconColor: "text-[#06B6D4]",
    badge: "LIVE",
  },
];

const OPERATIONS_NAV: AdminNavItem[] = [
  {
    label: "Bot Catalog & Store",
    href: "/catalog",
    icon: Store,
    iconColor: "text-[#F43F5E]",
    badge: "LIVE",
  },
  {
    label: "Copy Trading Ops",
    href: "/copy-trading",
    icon: Copy,
    iconColor: "text-[#0EA5E9]",
    badge: "LIVE",
  },
  {
    label: "Signal Studio",
    href: "/signals",
    icon: Radio,
    iconColor: "text-[#F59E0B]",
    badge: "LIVE",
  },
];

const GOVERNANCE_NAV: AdminNavItem[] = [
  {
    label: "Platform Config",
    href: "/platform-config",
    icon: SlidersHorizontal,
    iconColor: "text-[#EC4899]",
    badge: "LIVE",
  },
  {
    label: "Security Audit Logs",
    href: "/audit-logs",
    icon: FileSearch,
    iconColor: "text-[#3B82F6]",
    badge: "LIVE",
  },
];

const SIDEBAR_SCROLL_KEY = "ti-admin-sidebar-scroll-top";
let cachedSidebarScroll: number | null = null;

function readSavedScroll(): number | null {
  if (cachedSidebarScroll !== null) return cachedSidebarScroll;
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(SIDEBAR_SCROLL_KEY);
    if (raw === null) return null;
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 0) {
      cachedSidebarScroll = parsed;
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeSavedScroll(top: number) {
  cachedSidebarScroll = top;
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(SIDEBAR_SCROLL_KEY, String(top));
  } catch {
    // ignore storage errors
  }
}

export function AdminSidebar() {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement | null>(null);
  const restoringRef = useRef(false);

  const {
    theme,
    toggleTheme,
    sidebarCollapsed,
    toggleSidebar,
    mobileMenuOpen,
    setMobileMenuOpen,
  } = useAdminUiStore();
  const { user, rbacVerified, isPreviewMode } = useAdminAuthStore();

  const handleNavScroll = () => {
    if (restoringRef.current || !navRef.current) return;
    writeSavedScroll(navRef.current.scrollTop);
  };

  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const saved = readSavedScroll();
    if (saved !== null && saved > 0) {
      restoringRef.current = true;
      nav.scrollTop = saved;
      const raf = window.requestAnimationFrame(() => {
        if (navRef.current) navRef.current.scrollTop = saved;
        restoringRef.current = false;
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [pathname, sidebarCollapsed]);

  const renderItem = (item: AdminNavItem) => {
    const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
    const Icon = item.icon;
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        onClick={() => {
          if (navRef.current) writeSavedScroll(navRef.current.scrollTop);
          setMobileMenuOpen(false);
        }}
        title={sidebarCollapsed ? item.label : undefined}
        className={`group flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium transition-all ${
          active
            ? "text-[var(--ti-sidebar-active-text)] shadow-[inset_3px_0_0_#FF5416]"
            : "text-[var(--ti-sidebar-text-secondary)] hover:bg-[var(--ti-sidebar-hover)] hover:text-[var(--ti-sidebar-text-primary)]"
        } ${sidebarCollapsed ? "justify-center px-2" : ""}`}
        style={active ? { background: "var(--ti-sidebar-active-bg)" } : undefined}
      >
        <Icon
          className={`h-[17px] w-[17px] shrink-0 transition-transform duration-150 group-hover:scale-110 ${
            active ? "text-[#FF5416]" : item.iconColor
          }`}
        />
        {!sidebarCollapsed && (
          <>
            <span className="truncate">{item.label}</span>
            {item.badge && (
              <span
                className={`ml-auto rounded-md px-1.5 py-0.5 font-mono-num text-[9.5px] font-bold tracking-wide ${
                  item.badge === "LIVE"
                    ? "bg-[#16A34A] text-white"
                    : "bg-white/10 text-[var(--ti-sidebar-text-muted)]"
                }`}
              >
                {item.badge}
              </span>
            )}
          </>
        )}
      </Link>
    );
  };

  return (
    <>
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/75 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-dvh shrink-0 flex-col border-r transition-all duration-200 lg:sticky lg:top-0 lg:z-30 lg:h-dvh ${
          sidebarCollapsed ? "w-[74px]" : "w-[254px]"
        } ${mobileMenuOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
        style={{
          background: "var(--ti-bg-sidebar)",
          borderColor: "var(--ti-sidebar-border)",
        }}
        aria-label="Admin navigation"
      >
        <div
          className="relative flex h-16 shrink-0 items-center justify-between overflow-hidden border-b px-4"
          style={{ borderColor: "var(--ti-sidebar-border)" }}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -left-8 -top-8 h-24 w-24 rounded-full bg-[#FF5416]/18 blur-2xl"
          />
          <Link href="/" className="relative overflow-hidden" onClick={() => setMobileMenuOpen(false)}>
            <AdminLogo collapsed={sidebarCollapsed} />
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="relative rounded-lg p-1.5 text-[var(--ti-sidebar-text-secondary)] hover:bg-[var(--ti-sidebar-hover)] hover:text-[var(--ti-sidebar-text-primary)] lg:hidden"
            aria-label="Close admin menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Admin Identity Pill */}
        {!sidebarCollapsed && user && (
          <div
            className="mx-3 mt-4 rounded-xl border p-3"
            style={{
              borderColor: isPreviewMode
                ? "rgba(245, 158, 11, 0.38)"
                : "rgba(255, 84, 22, 0.35)",
              backgroundColor: "var(--ti-sidebar-badge-bg)",
            }}
          >
            <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-[var(--ti-sidebar-text-secondary)]">
              <span className="truncate">{user.display_name || user.deriv_user_id}</span>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[9.5px] font-extrabold text-white ${
                  rbacVerified ? "bg-[#16A34A]" : "bg-[#D97706]"
                }`}
              >
                {rbacVerified ? "RBAC LIVE" : "PREVIEW"}
              </span>
            </div>
            <p className="mt-1 flex items-center gap-1.5 text-[11px] text-[var(--ti-sidebar-text-muted)]">
              <ShieldAlert className="h-3.5 w-3.5 text-[#FF5416]" />
              <span className="truncate">
                {rbacVerified ? "Role: admin · Verified" : "Local UI Preview Mode"}
              </span>
            </p>
          </div>
        )}

        <nav
          ref={navRef}
          onScroll={handleNavScroll}
          className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-3 py-4"
        >
          <div>
            {!sidebarCollapsed && (
              <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--ti-sidebar-text-muted)]">
                Control Plane
              </p>
            )}
            <div className="space-y-1">{CONTROL_NAV.map(renderItem)}</div>
          </div>

          <div>
            {!sidebarCollapsed && (
              <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--ti-sidebar-text-muted)]">
                Catalog &amp; Signals
              </p>
            )}
            <div className="space-y-1">{OPERATIONS_NAV.map(renderItem)}</div>
          </div>

          <div>
            {!sidebarCollapsed && (
              <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--ti-sidebar-text-muted)]">
                Governance
              </p>
            )}
            <div className="space-y-1">{GOVERNANCE_NAV.map(renderItem)}</div>
          </div>
        </nav>

        <div
          className="shrink-0 space-y-1 border-t p-3"
          style={{ borderColor: "var(--ti-sidebar-border)" }}
        >
          <button
            type="button"
            onClick={toggleTheme}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-[var(--ti-sidebar-text-secondary)] transition hover:bg-[var(--ti-sidebar-hover)] hover:text-[var(--ti-sidebar-text-primary)] ${
              sidebarCollapsed ? "justify-center px-2" : ""
            }`}
            title="Switch Dark / Light Theme"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4 shrink-0 text-[#FF6B35]" />
            ) : (
              <Moon className="h-4 w-4 shrink-0 text-[#FF7A45]" />
            )}
            {!sidebarCollapsed && (
              <span>{theme === "dark" ? "Light Mode" : "Dark Mode"}</span>
            )}
          </button>

          <button
            type="button"
            onClick={toggleSidebar}
            className={`hidden w-full items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-[var(--ti-sidebar-text-muted)] transition hover:bg-[var(--ti-sidebar-hover)] hover:text-[var(--ti-sidebar-text-primary)] lg:flex ${
              sidebarCollapsed ? "justify-center px-2" : ""
            }`}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {sidebarCollapsed ? (
              <ChevronRight className="h-4 w-4 shrink-0" />
            ) : (
              <>
                <ChevronLeft className="h-4 w-4 shrink-0" />
                <span>Collapse</span>
              </>
            )}
          </button>
        </div>
      </aside>
    </>
  );
}
