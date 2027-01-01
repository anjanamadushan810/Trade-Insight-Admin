"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { UserProfileDto } from "@/types/admin";

interface AdminAuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: UserProfileDto | null;
  rbacVerified: boolean;
  adminSub: string | null;
  isPreviewMode: boolean;
  hydrated: boolean;
  setHydrated: (hydrated: boolean) => void;
  setAdminSession: (params: {
    accessToken: string;
    refreshToken: string | null;
    user: UserProfileDto;
    adminSub: string | null;
  }) => void;
  setPreviewSession: () => void;
  clearSession: () => void;
}

const PREVIEW_ADMIN_USER: UserProfileDto = {
  id: 0,
  deriv_user_id: "ADMIN_PREVIEW",
  email: "admin-preview@tradeinsight.local",
  display_name: "Admin UI Preview",
  role: "admin",
  is_active: true,
  active_account: null,
  accounts: [],
  needs_reconnect: false,
};

export const useAdminAuthStore = create<AdminAuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      rbacVerified: false,
      adminSub: null,
      isPreviewMode: false,
      hydrated: false,
      setHydrated: (hydrated) => set({ hydrated }),
      setAdminSession: ({ accessToken, refreshToken, user, adminSub }) =>
        set({
          accessToken,
          refreshToken,
          user,
          rbacVerified: true,
          adminSub,
          isPreviewMode: false,
        }),
      setPreviewSession: () =>
        set({
          accessToken: null,
          refreshToken: null,
          user: PREVIEW_ADMIN_USER,
          rbacVerified: false,
          adminSub: "preview-local",
          isPreviewMode: true,
        }),
      clearSession: () =>
        set({
          accessToken: null,
          refreshToken: null,
          user: null,
          rbacVerified: false,
          adminSub: null,
          isPreviewMode: false,
        }),
    }),
    {
      name: "ti-admin-auth-v1",
      partialize: (state) => ({
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        user: state.user,
        rbacVerified: state.rbacVerified,
        adminSub: state.adminSub,
        isPreviewMode: state.isPreviewMode,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    }
  )
);
