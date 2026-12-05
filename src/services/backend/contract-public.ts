import "server-only";
import type { ContractPublicView } from "@/types/admin";
import { backendFetch } from "./client";

/** Hợp đồng công khai theo đường dẫn ký / chia sẻ (không cần đăng nhập) */
export const contractPublicApi = {
  signing: (token: string) =>
    backendFetch<ContractPublicView>(`/public/contracts/sign/${encodeURIComponent(token)}`, {
      method: "GET",
    }),
  sign: (token: string, body: { signerName: string; agree: true }, forwardedFor: string | null) =>
    backendFetch<{ ok: true; signedAt: string }>(
      `/public/contracts/sign/${encodeURIComponent(token)}`,
      { body, forwardedFor },
    ),
  share: (token: string, password: string | undefined, forwardedFor: string | null) =>
    backendFetch<ContractPublicView>(
      `/public/contracts/share/${encodeURIComponent(token)}${
        password ? `?password=${encodeURIComponent(password)}` : ""
      }`,
      { method: "GET", forwardedFor },
    ),
};
