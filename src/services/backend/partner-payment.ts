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
export const partnerPaymentApi = {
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
