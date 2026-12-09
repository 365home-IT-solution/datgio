import "server-only";
import type { BackendSession, CustomerUser, StaffUser } from "@/types/auth";
import { backendFetch } from "./client";

type OtpVerifyResult =
  | ({ status: "existing" } & BackendSession<CustomerUser>)
  | { status: "new"; registrationToken: string };

/** Route đăng nhập của backend (`backend/src/auth/auth.controller.ts`) */
export const backendAuth = {
  requestOtp: (phone: string, forwardedFor?: string | null) =>
    backendFetch<{ expiresIn: number; resendIn: number }>("/auth/customers/otp", {
      body: { phone },
      forwardedFor,
    }),

  verifyOtp: (phone: string, code: string, forwardedFor?: string | null) =>
    backendFetch<OtpVerifyResult>("/auth/customers/otp/verify", {
      body: { phone, code },
      forwardedFor,
    }),

  register: (
    input: {
      registrationToken: string;
      fullName: string;
      dateOfBirth: string;
      password?: string;
      referralCode?: string;
    },
    forwardedFor?: string | null,
  ) =>
    backendFetch<BackendSession<CustomerUser>>("/auth/customers/register", {
      body: input,
      forwardedFor,
    }),

  customerLogin: (phone: string, password: string, forwardedFor?: string | null) =>
    backendFetch<BackendSession<CustomerUser>>("/auth/customers/login", {
      body: { phone, password },
      forwardedFor,
    }),

  staffLogin: (login: string, password: string, forwardedFor?: string | null) =>
    backendFetch<BackendSession<StaffUser>>("/auth/staff/login", {
      body: { login, password },
      forwardedFor,
    }),

  refresh: (refreshToken: string) =>
    backendFetch<BackendSession>("/auth/refresh", { body: { refreshToken } }),
};
