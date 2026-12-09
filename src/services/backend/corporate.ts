import "server-only";
import type {
  CorporateAccount,
  CorporateEmployee,
  CorporateInput,
  CorporateStatement,
} from "@/types/corporate";
import { backendFetch } from "./client";

const get = <T>(path: string, token: string) =>
  backendFetch<T>(path, { method: "GET", accessToken: token });
const send = <T>(method: "POST" | "PUT" | "DELETE", path: string, token: string, body?: unknown) =>
  backendFetch<T>(path, { method, body, accessToken: token });

const BASE = "/admin/court-corporate";

/** Gọi API khách doanh nghiệp của backend (chỉ từ server, kèm token admin) */
export const corporateApi = {
  list: (token: string, params: { search?: string; status?: string } = {}) => {
    const search = new URLSearchParams();
    if (params.search) search.set("search", params.search);
    if (params.status) search.set("status", params.status);
    const text = search.toString();
    return get<CorporateAccount[]>(`${BASE}${text ? `?${text}` : ""}`, token);
  },
  options: (token: string) => get<CorporateAccount[]>(`${BASE}/options`, token),
  get: (token: string, id: number) => get<CorporateAccount>(`${BASE}/${id}`, token),
  save: (token: string, id: number | null, body: CorporateInput) =>
    id === null
      ? send<CorporateAccount>("POST", BASE, token, body)
      : send<CorporateAccount>("PUT", `${BASE}/${id}`, token, body),
  remove: (token: string, id: number) => send<{ ok: true }>("DELETE", `${BASE}/${id}`, token),
  employees: (token: string, id: number) =>
    get<CorporateEmployee[]>(`${BASE}/${id}/employees`, token),
  addEmployee: (token: string, id: number, phone: string) =>
    send<CorporateEmployee>("POST", `${BASE}/${id}/employees`, token, { phone }),
  removeEmployee: (token: string, id: number, employeeId: number) =>
    send<{ ok: true }>("DELETE", `${BASE}/${id}/employees/${employeeId}`, token),
  statement: (token: string, id: number) =>
    get<CorporateStatement>(`${BASE}/${id}/statement`, token),
  closeCycle: (token: string, id: number) =>
    send<CorporateAccount>("POST", `${BASE}/${id}/close-cycle`, token),
};
