import "server-only";
import { env } from "@/config/env";
import type {
  AdminFundDetail,
  AdminFundPage,
  FundDetail,
  FundInput,
  FundMessage,
  FundSummary,
} from "@/types/fund";
import { BackendError, backendFetch } from "./client";

const query = (params: Record<string, string | number | undefined>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
};

const get = <T>(path: string, accessToken: string) =>
  backendFetch<T>(path, { method: "GET", accessToken });
const post = <T>(path: string, accessToken: string, body?: unknown) =>
  backendFetch<T>(path, { method: "POST", body, accessToken });

/** Gọi API quỹ nhóm của backend (chỉ từ server, kèm token) */
export const fundApi = {
  mine: (token: string) => get<{ led: FundSummary[]; joined: FundSummary[] }>("/funds", token),
  create: (token: string, body: FundInput) => post<FundSummary>("/funds", token, body),
  get: (token: string, code: string) => get<FundDetail>(`/funds/${code}`, token),
  join: (token: string, code: string) =>
    post<{ status: string; created: boolean }>(`/funds/${code}/join`, token),
  decideMember: (
    token: string,
    code: string,
    memberId: number,
    decision: "approved" | "rejected",
  ) => post<{ status: string }>(`/funds/${code}/members/${memberId}/decide`, token, { decision }),
  decideContribution: (
    token: string,
    code: string,
    id: number,
    decision: "confirmed" | "rejected",
  ) =>
    post<{ status: string; collectedAmount: number }>(
      `/funds/${code}/contributions/${id}/decide`,
      token,
      { decision },
    ),
  close: (token: string, code: string) => post<{ ok: true }>(`/funds/${code}/close`, token),
  messages: (token: string, code: string, params: { afterId?: number } = {}) =>
    get<{ items: FundMessage[] }>(`/funds/${code}/messages${query(params)}`, token),
  sendMessage: (token: string, code: string, body: string) =>
    post<FundMessage>(`/funds/${code}/messages`, token, { body }),

  /** Gửi biên lai góp quỹ (multipart: số tiền và ảnh) */
  contribute: async (token: string, code: string, amount: number, file: File) => {
    const body = new FormData();
    body.append("amount", String(amount));
    body.append("file", file, file.name);
    let response: Response;
    try {
      response = await fetch(`${env.backendUrl}/funds/${code}/contributions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(60_000),
      });
    } catch {
      throw new BackendError(503, "backend_unreachable", "Không kết nối được máy chủ datgio.vn.");
    }
    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const error = (data ?? {}) as { code?: unknown; message?: unknown };
      throw new BackendError(
        response.status,
        typeof error.code === "string" ? error.code : "upload_failed",
        typeof error.message === "string" ? error.message : "Không gửi được biên lai.",
      );
    }
    return data as { id: number; status: string };
  },

  /** Phản hồi gốc của backend (ảnh biên lai) để route chuyển tiếp cho trình duyệt */
  receipt: async (token: string, code: string, id: number): Promise<Response> => {
    try {
      return await fetch(`${env.backendUrl}/funds/${code}/contributions/${id}/receipt`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      throw new BackendError(503, "backend_unreachable", "Không kết nối được máy chủ datgio.vn.");
    }
  },

  adminList: (token: string, params: { search?: string; status?: string; page?: number }) =>
    get<AdminFundPage>(`/admin/funds${query(params)}`, token),
  adminGet: (token: string, id: number) => get<AdminFundDetail>(`/admin/funds/${id}`, token),
};
