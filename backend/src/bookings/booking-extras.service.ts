import { Injectable } from "@nestjs/common";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import { WarehouseRentalsService } from "../warehouse/warehouse-rentals.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { AddSlotsInput, ExtraInput } from "./bookings.schemas.js";
import { BookingsService, dateValue, isOverlapError } from "./bookings.service.js";

/** Đơn đã huỷ, vắng mặt hoặc đã trả sân thì không thêm bớt gì nữa */
const EDITABLE = ["pending", "confirmed"];

export type ExtraDto = {
  id: number;
  kind: string;
  serviceId: number | null;
  label: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  note: string | null;
  voided: boolean;
  createdAt: string | null;
};

/**
 * Đặt thêm vào đơn đã đặt (admin): dịch vụ, phụ thu, giảm giá và khung giờ. Mọi khoản cộng vào `total_amount`; số phải
 * thu thêm là `total_amount - paid_amount` và thu bằng luồng thu tiền có sẵn (`adminCollect`).
 */
@Injectable()
export class BookingExtrasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bookings: BookingsService,
    private readonly rentals: WarehouseRentalsService,
  ) {}

  private async editable(id: number) {
    const row = await this.prisma.court_bookings.findUnique({ where: { id: BigInt(id) } });
    if (!row) throw apiError(404, "booking_not_found", "Không tìm thấy đơn đặt sân.");
    if (!EDITABLE.includes(row.status)) {
      throw apiError(409, "booking_closed", "Đơn đã đóng, không thêm bớt được nữa.");
    }
    return row;
  }

  async list(id: number) {
    const rows = await this.prisma.court_booking_extras.findMany({
      where: { booking_id: BigInt(id) },
      orderBy: { id: "asc" },
    });
    return rows.map((row): ExtraDto => ({
      id: Number(row.id),
      kind: row.kind,
      serviceId: row.service_id === null ? null : Number(row.service_id),
      label: row.label,
      quantity: row.quantity,
      unitPrice: Number(row.unit_price),
      amount: Number(row.amount),
      note: row.note,
      voided: row.voided_at !== null,
      createdAt: row.created_at?.toISOString() ?? null,
    }));
  }

  /** Dịch vụ đang bật của sân, kèm giá áp dụng (giá riêng của sân nếu có) */
  async servicesOfCourt(courtId: number) {
    const rows = await this.prisma.court_service_assigns.findMany({
      where: { court_id: BigInt(courtId), court_services: { is_active: true } },
      include: { court_services: true },
      orderBy: { court_services: { sort_order: "asc" } },
    });
    return rows.map((row) => ({
      id: Number(row.service_id),
      name: row.court_services.name,
      unit: row.court_services.unit,
      price: Math.round(Number(row.price_override ?? row.court_services.price)),
    }));
  }

  async services(id: number) {
    const booking = await this.prisma.court_bookings.findUnique({
      where: { id: BigInt(id) },
      select: { court_id: true },
    });
    if (!booking) throw apiError(404, "booking_not_found", "Không tìm thấy đơn đặt sân.");
    return this.servicesOfCourt(Number(booking.court_id));
  }

  async add(user: AuthUser, id: number, input: ExtraInput) {
    const booking = await this.editable(id);
    let data: {
      kind: string;
      label: string;
      quantity: number;
      unit: number;
      serviceId: bigint | null;
    };
    if (input.kind === "service") {
      const assign = await this.prisma.court_service_assigns.findUnique({
        where: {
          court_id_service_id: { court_id: booking.court_id, service_id: BigInt(input.serviceId) },
        },
        include: { court_services: true },
      });
      if (!assign || !assign.court_services.is_active) {
        throw apiError(404, "service_not_found", "Dịch vụ này không có ở sân của đơn.");
      }
      data = {
        kind: "service",
        label: assign.court_services.name,
        quantity: input.quantity,
        unit: Math.round(Number(assign.price_override ?? assign.court_services.price)),
        serviceId: assign.service_id,
      };
    } else {
      data = {
        kind: input.kind,
        label: input.label,
        quantity: 1,
        unit: input.amount,
        serviceId: null,
      };
    }
    const amount = (data.kind === "discount" ? -1 : 1) * data.unit * data.quantity;
    const total = Number(booking.total_amount) + amount;
    if (total < 0) throw apiError(400, "extra_negative", "Giảm giá lớn hơn tổng tiền của đơn.");
    // Như 365sport: giảm giá làm tổng tiền thấp hơn số đã thu thì tự ghi khoản hoàn chờ xử lý cho phần dư
    const paid = Number(booking.paid_amount);
    const refundDue = Math.max(0, paid - total);
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const created = await tx.court_booking_extras.create({
        data: {
          booking_id: booking.id,
          kind: data.kind,
          service_id: data.serviceId,
          label: data.label,
          quantity: data.quantity,
          unit_price: data.unit,
          amount,
          note: input.note ?? null,
          created_by: user.id,
          created_at: now,
        },
      });
      // Dịch vụ thuê dụng cụ: khoá vật tư, kiểm tồn khả dụng rồi ghi lượt mượn
      await this.rentals.rent(
        tx,
        { id: created.id, serviceId: data.serviceId, quantity: data.quantity },
        user.id,
      );
      await tx.court_bookings.update({
        where: { id: booking.id },
        data: {
          total_amount: { increment: amount },
          extra_amount: { increment: amount },
          ...(refundDue > 0 && { paid_amount: total }),
          updated_at: now,
        },
      });
      if (refundDue > 0) {
        await tx.court_booking_payments.create({
          data: {
            booking_id: booking.id,
            kind: "refund",
            method: null,
            amount: refundDue,
            status: "pending",
            note: "Hoàn phần dư do giảm giá",
            created_by: user.id,
            created_at: now,
            updated_at: now,
          },
        });
      }
    });
    return this.bookings.byId(booking.id);
  }

  async remove(id: number, extraId: number) {
    const booking = await this.editable(id);
    const extra = await this.prisma.court_booking_extras.findFirst({
      where: { id: BigInt(extraId), booking_id: booking.id, voided_at: null },
    });
    if (!extra) throw apiError(404, "extra_not_found", "Không tìm thấy khoản phát sinh.");
    const amount = Number(extra.amount);
    if (Number(booking.total_amount) - amount < Number(booking.paid_amount)) {
      throw apiError(
        409,
        "extra_already_paid",
        "Khoản này đã được thu. Hoàn tiền cho khách trước khi gỡ.",
      );
    }
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.court_booking_extras.update({ where: { id: extra.id }, data: { voided_at: now } });
      // Gỡ dịch vụ thuê dụng cụ: dụng cụ được trả lại kho
      await this.rentals.releaseExtras(tx, [extra.id]);
      await tx.court_bookings.update({
        where: { id: booking.id },
        data: {
          total_amount: { decrement: amount },
          extra_amount: { decrement: amount },
          updated_at: now,
        },
      });
    });
    return this.bookings.byId(booking.id);
  }

  /** Thêm khung giờ vào đơn: cùng cơ sở của đơn, kiểm tra trùng và khoá như lúc đặt, giá theo bảng giá */
  async addSlots(user: AuthUser, id: number, input: AddSlotsInput) {
    const booking = await this.editable(id);
    await this.bookings.sweepExpired();
    const prepared = await this.bookings.prepare(Number(booking.court_id), input.slots, {
      allowPast: false,
    });
    const added = prepared.reduce((sum, slot) => sum + slot.price, 0);
    const holderKey = `admin:${user.id}`;
    try {
      await this.prisma.$transaction(async (tx) => {
        await this.bookings.assertSlotsFree(tx, booking.court_id, prepared, holderKey);
        await tx.court_booking_slots.createMany({
          data: prepared.map((slot) => ({
            booking_id: booking.id,
            unit_id: slot.unitId,
            slot_date: dateValue(slot.date),
            start_minute: slot.startMinute,
            end_minute: slot.endMinute,
            price: slot.price,
            time_slot_id: slot.timeSlotId,
          })),
        });
        await tx.court_bookings.update({
          where: { id: booking.id },
          data: { total_amount: { increment: added }, updated_at: new Date() },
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
    return this.bookings.byId(booking.id);
  }
}
