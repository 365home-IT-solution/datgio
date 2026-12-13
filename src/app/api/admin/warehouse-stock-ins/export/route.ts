import type { NextRequest } from "next/server";
import { excelDownload } from "@/features/admin/excel-download";

/** Tải danh sách phiếu nhập (Excel) */
export const GET = (request: NextRequest) =>
  excelDownload(request, "/admin/warehouse-stock-ins/export", ["search", "branchId"]);
