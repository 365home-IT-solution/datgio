import "server-only";
import type { PartnerSubscriptionInfo, SubscriptionPayment, SubscriptionPlan } from "@/types/admin";
import { backendFetch } from "./client";

export type PartnerSignupInput = {
  name: string;
  partnerType: "court" | "homestay";
  representativeName: string;
  phone: string;
  email: string | null;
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
      accessToken: token,
    }),
  signup: (body: PartnerSignupInput, forwardedFor: string | null) =>
    backendFetch<{ ok: true }>("/partner-signups", { body, forwardedFor }),
  publicPlans: () => backendFetch<SubscriptionPlan[]>("/partner-signups/plans", { method: "GET" }),
};
