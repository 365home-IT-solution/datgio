import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adminApi } from "@/services/backend/admin";
import { adminTokenOrNull } from "@/features/admin/admin-api";
import { BackendError } from "@/services/backend/client";

const error = (status: number, message: string) =>
  NextResponse.json({ message }, { status, headers: { "Cache-Control": "no-store" } });

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const filters = z.object({
  status: z.enum(["pending", "confirmed", "completed", "cancelled", "no_show"]).optional(),
  courtId: z.coerce.number().int().positive().optional(),
  date: date.optional(),
  from: date.optional(),
  to: date.optional(),
  q: z.string().trim().max(100).optional(),
  cancelRequest: z.literal("pending").optional(),
  method: z.enum(["cash", "bank_transfer", "payos"]).optional(),
  hasServices: z.literal("1").optional(),
  slots: z.enum(["1", "2", "3"]).optional(),
  payment: z.enum(["unpaid", "partial", "paid", "refund"]).optional(),
  createdFrom: date.optional(),
  createdTo: date.optional(),
  format: z.enum(["csv", "xlsx", "accounting"]).default("xlsx"),
  ids: z
    .string()
    .regex(/^\d+(,\d+){0,199}$/)
    .optional(),
});

/**
 * Tải danh sách đơn đặt sân (Excel .xlsx, hoặc `format=csv`) theo bộ lọc của trang danh sách. Trình duyệt không cầm token
 * backend nên đi qua route này: kiểm tra quyền admin rồi lấy file từ backend.
 */
export async function GET(request: NextRequest) {
  const token = await adminTokenOrNull();
  if (!token) return error(401, "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");

  const parsed = filters.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return error(400, "Bộ lọc chưa hợp lệ.");

  try {
    const file = await adminApi.courtBookingsExport(token, parsed.data);
    const common = {
      "Content-Disposition": `attachment; filename="${file.filename}"`,
      "Cache-Control": "private, no-store",
      // Báo cho trang biết file bị cắt ở 5.000 đơn
      "X-Export-Truncated": file.truncated ? "1" : "0",
    };
    if (file.xlsx) {
      return new NextResponse(Buffer.from(file.xlsx, "base64"), {
        headers: {
          ...common,
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        },
      });
    }
    return new NextResponse(file.csv ?? "", {
      headers: { ...common, "Content-Type": "text/csv; charset=utf-8" },
    });
  } catch (cause) {
    if (cause instanceof BackendError) return error(cause.status, cause.message);
    throw cause;
  }
}
