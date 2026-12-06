import type { NextRequest } from "next/server";
import { excelDownload } from "@/features/admin/excel-download";

/** Tải danh sách vật tư (Excel) theo bộ lọc của trang Vật tư */
export const GET = (request: NextRequest) =>
  excelDownload(request, "/admin/warehouse-items/export", ["search", "categoryId", "lowStock"]);
