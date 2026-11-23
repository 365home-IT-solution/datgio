"use client";

import { create } from "zustand";

export type AuthStep = "phone" | "password";

type AccountState = {
  /** Cửa sổ đăng nhập; `authStep` là màn hình mở đầu */
  authOpen: boolean;
  authStep: AuthStep;
  openAuth: (step?: AuthStep) => void;
  setAuthOpen: (open: boolean) => void;
};

/**
 * Trạng thái giao diện của cửa sổ đăng nhập (mở từ bất kỳ đâu bằng `openAuth()`). Phiên đăng nhập thật
 * nằm ở NextAuth: đọc bằng `useCustomer()` (`@/features/auth/use-account`).
 */
export const useAccountStore = create<AccountState>()((set) => ({
  authOpen: false,
  authStep: "phone",
  openAuth: (step = "phone") => set({ authOpen: true, authStep: step }),
  setAuthOpen: (open) => set({ authOpen: open }),
}));
