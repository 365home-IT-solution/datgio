import "server-only";
import { loadAdmin } from "./admin-api";
import type { HrOptions } from "./components/hr-employee-dialog";

export const one = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

/** Tháng hiện tại theo giờ Việt Nam, dạng `YYYY-MM` */
export const thisMonth = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()).slice(0, 7);

/** Tháng hợp lệ từ tham số URL, không thì tháng hiện tại */
export const pickMonth = (value: string | undefined) =>
  value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : thisMonth();

/** Lùi hoặc tiến `delta` tháng */
export function shiftMonth(month: string, delta: number) {
  const [year, index] = month.split("-").map(Number) as [number, number];
  const total = year * 12 + (index - 1) + delta;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

/** Đối tác, danh mục và mẫu lương dùng cho các hộp thoại nhân sự */
export async function loadHrOptions(): Promise<HrOptions> {
  return loadAdmin(async (api, token) => {
    const [
      partners,
      departments,
      positions,
      salaryTypes,
      allowanceTypes,
      deductionTypes,
      templates,
    ] = await Promise.all([
      api.settlementPartners(token),
      api.hrCatalog(token, "departments", {}),
      api.hrCatalog(token, "positions", {}),
      api.hrCatalog(token, "salary-types", {}),
      api.hrCatalog(token, "allowance-types", {}),
      api.hrCatalog(token, "deduction-types", {}),
      api.hrTemplates(token, {}),
    ]);
    return {
      partners: partners.map((p) => ({ id: p.id, name: p.name })),
      departments: departments.items,
      positions: positions.items,
      salaryTypes: salaryTypes.items,
      allowanceTypes: allowanceTypes.items,
      deductionTypes: deductionTypes.items,
      templates: templates.items,
    };
  });
}
