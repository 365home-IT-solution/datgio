import { Injectable } from "@nestjs/common";
import { apiError } from "../common/errors.js";
import { NotificationsService } from "../notifications/notifications.service.js";
import { WarehouseRentalsService } from "../warehouse/warehouse-rentals.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { BookingDiscountService } from "./booking-discount.service.js";
import type { SelfExtraInput } from "./bookings.schemas.js";
import { type BookingRow, BookingsService, dateValue, isOverlapError } from "./bookings.service.js";

/** Mã QR cho khoản phát sinh có hạn 15 phút (như `extra_charge` của 365sport) */
export const EXTRA_QR_MINUTES = 15;

/**
 * Khách (đăng nhập hoặc vãng lai) tự đặt thêm dịch vụ và khung giờ vào đơn ĐÃ THANH TOÁN (như `OrderExtraBookingService` của
 * 365sport): dịch vụ lấy giá của sân, khung giờ thêm tính giảm như đặt mới (khuyến mãi, giảm nhiều khung, cả ngày; không mã
 * giảm giá). Khoản phát sinh là phần chênh `total - paid`, khách chuyển khoản theo QR trong 15 phút; tiền về đúng số thì
 * Pay2S tự ghi nhận.
 */
@Injectable()
export class BookingSelfExtrasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bookings: BookingsService,
    private readonly discounts: BookingDiscountService,
    private readonly rentals: WarehouseRentalsService,
    private readonly notify: NotificationsService,
  ) {}

  /** Chỉ đơn đã xác nhận (đã có tiền) và chưa trả sân mới đặt thêm được */
  private assertOpen(row: BookingRow) {
    if (row.status === "pending") {
      throw apiError(409, "booking_unpaid", "Đơn hàng chưa thanh toán, không thể đặt thêm.");
    }
    if (row.status !== "confirmed" || row.checked_out_at || row.no_show_at) {
      throw apiError(409, "booking_closed", "Đơn hàng đã đóng, không thể đặt thêm.");
    }
  }

  async add(row: BookingRow, input: SelfExtraInput, holderKey: string, customerId: string | null) {
    this.assertOpen(row);
    await this.bookings.sweepExpired();

    // Dịch vụ: giá của sân (hoặc giá riêng của sân), như dịch vụ admin thêm
    const services: { id: bigint; name: string; quantity: number; unit: number }[] = [];
    for (const [index, entry] of input.services.entries()) {
      const assign = await this.prisma.court_service_assigns.findUnique({
        where: {
          court_id_service_id: { court_id: row.court_id, service_id: BigInt(entry.serviceId) },
        },
        include: { court_services: true },
      });
      if (!assign || !assign.court_services.is_active) {
        throw apiError(
          404,
          "service_not_found",
          `Dịch vụ #${index + 1} không tồn tại hoặc không khả dụng cho sân này.`,
        );
      }
      services.push({
        id: assign.service_id,
        name: assign.court_services.name,
        quantity: entry.quantity,
        unit: Math.round(Number(assign.price_override ?? assign.court_services.price)),
      });
    }
    const servicesTotal = services.reduce((sum, item) => sum + item.unit * item.quantity, 0);

    // Khung giờ thêm: cùng sân của đơn, kiểm tra trùng và giá như đặt mới, rồi tính giảm
    const prepared = input.slots.length
      ? await this.bookings.prepare(Number(row.court_id), input.slots, { allowPast: false })
      : [];
    const pricing = prepared.length
      ? await this.discounts.compute({
          courtId: row.court_id,
          partnerId:
            (
              await this.prisma.courts.findUnique({
                where: { id: row.court_id },
                select: { partner_id: true },
              })
            )?.partner_id ?? null,
          slots: prepared,
          couponCodes: undefined,
          customerId,
        })
      : null;
    const slotsFinal = pricing?.total ?? 0;
    const now = new Date();

    try {
      await this.prisma.$transaction(async (tx) => {
        if (prepared.length) {
          await this.bookings.assertSlotsFree(tx, row.court_id, prepared, holderKey);
          await tx.court_booking_slots.createMany({
            data: prepared.map((slot) => ({
              booking_id: row.id,
              unit_id: slot.unitId,
              slot_date: dateValue(slot.date),
              start_minute: slot.startMinute,
              end_minute: slot.endMinute,
              price: slot.price,
              time_slot_id: slot.timeSlotId,
            })),
          });
        }
        if (services.length) {
          for (const item of services) {
            const created = await tx.court_booking_extras.create({
              data: {
                booking_id: row.id,
                kind: "service",
                service_id: item.id,
                label: item.name,
                quantity: item.quantity,
                unit_price: item.unit,
                amount: item.unit * item.quantity,
                note: "Khách tự đặt thêm",
                created_at: now,
              },
            });
            // Dịch vụ thuê dụng cụ: kiểm tồn khả dụng, hết thì từ chối cả lượt đặt thêm
            await this.rentals.rent(
              tx,
              { id: created.id, serviceId: item.id, quantity: item.quantity },
              null,
            );
          }
        }
        await tx.court_bookings.update({
          where: { id: row.id },
          data: {
            total_amount: { increment: servicesTotal + slotsFinal },
            extra_amount: { increment: servicesTotal },
            ...(pricing && {
              promotion_discount: { increment: pricing.promotionDiscount },
              system_discount: { increment: pricing.systemDiscount },
            }),
            updated_at: now,
          },
        });
      });
    } catch (error) {
      if (isOverlapError(error)) {
        throw apiError(
          409,
          "slot_taken",
          "Khung giờ này vừa có người đặt, vui lòng chọn giờ khác.",
        );
      }
      throw error;
    }
    return this.qr(row.id);
  }

  /**
   * Tạo hoặc làm mới mã QR cho phần còn thiếu của đơn đã xác nhận (hạn 15 phút). Không còn gì để thu thì không có QR.
   * Dùng khi khách vừa đặt thêm hoặc QR cũ hết hạn.
   */
  async qr(id: bigint) {
    const row = await this.prisma.court_bookings.findUniqueOrThrow({ where: { id } });
    const diff = Number(row.total_amount) - Number(row.paid_amount);
    if (row.status !== "confirmed" || diff <= 0) {
      await this.prisma.court_bookings.update({ where: { id }, data: { extra_due_at: null } });
      return { diff: Math.max(0, diff), charge: null, booking: await this.bookings.byId(id) };
    }
    const due = new Date(Date.now() + EXTRA_QR_MINUTES * 60_000);
    await this.prisma.court_bookings.update({
      where: { id },
      data: { extra_due_at: due, updated_at: new Date() },
    });
    const charge = await this.bookings.transferById(id);
    // Chỉ báo khi khoản phát sinh mới xuất hiện, không báo lại mỗi lần khách làm mới mã QR hết hạn
    if (!row.extra_due_at || row.extra_due_at.getTime() < Date.now()) {
      await this.notify.bookingEvent(id, "extra_due", { amount: diff });
    }
    return { diff, charge, booking: await this.bookings.byId(id) };
  }
}
