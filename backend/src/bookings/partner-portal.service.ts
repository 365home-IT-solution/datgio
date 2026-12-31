import { Injectable } from "@nestjs/common";
import { z } from "zod";
import type { AuthUser } from "../common/access.js";
import { bookingScope, courtScope } from "../access/court-scope.js";
import { apiError } from "../common/errors.js";
import { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { zId, zPage } from "../common/values.js";
import { courtBody } from "../courts/courts.schemas.js";
import { CourtsService } from "../courts/courts.service.js";
import { adminCreateBookingBody, zDate } from "./bookings.schemas.js";
import { BookingsService } from "./bookings.service.js";

export const portalBookingsQuery = zPage.extend({
  status: z.enum(["pending", "confirmed", "completed", "cancelled"]).optional(),
  courtId: zId.optional(),
  /** Khoảng ngày chơi */
  from: zDate.optional(),
  to: zDate.optional(),
});
/** Chủ sân chỉ sửa được thông tin hiển thị, khung giờ, giá và ẩn hiện; danh mục, đối tác, chính sách huỷ do nền tảng quản */
export const portalCourtBody = courtBody
  .pick({
    name: true,
    shortDescription: true,
    description: true,
    address: true,
    isActive: true,
    units: true,
  })
  .partial();

/** Đơn tại quầy của chủ sân: không có hoa hồng, doanh nghiệp, gói, huấn luyện viên hay tự sửa tổng tiền */
export const portalBookingBody = adminCreateBookingBody.pick({
  courtId: true,
  slots: true,
  services: true,
  buyer: true,
  note: true,
  status: true,
  paidAmount: true,
  paymentMethod: true,
});
export type PortalCourtInput = z.infer<typeof portalCourtBody>;
export type PortalBookingInput = z.infer<typeof portalBookingBody>;

export const portalCalendarQuery = z.object({ courtId: zId, date: zDate.optional() });

const INCLUDE = {
  courts: { select: { name: true } },
  // Lấy cả khung đã nhả để đơn đã huỷ vẫn cho chủ sân biết khách từng đặt giờ nào
  court_booking_slots: {
    include: { court_units: { select: { name: true } } },
    orderBy: [{ slot_date: "asc" }, { start_minute: "asc" }],
  },
  court_booking_payments: {
    where: { kind: "refund", status: { in: ["pending", "paid"] } },
    select: { amount: true, status: true },
  },
} satisfies Prisma.court_bookingsInclude;

type Row = Prisma.court_bookingsGetPayload<{ include: typeof INCLUDE }>;

const dateText = (value: Date) => value.toISOString().slice(0, 10);
const todayVietnam = () => dateText(new Date(Date.now() + 7 * 3_600_000));

/** Chỉ những gì chủ sân cần để đón khách: không có ghi chú nội bộ, ảnh biên lai hay lịch sử giao dịch */
/** Khung đang giữ của đơn; đơn đã huỷ (không còn khung nào giữ) thì trả các khung đã đặt */
const slotsOf = (row: Row) => {
  const active = row.court_booking_slots.filter((slot) => slot.status === "active");
  return active.length > 0 ? active : row.court_booking_slots;
};

const refundSum = (row: Row, status: string) =>
  row.court_booking_payments
    .filter((payment) => payment.status === status)
    .reduce((sum, payment) => sum + Number(payment.amount), 0);

const toDto = (row: Row) => ({
  id: Number(row.id),
  code: row.code,
  status: row.status,
  courtName: row.courts.name,
  buyerName: row.buyer_name,
  buyerPhone: row.buyer_phone,
  totalAmount: Number(row.total_amount),
  paidAmount: Number(row.paid_amount),
  refundedAmount: refundSum(row, "paid"),
  refundPendingAmount: refundSum(row, "pending"),
  checkedInAt: row.checked_in_at?.toISOString() ?? null,
  checkedOutAt: row.checked_out_at?.toISOString() ?? null,
  noShow: row.no_show_at !== null,
  slots: slotsOf(row).map((slot) => ({
    unitId: Number(slot.unit_id),
    unitName: slot.court_units.name,
    date: dateText(slot.slot_date),
    startMinute: slot.start_minute,
    endMinute: slot.end_minute,
  })),
});

/**
 * Khu đối tác của chủ sân. Mọi truy vấn đều lọc theo `partner_id` của tài khoản đang đăng nhập; sân hoặc đơn của đối
 * tác khác trả 404 như không tồn tại.
 */
@Injectable()
export class PartnerPortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bookings: BookingsService,
    private readonly courtsService: CourtsService,
  ) {}

  private partnerOf(user: AuthUser): string {
    if (!user.partnerId) throw apiError(403, "forbidden", "Tài khoản không thuộc đối tác.");
    return user.partnerId;
  }

  private async ownCourt(user: AuthUser, courtId: number) {
    const court = await this.prisma.courts.findFirst({
      where: { id: BigInt(courtId), partner_id: this.partnerOf(user), AND: [courtScope()] },
      select: { id: true },
    });
    if (!court) throw apiError(404, "court_not_found", "Không tìm thấy sân.");
    return court;
  }

  private async ownBooking(user: AuthUser, id: number) {
    const booking = await this.prisma.court_bookings.findFirst({
      where: {
        id: BigInt(id),
        courts: { partner_id: this.partnerOf(user) },
        AND: [bookingScope()],
      },
      select: { id: true },
    });
    if (!booking) throw apiError(404, "booking_not_found", "Không tìm thấy đơn đặt sân.");
  }

  async courts(user: AuthUser) {
    const rows = await this.prisma.courts.findMany({
      where: { partner_id: this.partnerOf(user), AND: [courtScope()] },
      orderBy: { name: "asc" },
      include: { _count: { select: { court_units: true } } },
    });
    return {
      items: rows.map((row) => ({
        id: Number(row.id),
        name: row.name,
        slug: row.slug,
        address: row.address,
        isActive: row.is_active,
        unitCount: row._count.court_units,
      })),
    };
  }

  /** Việc hôm nay và con số của tháng này */
  async overview(user: AuthUser) {
    const partnerId = this.partnerOf(user);
    const today = todayVietnam();
    const monthStart = new Date(`${today.slice(0, 7)}-01T00:00:00+07:00`);
    const own = { courts: { partner_id: partnerId }, AND: [bookingScope()] };
    const [courtCount, rows, monthBookings, pending, collected] = await Promise.all([
      this.prisma.courts.count({ where: { partner_id: partnerId, AND: [courtScope()] } }),
      this.prisma.court_bookings.findMany({
        where: {
          ...own,
          status: { in: ["pending", "confirmed", "completed"] },
          court_booking_slots: {
            some: { status: "active", slot_date: new Date(`${today}T00:00:00Z`) },
          },
        },
        include: INCLUDE,
        orderBy: { id: "asc" },
        take: 200,
      }),
      this.prisma.court_bookings.count({
        where: { ...own, status: { not: "cancelled" }, created_at: { gte: monthStart } },
      }),
      this.prisma.court_bookings.count({ where: { ...own, status: "pending" } }),
      this.prisma.court_booking_payments.groupBy({
        by: ["kind"],
        where: { court_bookings: own, status: "paid", created_at: { gte: monthStart } },
        _sum: { amount: true },
      }),
    ]);
    const sum = (kind: string) =>
      Number(collected.find((item) => item.kind === kind)?._sum.amount ?? 0);
    const firstStart = (row: Row) =>
      Math.min(
        ...row.court_booking_slots
          .filter((slot) => slot.status === "active" && dateText(slot.slot_date) === today)
          .map((slot) => slot.start_minute),
      );
    return {
      date: today,
      courtCount,
      monthBookings,
      pendingBookings: pending,
      monthRevenue: sum("payment") - sum("refund"),
      today: rows.sort((a, b) => firstStart(a) - firstStart(b)).map(toDto),
    };
  }

  async list(user: AuthUser, query: z.infer<typeof portalBookingsQuery>) {
    const range =
      query.from || query.to
        ? {
            slot_date: {
              ...(query.from && { gte: new Date(`${query.from}T00:00:00Z`) }),
              ...(query.to && { lte: new Date(`${query.to}T00:00:00Z`) }),
            },
          }
        : null;
    const where: Prisma.court_bookingsWhereInput = {
      courts: { partner_id: this.partnerOf(user) },
      AND: [bookingScope()],
      ...(query.courtId && { court_id: BigInt(query.courtId) }),
      ...(query.status && { status: query.status }),
      ...(range && { court_booking_slots: { some: { status: "active", ...range } } }),
    };
    const [total, rows] = await Promise.all([
      this.prisma.court_bookings.count({ where }),
      this.prisma.court_bookings.findMany({
        where,
        include: INCLUDE,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);
    return { items: rows.map(toDto), total, page: query.page, limit: query.limit };
  }

  /** Lưới giờ một ngày của một sân, kèm tên khách ở các ô đã đặt */
  async calendar(user: AuthUser, query: z.infer<typeof portalCalendarQuery>) {
    await this.ownCourt(user, query.courtId);
    const date = query.date ?? todayVietnam();
    const [grid, slots] = await Promise.all([
      this.bookings.availability(query.courtId, date),
      this.prisma.court_booking_slots.findMany({
        where: {
          status: "active",
          slot_date: new Date(`${date}T00:00:00Z`),
          court_units: { court_id: BigInt(query.courtId) },
          court_bookings: { status: { not: "cancelled" } },
        },
        select: {
          unit_id: true,
          start_minute: true,
          end_minute: true,
          court_bookings: { select: { code: true, buyer_name: true, status: true } },
        },
      }),
    ]);
    return {
      ...grid,
      bookings: slots.map((slot) => ({
        unitId: Number(slot.unit_id),
        startMinute: slot.start_minute,
        endMinute: slot.end_minute,
        code: slot.court_bookings.code,
        buyerName: slot.court_bookings.buyer_name,
        status: slot.court_bookings.status,
      })),
    };
  }

  /** Nhận sân: cùng quy tắc với admin, không có quyền ép ngoài khung giờ */
  async checkIn(user: AuthUser, id: number) {
    await this.ownBooking(user, id);
    await this.bookings.checkIn(user, { id });
    return { ok: true };
  }

  async checkOut(user: AuthUser, id: number) {
    await this.ownBooking(user, id);
    await this.bookings.checkOut(user, id);
    return { ok: true };
  }

  /** Chi tiết sân để sửa: thông tin, các sân chơi, khung giờ và giá */
  async court(user: AuthUser, courtId: number) {
    await this.ownCourt(user, courtId);
    return this.courtsService.get(courtId);
  }

  async updateCourt(user: AuthUser, courtId: number, input: PortalCourtInput) {
    await this.ownCourt(user, courtId);
    return this.courtsService.update(courtId, input, { userId: user.id, source: "manual" });
  }

  async previewBooking(user: AuthUser, input: PortalBookingInput) {
    await this.ownCourt(user, input.courtId);
    return this.bookings.previewForAdmin({ ...input, adjustments: [] });
  }

  async createBooking(user: AuthUser, input: PortalBookingInput) {
    await this.ownCourt(user, input.courtId);
    return this.bookings.createForAdmin(user, {
      ...input,
      adjustments: [],
      depositAmount: 0,
    });
  }
}
