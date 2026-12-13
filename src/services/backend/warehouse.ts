import "server-only";
import type {
  HandoverInput,
  StockCheck,
  StockCheckInput,
  StockCheckRow,
  StockIn,
  StockInInput,
  StockInRow,
  StockOut,
  StockOutInput,
  StockOutRow,
  WarehouseItem,
  WarehouseItemInput,
  WarehouseMovement,
  WarehouseNamed,
  WarehouseOptions,
  WarehouseSummary,
} from "@/types/warehouse";
import { backendFetch } from "./client";

const get = <T>(path: string, token: string) =>
  backendFetch<T>(path, { method: "GET", accessToken: token });
const send = <T>(method: "POST" | "PUT" | "DELETE", path: string, token: string, body?: unknown) =>
  backendFetch<T>(path, { method, body, accessToken: token });

const q = (params: Record<string, string | number | undefined>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
};

type Catalog = "units" | "categories";

/** Gọi API kho của backend (chỉ từ server, kèm token admin) */
export const warehouseApi = {
  options: (token: string) => get<WarehouseOptions>("/admin/warehouse-options", token),
  summary: (token: string) => get<WarehouseSummary>("/admin/warehouse-summary", token),

  catalog: (token: string, kind: Catalog) =>
    get<WarehouseNamed[]>(`/admin/warehouse-${kind}`, token),
  saveCatalog: (token: string, kind: Catalog, id: number | null, name: string) =>
    id === null
      ? send<WarehouseNamed>("POST", `/admin/warehouse-${kind}`, token, { name })
      : send<WarehouseNamed>("PUT", `/admin/warehouse-${kind}/${id}`, token, { name }),
  removeCatalog: (token: string, kind: Catalog, id: number) =>
    send<{ ok: true }>("DELETE", `/admin/warehouse-${kind}/${id}`, token),

  items: (token: string, params: { search?: string; categoryId?: number; lowStock?: "1" } = {}) =>
    get<WarehouseItem[]>(`/admin/warehouse-items${q(params)}`, token),
  item: (token: string, id: number) => get<WarehouseItem>(`/admin/warehouse-items/${id}`, token),
  itemQr: (token: string, id: number) =>
    get<{ id: number; sku: string; name: string; png: string }>(
      `/admin/warehouse-items/${id}/qr`,
      token,
    ),
  movements: (token: string, id: number) =>
    get<WarehouseMovement[]>(`/admin/warehouse-items/${id}/movements`, token),
  saveItem: (token: string, id: number | null, body: WarehouseItemInput) =>
    id === null
      ? send<WarehouseItem>("POST", "/admin/warehouse-items", token, body)
      : send<WarehouseItem>("PUT", `/admin/warehouse-items/${id}`, token, body),
  removeItem: (token: string, id: number) =>
    send<{ ok: true }>("DELETE", `/admin/warehouse-items/${id}`, token),

  stockIns: (token: string, params: { search?: string } = {}) =>
    get<StockInRow[]>(`/admin/warehouse-stock-ins${q(params)}`, token),
  stockIn: (token: string, id: number) => get<StockIn>(`/admin/warehouse-stock-ins/${id}`, token),
  saveStockIn: (token: string, id: number | null, body: StockInInput) =>
    id === null
      ? send<StockIn>("POST", "/admin/warehouse-stock-ins", token, body)
      : send<StockIn>("PUT", `/admin/warehouse-stock-ins/${id}`, token, body),
  removeStockIn: (token: string, id: number) =>
    send<{ ok: true }>("DELETE", `/admin/warehouse-stock-ins/${id}`, token),

  stockOuts: (token: string, params: { search?: string } = {}) =>
    get<StockOutRow[]>(`/admin/warehouse-stock-outs${q(params)}`, token),
  stockOut: (token: string, id: number) =>
    get<StockOut>(`/admin/warehouse-stock-outs/${id}`, token),
  saveStockOut: (token: string, id: number | null, body: StockOutInput) =>
    id === null
      ? send<StockOut>("POST", "/admin/warehouse-stock-outs", token, body)
      : send<StockOut>("PUT", `/admin/warehouse-stock-outs/${id}`, token, body),
  removeStockOut: (token: string, id: number) =>
    send<{ ok: true }>("DELETE", `/admin/warehouse-stock-outs/${id}`, token),

  stockChecks: (token: string, params: { search?: string } = {}) =>
    get<StockCheckRow[]>(`/admin/warehouse-stock-checks${q(params)}`, token),
  stockCheck: (token: string, id: number) =>
    get<StockCheck>(`/admin/warehouse-stock-checks/${id}`, token),
  saveStockCheck: (token: string, id: number | null, body: StockCheckInput) =>
    id === null
      ? send<StockCheck>("POST", "/admin/warehouse-stock-checks", token, body)
      : send<StockCheck>("PUT", `/admin/warehouse-stock-checks/${id}`, token, body),
  removeStockCheck: (token: string, id: number) =>
    send<{ ok: true }>("DELETE", `/admin/warehouse-stock-checks/${id}`, token),
  handover: (token: string, id: number, body: HandoverInput) =>
    send<StockCheck>("POST", `/admin/warehouse-stock-checks/${id}/handover`, token, body),
};
