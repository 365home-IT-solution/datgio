import "server-only";
import type { PartnerSubscriptionInfo, SubscriptionPayment, SubscriptionPlan } from "@/types/admin";
import { backendFetch } from "./client";

export type PartnerSignupInput = {
  name: string;
  partnerType: "court" | "homestay";
  representativeName: string;
  phone: string;
  email: string;
  address: string | null;
  note: string | null;
};

/** Gói dịch vụ của đối tác (API `partner/subscription`) và đăng ký đối tác công khai (API `partner-signups`) */
export const partnerSubscriptionApi = {
  mine: (token: string) =>
    backendFetch<PartnerSubscriptionInfo>("/partner/subscription", {
      method: "GET",
      accessToken: token,
    }),
  checkout: (token: string, body: { planId: number; periods: number }) =>
    backendFetch<SubscriptionPayment>("/partner/subscription/checkout", {
      body,
      accessToken: token,
    }),
  cancel: (token: string, id: number) =>
    backendFetch<{ ok: true }>(`/partner/subscription/payments/${id}/cancel`, {
      method: "POST",
      accessToken: token,
    }),
  signup: (body: PartnerSignupInput, forwardedFor: string | null) =>
    backendFetch<{ ok: true; token: string }>("/partner-signups", { body, forwardedFor }),
  signupStatus: (token: string) =>
    backendFetch<{
      name: string;
      status: "pending" | "approved" | "rejected";
      submittedAt: string | null;
      verifiedAt: string | null;
      rejectReason: string | null;
    }>(`/partner-signups/status/${encodeURIComponent(token)}`, { method: "GET" }),
  publicPlans: () => backendFetch<SubscriptionPlan[]>("/partner-signups/plans", { method: "GET" }),
};
