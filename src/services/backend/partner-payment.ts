import "server-only";
import type { BankAccount, CourtSettlementList } from "@/types/admin";
import { backendFetch } from "./client";

export type OwnBankAccountInput = {
  bankCode: string;
  bankBin: string;
  accountNumber: string;
  accountHolder: string;
  note: string | null;
};

/** Tài khoản nhận tiền chuyển khoản do đối tác tự khai báo (API `partner/bank-account`) */
/** Trạng thái khoá PayOS của đối tác (API `partner/payos`); không bao giờ có khoá bí mật */
export type PayosSetup = {
  configured: boolean;
  isActive: boolean;
  clientIdHint: string | null;
  platformFallback: boolean;
};

export const partnerPaymentApi = {
  payos: (token: string) =>
    backendFetch<PayosSetup>("/partner/payos", { method: "GET", accessToken: token }),
  savePayos: (
    token: string,
    body: { clientId?: string; apiKey?: string; checksumKey?: string; isActive: boolean },
  ) => backendFetch<PayosSetup>("/partner/payos", { method: "PUT", body, accessToken: token }),
  removePayos: (token: string) =>
    backendFetch<PayosSetup>("/partner/payos", { method: "DELETE", accessToken: token }),
  get: (token: string) =>
    backendFetch<BankAccount | null>("/partner/bank-account", {
      method: "GET",
      accessToken: token,
    }),
  /** Bảng đối soát hoa hồng của tôi (API `partner/settlements`) */
  settlements: (token: string) =>
    backendFetch<CourtSettlementList>("/partner/settlements?limit=24", {
      method: "GET",
      accessToken: token,
    }),
  save: (token: string, body: OwnBankAccountInput) =>
    backendFetch<BankAccount>("/partner/bank-account", {
      method: "PUT",
      body,
      accessToken: token,
    }),
};
