import { Injectable } from "@nestjs/common";
import { z } from "zod";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { CCCD_PATH, PrivateFilesService } from "../media/private-files.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { zPage } from "../common/values.js";

/** Bỏ thẻ HTML khỏi chữ khách nhập (như `strip_tags` của 365sport) */
const plain = (value: string) => value.replace(/<[^>]*>/g, "").trim();

export const invoiceBody = z.object({
  companyName: z.string().trim().min(1, "Nhập tên công ty.").max(255).transform(plain),
  taxCode: z
    .string()
    .trim()
    .regex(/^\d{10}(-?\d{3})?$/, "Mã số thuế phải gồm 10 hoặc 13 chữ số."),
  address: z.string().trim().min(1, "Nhập địa chỉ.").max(500).transform(plain),
  email: z.string().trim().email("Email không hợp lệ.").max(255),
  note: z.string().trim().max(500).transform(plain).nullable().optional(),
});
export type InvoiceInput = z.infer<typeof invoiceBody>;

export const invoiceIssueBody = z.object({
  number: z.string().trim().min(1, "Nhập số hoá đơn.").max(50),
  /** Đường dẫn tệp hoá đơn đã xuất (tuỳ chọn) */
  fileUrl: z.string().trim().url("Đường dẫn tệp không hợp lệ.").max(500).nullable().optional(),
  /** Tệp hoá đơn đã tải lên (`POST /media/invoice`): ưu tiên hơn đường dẫn ngoài */
  filePath: z
    .string()
    .regex(CCCD_PATH, "Tệp hoá đơn không hợp lệ.")
    .refine((value) => value.startsWith("invoice/"), "Tệp hoá đơn không hợp lệ.")
    .nullable()
    .optional(),
});

export const invoiceRejectBody = z.object({
  reason: z.string().trim().min(1, "Nhập lý do từ chối.").max(500),
});

export const invoiceListQuery = zPage.extend({
  status: z.enum(["pending", "issued", "rejected"]).optional(),
});

type Row = Prisma.court_invoice_requestsGetPayload<{
  include: { court_bookings: { select: { code: true; buyer_name: true; total_amount: true } } };
}>;

const include = {
  court_bookings: { select: { code: true, buyer_name: true, total_amount: true } },
} as const;

/**
 * Yêu cầu hoá đơn VAT (như `InvoiceRequestController` và `InvoiceRequestService` của 365sport): khách đã đăng nhập gửi cho đơn
 * ĐÃ thanh toán của mình, mỗi đơn một yêu cầu (bị từ chối thì gửi lại trên cùng yêu cầu); admin xuất hoặc từ chối yêu cầu đang
 * chờ, khách được báo bằng thông báo trong ứng dụng.
 */
@Injectable()
export class CourtInvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: PrivateFilesService,
  ) {}

  private dto(row: Row) {
    return {
      id: Number(row.id),
      bookingId: Number(row.booking_id),
      bookingCode: row.court_bookings.code,
      buyer: row.court_bookings.buyer_name,
      totalAmount: Number(row.court_bookings.total_amount),
      companyName: row.company_name,
      taxCode: row.tax_code,
      address: row.address,
      email: row.email,
      note: row.note,
      status: row.status,
      invoiceNumber: row.invoice_number,
      invoiceFile: row.invoice_file,
      /** Tệp do admin tải lên (khách tải qua `GET /court-invoices/:id/file`) */
      hasInvoiceFile: Boolean(row.invoice_file?.startsWith("invoice/")),
      issuedAt: row.issued_at?.toISOString() ?? null,
      rejectReason: row.reject_reason,
      createdAt: row.created_at.toISOString(),
    };
  }

  /* ---------- Khách ---------- */

  async mine(user: AuthUser) {
    const rows = await this.prisma.court_invoice_requests.findMany({
      where: { customer_id: user.id },
      orderBy: { id: "desc" },
      include,
    });
    return { items: rows.map((row) => this.dto(row)) };
  }

  private async myBooking(user: AuthUser, code: string) {
    const booking = await this.prisma.court_bookings.findUnique({
      where: { code },
      select: {
        id: true,
        status: true,
        customer_id: true,
        total_amount: true,
        courts: { select: { partner_id: true } },
      },
    });
    if (!booking || booking.customer_id !== user.id) {
      throw apiError(404, "booking_not_found", "Không tìm thấy đơn đặt sân.");
    }
    return booking;
  }

  async forBooking(user: AuthUser, code: string) {
    const booking = await this.myBooking(user, code);
    const row = await this.prisma.court_invoice_requests.findUnique({
      where: { booking_id: booking.id },
      include,
    });
    if (!row) throw apiError(404, "invoice_not_found", "Đơn này chưa có yêu cầu hoá đơn.");
    return this.dto(row);
  }

  /** Gửi yêu cầu cho đơn đã thanh toán; đã có yêu cầu thì 409, trừ khi yêu cầu cũ bị từ chối (gửi lại) */
  async request(user: AuthUser, code: string, input: InvoiceInput) {
    const booking = await this.myBooking(user, code);
    if (booking.status !== "confirmed" && booking.status !== "completed") {
      throw apiError(422, "booking_not_paid", "Chỉ yêu cầu được hoá đơn cho đơn đã thanh toán.");
    }
    if (booking.total_amount <= 0n) {
      throw apiError(422, "booking_free", "Đơn 0 đồng (dùng gói nhiều buổi) không có hoá đơn.");
    }
    const existing = await this.prisma.court_invoice_requests.findUnique({
      where: { booking_id: booking.id },
      include,
    });
    if (existing && existing.status !== "rejected") {
      throw apiError(409, "invoice_exists", "Đơn này đã có yêu cầu hoá đơn.", {
        request: this.dto(existing),
      });
    }
    const data = {
      company_name: input.companyName,
      tax_code: input.taxCode,
      address: input.address,
      email: input.email,
      note: input.note || null,
      customer_id: user.id,
      partner_id: booking.courts.partner_id,
      status: "pending",
      reject_reason: null,
      updated_at: new Date(),
    };
    const saved = existing
      ? await this.prisma.court_invoice_requests.update({
          where: { id: existing.id },
          data,
          include,
        })
      : await this.prisma.court_invoice_requests.create({
          data: { ...data, booking_id: booking.id },
          include,
        });
    return this.dto(saved);
  }

  /* ---------- Admin ---------- */

  async list(query: z.infer<typeof invoiceListQuery>) {
    const where: Prisma.court_invoice_requestsWhereInput = query.status
      ? { status: query.status }
      : {};
    const [rows, total, pending] = await Promise.all([
      this.prisma.court_invoice_requests.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        include,
      }),
      this.prisma.court_invoice_requests.count({ where }),
      this.prisma.court_invoice_requests.count({ where: { status: "pending" } }),
    ]);
    return {
      items: rows.map((row) => this.dto(row)),
      total,
      page: query.page,
      limit: query.limit,
      pending,
    };
  }

  private async pendingRow(id: number) {
    const row = await this.prisma.court_invoice_requests.findUnique({
      where: { id: BigInt(id) },
      include,
    });
    if (!row) throw apiError(404, "invoice_not_found", "Không tìm thấy yêu cầu hoá đơn.");
    if (row.status !== "pending") {
      throw apiError(409, "invoice_handled", "Yêu cầu này đã được xử lý.");
    }
    return row;
  }

  /** Báo khách; lỗi khi báo không làm hỏng việc đã xử lý */
  private async notify(row: Row, title: string, body: string) {
    if (!row.customer_id) return;
    try {
      const customer = await this.prisma.customers.findUnique({
        where: { id: row.customer_id },
        select: { phone: true },
      });
      await this.prisma.court_booking_notifications.create({
        data: {
          booking_id: row.booking_id,
          customer_id: row.customer_id,
          buyer_phone: customer?.phone ?? "",
          kind: `invoice_${row.status}`,
          title,
          body,
        },
      });
    } catch {
      // Bỏ qua: việc xuất hoặc từ chối đã lưu
    }
  }

  /** Tệp hoá đơn đã xuất của khách (chỉ chủ yêu cầu), kèm tên tệp tải về */
  async fileOf(user: AuthUser, id: number) {
    const row = await this.prisma.court_invoice_requests.findFirst({
      where: { id: BigInt(id), customer_id: user.id, status: "issued" },
      include,
    });
    if (!row?.invoice_file?.startsWith("invoice/")) {
      throw apiError(404, "invoice_file_not_found", "Hoá đơn này chưa có tệp để tải.");
    }
    const file = await this.files.read(row.invoice_file);
    const ext = row.invoice_file.slice(row.invoice_file.lastIndexOf(".") + 1);
    return { ...file, filename: `hoa-don-${row.court_bookings.code}.${ext}` };
  }

  async issue(user: AuthUser, id: number, input: z.infer<typeof invoiceIssueBody>) {
    const row = await this.pendingRow(id);
    if (input.filePath) await this.files.assertExists(input.filePath);
    const updated = await this.prisma.court_invoice_requests.update({
      where: { id: row.id },
      data: {
        status: "issued",
        invoice_number: input.number,
        invoice_file: input.filePath ?? input.fileUrl ?? null,
        issued_at: new Date(),
        reject_reason: null,
        handled_by: user.id,
        updated_at: new Date(),
      },
      include,
    });
    await this.notify(
      updated,
      "Hoá đơn VAT đã sẵn sàng",
      `Hoá đơn số ${input.number} cho đơn ${updated.court_bookings.code} đã được xuất.`,
    );
    return this.dto(updated);
  }

  async reject(user: AuthUser, id: number, input: z.infer<typeof invoiceRejectBody>) {
    const row = await this.pendingRow(id);
    const updated = await this.prisma.court_invoice_requests.update({
      where: { id: row.id },
      data: {
        status: "rejected",
        reject_reason: input.reason,
        handled_by: user.id,
        updated_at: new Date(),
      },
      include,
    });
    await this.notify(
      updated,
      "Yêu cầu hoá đơn bị từ chối",
      `Đơn ${updated.court_bookings.code}: ${input.reason}`,
    );
    return this.dto(updated);
  }
}
