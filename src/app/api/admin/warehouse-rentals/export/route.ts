import type { NextRequest } from "next/server";
import { excelDownload } from "@/features/admin/excel-download";

/** Tải nhật ký thuê dụng cụ (Excel) theo bộ lọc của trang Thuê dụng cụ */
export const GET = (request: NextRequest) =>
  excelDownload(request, "/admin/warehouse-rentals/export", ["status", "q"]);
