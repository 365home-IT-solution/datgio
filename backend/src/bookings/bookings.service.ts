import { NotificationsService } from "../notifications/notifications.service.js";
import { bookingScope } from "../access/court-scope.js";
import { WarehouseRentalsService } from "../warehouse/warehouse-rentals.service.js";
import { MembershipService } from "../customers/membership.service.js";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { HttpException, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { AuthUser } from "../common/access.js";
import { normalizePhone } from "../auth/credentials.js";
import { apiError } from "../common/errors.js";
import { Prisma } from "../generated/prisma/client.js";
import type { Env } from "../config/env.js";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  overlapWhere,
  overlaps,
  priceOf,
  type PricingTable,
  quoteSlot,
  slotsOn,
  weekdayOf,
  assertSlotRange,
} from "./booking-pricing.js";
import {
  DEFAULT_REFUND_PERCENT,
  readTiers,
  refundAmountFor,
  refundPercentFor,
} from "./booking-cancellation.js";
import {
  CUSTOMER_MAX_RESCHEDULES,
  CUSTOMER_MIN_LEAD_MINUTES,
  shiftSlots,
} from "./booking-reschedule.js";
import { accountingToXlsx, bookingsToCsv, bookingsToXlsx } from "./booking-export.js";
import { isBlocked } from "./court-blocks.js";
import { type OrderPricing, BookingDiscountService } from "./booking-discount.service.js";
import type { DiscountSlot } from "./booking-discounts.js";
import { type AppliedCoupon, CourtCouponsService } from "./court-coupons.service.js";
import { CourtCoachService, type CoachPlan } from "./court-coach.service.js";
import { CorporateService } from "./corporate.service.js";
import { CourtPackagesService } from "./court-packages.service.js";
import { CourtWaitlistService } from "./court-waitlist.service.js";
import { loadBoardRules } from "./price-board-rules.js";
import type {
  AdminCreateBookingInput,
  AdminExportQuery,
  AdminPricingInput,
  AdminListQuery,
  CreateBookingInput,
  GuestCreateInput,
  GuestUpdateInput,
  RescheduleInput,
  SeriesCreateInput,
  SeriesListQuery,
  PaymentListQuery,
  WeatherRescheduleInput,
  SlotInput,
} from "./bookings.schemas.js";
import {
  type BankAccount,
  type PaymentMethod,
  type TransferInfo,
  vietQrUrl,
} from "./payment-transfer.js";
import { PayosService } from "./payos.service.js";

/** Múi giờ nghiệp vụ: giờ Việt Nam (UTC+7, không có giờ mùa hè) */
const VN_OFFSET_MS = 7 * 3600_000;
/** Giữ chỗ tạm khi đang chọn khung giờ: 15 phút (hạn thanh toán của đơn: PayOS 15 phút, chuyển khoản 60 phút, xem `payMinutesFor`) */
export const HOLD_MINUTES = 15;
/** Admin đang chọn ô khi tạo đơn: giữ ngắn như `TimeslotHold` của 365sport, trang tạo đơn tự làm mới khi còn mở */
export const ADMIN_HOLD_MINUTES = 5;
/** Đặt trước tối đa 90 ngày */
/** Phần trăm tiền cọc cần trả để giữ chỗ (100 = trả đủ). Cấu hình theo sân sẽ làm sau cùng với thanh toán. */
const DEPOSIT_PERCENT = 100;
/** Mỗi số điện thoại của khách vãng lai giữ tối đa chừng này đơn chờ thanh toán cùng lúc */
/** Giới hạn đặt liên tục theo IP (như `BookingRateLimiter` của 365sport) */
const MAX_PENDING_PER_IP = 3;
const COOLDOWN_SECONDS = 20;
/** Hạn thanh toán của đơn chuyển khoản: 60 phút (như 365sport) */
export const PAYMENT_MINUTES = 60;
/** Hạn thanh toán của đơn PayOS: 15 phút, khách được chuyển thẳng sang trang PayOS (như 365sport) */
export const PAYOS_MINUTES = 15;

/** Số đơn tối đa của một lần xuất file */
const EXPORT_LIMIT = 5000;

/** Nhận sân được từ chừng này phút trước giờ chơi đầu tiên */
const CHECKIN_EARLY_MINUTES = 30;

const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

const BOOKING_INCLUDE = {
  courts: {
    select: { id: true, name: true, slug: true, cancellation_tiers: true, partner_id: true },
  },
  court_booking_slots: {
    orderBy: [{ slot_date: "asc" }, { start_minute: "asc" }],
    include: { court_units: { select: { id: true, name: true } } },
  },
  court_booking_payments: { orderBy: { id: "asc" } },
} satisfies Prisma.court_bookingsInclude;

export type BookingRow = Prisma.court_bookingsGetPayload<{ include: typeof BOOKING_INCLUDE }>;

/** Chính sách thời tiết chỉ áp cho đơn có khung giờ từ hôm nay đến số ngày tới này (như WeatherPolicyService) */
const WEATHER_NEAR_FUTURE_DAYS = 3;

export type BookingDto = {
  id: number;
  code: string;
  status: string;
  source: string;
  court: { id: number; name: string; slug: string };
  buyer: { name: string; phone: string; email: string | null };
  slots: {
    id: number;
    unitId: number;
    unitName: string;
    date: string;
    startMinute: number;
    endMinute: number;
    price: number;
    status: string;
  }[];
  totalAmount: number;
  depositAmount: number;
  paidAmount: number;
  note: string | null;
  adminNote: string | null;
  expiresAt: string | null;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  /** Tổng khoản phát sinh (dịch vụ, phụ thu, giảm giá), đã nằm trong totalAmount */
  extraAmount: number;
  /** Biên lai chuyển khoản: null chưa có, pending chờ duyệt, rejected bị từ chối, approved đã duyệt */
  bankTransferStatus: string | null;
  /** Đường dẫn ảnh biên lai (riêng tư, chỉ admin xem) */
  paymentProof: string | null;
  /** Số tiền đã giảm bởi mã giảm giá và các mã đã áp */
  couponDiscount: number;
  promotionDiscount: number;
  systemDiscount: number;
  coupons: { code: string; name: string; type: string; value: number; discountAmount: number }[];
  teamName: string | null;
  description: string | null;
  /** Hoa hồng cho người giới thiệu: phần trăm và số tiền theo tổng tiền hiện tại */
  rescheduleCount: number;
  rescheduledAt: string | null;
  /** Cách xử lý do thời tiết (refund hoặc reschedule), nếu có */
  weatherResolution: string | null;
  /** Chuỗi đặt định kỳ mà đơn thuộc về, nếu có */
  seriesId: number | null;
  /** Trạng thái thanh toán: chưa thu, thu một phần, đã thu đủ, hoàn tiền chờ xử lý, đã hoàn tiền, không thu (đơn đã huỷ) */
  paymentStatus: "unpaid" | "partial" | "paid" | "refund_pending" | "refunded" | "none";
  /** Yêu cầu huỷ của khách (admin duyệt hoặc từ chối); null = chưa từng gửi */
  cancelRequest: {
    status: "pending" | "approved" | "rejected";
    requestedAt: string | null;
    reason: string | null;
    reviewedAt: string | null;
    note: string | null;
  } | null;
  /** Tiền hoàn nếu huỷ ngay bây giờ (đơn đã xác nhận); null = không áp dụng */
  refundPreview: { percent: number; amount: number } | null;
  payments: {
    id: number;
    kind: string;
    method: string | null;
    amount: number;
    status: string;
    paidAt: string | null;
  }[];
  createdAt: string | null;
};

export const dateText = (value: Date) => value.toISOString().slice(0, 10);

type CalendarState = "free" | "booked" | "held" | "blocked" | "past";

/** 540 → "09:00" */
const formatClock = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

/** Cộng `days` ngày vào "YYYY-MM-DD" */
const addDaysText = (date: string, days: number) => {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
};

/**
 * Các dòng (ngày, phút) quy về trục phút của `date`: dòng hôm trước lùi 1440 (đơn qua đêm chiếm đầu ngày này), dòng hôm
 * sau tiến 1440 (cho ô qua đêm của ngày này).
 */
function relativeTo<T extends { slot_date: Date; start_minute: number; end_minute: number }>(
  list: T[],
  date: string,
): T[] {
  const prev = addDaysText(date, -1);
  const next = addDaysText(date, 1);
  const out: T[] = [];
  for (const item of list) {
    const day = dateText(item.slot_date);
    const offset = day === date ? 0 : day === prev ? -1440 : day === next ? 1440 : null;
    if (offset === null) continue;
    out.push({
      ...item,
      start_minute: item.start_minute + offset,
      end_minute: item.end_minute + offset,
    });
  }
  return out;
}

export const dateValue = (text: string) => new Date(`${text}T00:00:00Z`);

/** Giờ Việt Nam hiện tại: ngày (YYYY-MM-DD) và phút từ 0 giờ */
export function vietnamNow(now = new Date()) {
  const local = new Date(now.getTime() + VN_OFFSET_MS);
  return {
    date: local.toISOString().slice(0, 10),
    minute: local.getUTCHours() * 60 + local.getUTCMinutes(),
  };
}

/** Thời điểm (UTC) của `minute` trong ngày `date` theo giờ Việt Nam */
export const slotInstant = (date: string, minute: number) =>
  new Date(dateValue(date).getTime() + minute * 60_000 - VN_OFFSET_MS);

/** Lỗi vi phạm ràng buộc loại trừ của database: hai người cùng đặt một khung giờ */
export function isOverlapError(error: unknown): boolean {
  const text = error instanceof Error ? `${error.message} ${JSON.stringify(error)}` : String(error);
  return /no_overlap|23P01|exclusion constraint/i.test(text);
}

/** Mã ổn định và thông báo tiếng Việt của một lỗi nghiệp vụ (để báo lý do từng buổi của chuỗi) */
function describeError(error: unknown): { code: string; message: string } {
  const body = (
    error as { getResponse?: () => { code?: string; message?: string } }
  ).getResponse?.();
  return {
    code: body?.code ?? "unavailable",
    message: body?.message ?? "Không đặt được ngày này.",
  };
}

const newCode = (date: string) =>
  `S${date.slice(2).replaceAll("-", "")}${Array.from(randomBytes(5), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("")}`;

/** Dùng để huỷ (rollback) transaction khi chỉ xem trước đổi giờ */
class DryRunDone extends Error {}

/** Cột lưu các khoản giảm giá của đơn */
function pricingFields(pricing: OrderPricing) {
  const any = pricing.promotionDiscount + pricing.systemDiscount + pricing.couponDiscount > 0;
  if (!any) return {};
  return {
    promotion_discount: pricing.promotionDiscount,
    system_discount: pricing.systemDiscount,
    coupon_discount: pricing.couponDiscount,
    coupon_codes: pricing.coupons.map((item) => ({
      code: item.code,
      name: item.name,
      type: item.type,
      value: item.value,
      discountAmount: item.discountAmount,
    })),
    discount_details: { promotions: pricing.promotions, system: pricing.system },
  };
}

export type PreparedSlot = {
  unitId: bigint;
  date: string;
  startMinute: number;
  endMinute: number;
  price: number;
  /** Mã khung giờ (court_time_slots) đã chọn */
  timeSlotId: bigint;
};

/**
 * Đặt sân: giờ trống, báo giá theo bảng giá, giữ chỗ tạm, tạo / huỷ đơn.
 * Chống đặt trùng ở hai lớp: kiểm tra trong transaction (để báo lỗi rõ) và ràng buộc loại trừ của database
 * (`court_booking_slots_no_overlap`, `court_slot_holds_no_overlap`) cho trường hợp hai yêu cầu chạy cùng lúc.
 */
@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
    private readonly coupons: CourtCouponsService,
    private readonly discounts: BookingDiscountService,
    private readonly waitlist: CourtWaitlistService,
    private readonly packages: CourtPackagesService,
    private readonly membership: MembershipService,
    private readonly payos: PayosService,
    private readonly corporate: CorporateService,
    private readonly coach: CourtCoachService,
    private readonly rentals: WarehouseRentalsService,
    private readonly notify: NotificationsService,
  ) {}

  /* ---------- Bảng giá và dọn dẹp ---------- */

  /** Khung giờ và giá của từng sân chơi đang bật (mỗi sân chơi có khung giờ riêng, như `room_time_slots` của 365sport) */
  async pricingByUnit(courtId: bigint) {
    const court = await this.prisma.courts.findFirst({
      where: { id: courtId, deleted_at: null, is_active: true },
      select: { id: true, name: true, partner_id: true },
    });
    if (!court) throw apiError(404, "court_not_found", "Không tìm thấy sân.");

    const units = await this.prisma.court_units.findMany({
      where: { court_id: courtId, is_active: true },
      orderBy: [{ sort_order: "asc" }, { id: "asc" }],
      include: { court_unit_slots: { include: { court_time_slots: true } } },
    });
    // Bảng giá nâng cao đang bật của từng sân chơi (bảng thắng theo ngày được chọn khi báo giá)
    const boards = await loadBoardRules(
      this.prisma,
      units.map((unit) => ({ id: unit.id, courtId, partnerId: court.partner_id })),
    );
    const result = new Map<bigint, { unit: (typeof units)[number]; table: PricingTable | null }>();
    for (const unit of units) {
      const slots = unit.court_unit_slots.map((row) => ({
        id: Number(row.time_slot_id),
        startMinute: row.court_time_slots.start_minute,
        endMinute: row.court_time_slots.end_minute,
        label: row.court_time_slots.label,
        price: Number(row.price),
        blockedDates: new Set(
          Array.isArray(row.blocked_dates) ? (row.blocked_dates as string[]) : [],
        ),
      }));
      result.set(unit.id, {
        unit,
        table: slots.length > 0 ? { slots, boards: boards.get(unit.id) ?? [] } : null,
      });
    }
    return { court, units: result };
  }

  /**
   * Giá niêm yết (sau bảng giá nâng cao) và khoản khuyến mãi của từng khung giờ trong các ngày cho trước, khoá
   * `sânChơi|khung|ngày`. Lưới giờ của khách và admin dùng để hiện đúng giá phải trả (`price - discount`) và đánh dấu
   * khung đang giảm giá.
   */
  async cellPricing(
    partnerId: string | null,
    units: Map<bigint, { table: PricingTable | null }>,
    dates: string[],
  ) {
    const slots: DiscountSlot[] = [];
    for (const [unitId, { table }] of units) {
      if (!table) continue;
      for (const date of dates) {
        for (const slot of slotsOn(table, date)) {
          slots.push({
            unitId,
            date,
            startMinute: slot.startMinute,
            endMinute: slot.endMinute,
            price: priceOf(table, date, slot),
            timeSlotId: BigInt(slot.id),
          });
        }
      }
    }
    const discounts = await this.discounts.promotionDiscounts(partnerId, slots);
    const result = new Map<string, { price: number; discount: number }>();
    for (const slot of slots) {
      const key = `${slot.unitId}|${slot.timeSlotId}|${slot.date}`;
      result.set(key, { price: slot.price, discount: discounts.get(key) ?? 0 });
    }
    return result;
  }

  /** Huỷ đơn chờ thanh toán đã quá hạn và xoá giữ chỗ hết hạn (làm lười, mỗi lần có người xem giờ hoặc đặt) */
  async sweepExpired(now = new Date()): Promise<number> {
    await this.prisma.court_slot_holds.deleteMany({ where: { expires_at: { lt: now } } });
    // Khoá khung giờ có ngày kết thúc đã qua thì tự dọn
    await this.prisma.court_slot_blocks.deleteMany({
      where: { date_to: { lt: dateValue(vietnamNow(now).date) } },
    });
    const expired = await this.prisma.court_bookings.findMany({
      // Đơn đã nhận tiền (kể cả chuyển thiếu) không bị tự huỷ: như bản cũ, chỉ đơn chưa có đồng nào mới hết hạn
      where: { status: "pending", expires_at: { lt: now }, paid_amount: 0 },
      select: { id: true, coupon_codes: true },
    });
    let cancelled = 0;
    const released: bigint[] = [];
    for (const row of expired) {
      // Từng đơn một transaction: chỉ tiến trình thắng việc huỷ mới trả lượt mã, nên chạy lặp không trả hai lần
      const done = await this.prisma.$transaction(async (tx) => {
        const result = await tx.court_bookings.updateMany({
          where: { id: row.id, status: "pending", paid_amount: 0 },
          data: {
            status: "cancelled",
            cancelled_at: now,
            cancel_reason: "Quá hạn thanh toán",
            updated_at: now,
          },
        });
        if (result.count === 0) return false;
        await tx.court_booking_slots.updateMany({
          where: { booking_id: row.id },
          data: { status: "cancelled" },
        });
        // Như 365sport: đơn hết hạn trả lại lượt dùng của các mã giảm giá đã dùng
        const codes = Array.isArray(row.coupon_codes)
          ? (row.coupon_codes as { code?: string }[]).flatMap((item) =>
              item.code ? [item.code] : [],
            )
          : [];
        for (const code of codes) {
          await tx.$executeRaw`update court_coupons set used_count = greatest(used_count - 1, 0) where code = ${code}`;
        }
        return true;
      });
      if (done) {
        cancelled += 1;
        released.push(row.id);
        await this.notify.bookingEvent(row.id, "expired");
      }
    }
    // Khung giờ của đơn hết hạn được nhả: báo người đang chờ
    await this.waitlist.notifyFreed(await this.waitlist.freedByBookings(released));
    return cancelled;
  }

  /* ---------- Giờ trống và báo giá ---------- */

  /**
   * Lưới khung giờ của từng sân chơi trong một ngày: mỗi ô là một khung giờ cố định của sân chơi kèm giá của khung và trạng
   * thái trống / đã đặt / đang giữ / đã qua / bị chặn (như `getTimeslotGridData` của 365sport).
   */
  async availability(courtId: number, date: string, sweep = true) {
    const now = new Date();
    if (sweep) await this.sweepExpired(now);
    this.assertDate(date);
    const { court, units } = await this.pricingByUnit(BigInt(courtId));
    const unitIds = [...units.keys()];
    const day = dateValue(date);

    // Lấy cả hôm trước và hôm sau: đơn qua đêm của hôm trước chiếm đầu ngày này, đơn đầu ngày mai chặn ô qua đêm
    const around = { gte: dateValue(addDaysText(date, -1)), lte: dateValue(addDaysText(date, 1)) };
    const [slotRows, holdRows, blocks] = await Promise.all([
      this.prisma.court_booking_slots.findMany({
        where: { unit_id: { in: unitIds }, slot_date: around, status: "active" },
        select: { unit_id: true, slot_date: true, start_minute: true, end_minute: true },
      }),
      this.prisma.court_slot_holds.findMany({
        where: { unit_id: { in: unitIds }, slot_date: around, expires_at: { gte: now } },
        select: { unit_id: true, slot_date: true, start_minute: true, end_minute: true },
      }),
      this.prisma.court_slot_blocks.findMany({
        where: { court_id: BigInt(courtId), date_from: { lte: day }, date_to: { gte: day } },
      }),
    ]);
    const slots = relativeTo(slotRows, date);
    const holds = relativeTo(holdRows, date);
    const today = vietnamNow(now);
    const pricing = await this.cellPricing(court.partner_id, units, [date]);

    return {
      court: { id: Number(court.id), name: court.name },
      date,
      units: [...units.values()].map(({ unit, table }) => ({
        id: Number(unit.id),
        name: unit.name,
        cells: (table ? slotsOn(table, date) : []).map((slot) => {
          const start = slot.startMinute;
          const end = slot.endMinute;
          const past = date < today.date || (date === today.date && end <= today.minute);
          const booked = slots.some(
            (item) =>
              item.unit_id === unit.id && overlaps(start, end, item.start_minute, item.end_minute),
          );
          const held = holds.some(
            (item) =>
              item.unit_id === unit.id && overlaps(start, end, item.start_minute, item.end_minute),
          );
          const blocked = isBlocked(blocks, unit.id, date, start, end);
          const state: CalendarState = past
            ? "past"
            : booked
              ? "booked"
              : blocked
                ? "blocked"
                : held
                  ? "held"
                  : "free";
          return {
            timeSlotId: slot.id,
            start,
            end,
            price: priceOf(table!, date, slot),
            /** Khuyến mãi đang áp cho khung này vào ngày này (0 là không giảm); tiền phải trả = price - discount */
            discount: pricing.get(`${unit.id}|${slot.id}|${date}`)?.discount ?? 0,
            label: slot.label,
            state,
          };
        }),
      })),
    };
  }

  /**
   * Sân còn ít nhất một khung giờ trống trong khoảng giờ khách tìm vào một ngày (như `time_type=slot` của
   * `RoomSearchService` 365sport): khung giờ chỉ cần GIAO với `[fromMinute, toMinute)`, không cần nằm gọn trong đó, vì
   * khung giờ thật của sân thường lệch giờ tròn khách chọn. Khung qua đêm không tính; khung đã qua, đã đặt, đang giữ hoặc
   * bị chặn không phải ô trống.
   */
  async availableCourtIds(date: string, fromMinute: number, toMinute: number): Promise<number[]> {
    this.assertDate(date);
    await this.sweepExpired();
    const courts = await this.prisma.courts.findMany({
      where: { deleted_at: null, is_active: true },
      select: { id: true },
      orderBy: { id: "asc" },
      take: 500,
    });
    const free: number[] = [];
    // Chia từng nhóm nhỏ để không mở quá nhiều truy vấn cùng lúc
    for (let index = 0; index < courts.length; index += 8) {
      const group = courts.slice(index, index + 8);
      const grids = await Promise.all(
        group.map((court) => this.availability(Number(court.id), date, false)),
      );
      grids.forEach((grid, position) => {
        const found = grid.units.some((unit) =>
          unit.cells.some(
            (cell) =>
              cell.state === "free" &&
              cell.end <= 1440 &&
              cell.start < toMinute &&
              cell.end > fromMinute,
          ),
        );
        if (found) free.push(Number(group[position].id));
      });
    }
    return free;
  }

  /**
   * Lưới NGÀY × KHUNG GIỜ của một sân chơi (giống `getTimeslotGridData` của 365sport): mỗi hàng là một khung giờ cố định của
   * sân chơi, mỗi ô có giá của khung và trạng thái `free` (trống), `booked` (đã đặt), `held` (đang được giữ chỗ), `past`
   * (khung giờ đã kết thúc), `blocked` (bị chặn). Khung giờ bị chặn vào một ngày thì không có ô ở ngày đó.
   */
  async unitCalendar(courtId: number, unitId: number, from: string | undefined, days: number) {
    const now = new Date();
    await this.sweepExpired(now);
    const today = vietnamNow(now);
    const start = from && from > today.date ? from : today.date;
    this.assertDate(start);
    const { court, units } = await this.pricingByUnit(BigInt(courtId));
    const entry = units.get(BigInt(unitId));
    if (!entry) throw apiError(404, "unit_not_found", "Không tìm thấy sân chơi.");

    const dates = Array.from({ length: days }, (_, index) => addDaysText(start, index));
    const table = entry.table;
    const rows = new Map<string, { start: number; end: number; label: string | null }>();
    for (const slot of table?.slots ?? []) {
      rows.set(`${slot.startMinute}-${slot.endMinute}`, {
        start: slot.startMinute,
        end: slot.endMinute,
        label: slot.label,
      });
    }

    const range = {
      slot_date: {
        gte: dateValue(addDaysText(dates[0], -1)),
        lte: dateValue(addDaysText(dates[dates.length - 1], 1)),
      },
    };
    const [booked, holds, blocks] = await Promise.all([
      this.prisma.court_booking_slots.findMany({
        where: { unit_id: entry.unit.id, status: "active", ...range },
        select: { slot_date: true, start_minute: true, end_minute: true },
      }),
      this.prisma.court_slot_holds.findMany({
        where: { unit_id: entry.unit.id, expires_at: { gte: now }, ...range },
        select: { slot_date: true, start_minute: true, end_minute: true },
      }),
      this.prisma.court_slot_blocks.findMany({
        where: {
          court_id: BigInt(courtId),
          OR: [{ unit_id: null }, { unit_id: entry.unit.id }],
          date_from: { lte: dateValue(dates[dates.length - 1]) },
          date_to: { gte: dateValue(dates[0]) },
        },
      }),
    ]);
    const overlapsAny = (
      list: { slot_date: Date; start_minute: number; end_minute: number }[],
      date: string,
      slot: { start: number; end: number },
    ) =>
      relativeTo(list, date).some((item) =>
        overlaps(slot.start, slot.end, item.start_minute, item.end_minute),
      );

    const pricing = await this.cellPricing(court.partner_id, units, dates);
    const cells: Record<
      string,
      Record<
        number,
        { price: number; discount: number; state: CalendarState; label: string | null }
      >
    > = {};
    for (const date of dates) {
      cells[date] = {};
      for (const slot of table ? slotsOn(table, date) : []) {
        const span = { start: slot.startMinute, end: slot.endMinute };
        const state: CalendarState =
          date < today.date || (date === today.date && span.end <= today.minute)
            ? "past"
            : overlapsAny(booked, date, span)
              ? "booked"
              : isBlocked(blocks, entry.unit.id, date, span.start, span.end)
                ? "blocked"
                : overlapsAny(holds, date, span)
                  ? "held"
                  : "free";
        cells[date][span.start] = {
          price: priceOf(table!, date, slot),
          discount: pricing.get(`${entry.unit.id}|${slot.id}|${date}`)?.discount ?? 0,
          state,
          label: slot.label,
        };
      }
    }

    return {
      court: { id: Number(court.id), name: court.name },
      unit: { id: Number(entry.unit.id), name: entry.unit.name },
      today: today.date,
      dates: dates.map((date) => ({ date, weekday: weekdayOf(date) })),
      slots: [...rows.values()]
        .sort((a, b) => a.start - b.start || a.end - b.end)
        .map((slot) => ({
          start: slot.start,
          end: slot.end,
          label: slot.label ?? `${formatClock(slot.start)} - ${formatClock(slot.end)}`,
        })),
      cells,
    };
  }

  /** Báo giá một khung giờ (không giữ chỗ) */
  async quote(courtId: number, slot: SlotInput) {
    const { units } = await this.pricingByUnit(BigInt(courtId));
    const entry = units.get(BigInt(slot.unitId));
    if (!entry?.table) {
      throw apiError(404, "unit_not_found", "Không tìm thấy sân chơi hoặc sân chưa có khung giờ.");
    }
    const quote = quoteSlot(entry.table, slot.date, slot.startMinute, slot.endMinute);
    return { ...quote, unitId: slot.unitId, date: slot.date };
  }

  private assertDate(date: string) {
    const today = vietnamNow().date;
    const days = (dateValue(date).getTime() - dateValue(today).getTime()) / 86_400_000;
    if (Number.isNaN(days)) throw apiError(400, "date_invalid", "Ngày không hợp lệ.");
  }

  /**
   * Kiểm tra các khung giờ yêu cầu và tính giá: sân chơi thuộc sân và đang bật, không ở quá khứ (trừ khi admin
   * `allowPast`), không chồng nhau, và là đúng một khung giờ của sân chơi.
   */
  async prepare(
    courtId: number,
    slots: SlotInput[],
    options: { allowPast: boolean },
  ): Promise<PreparedSlot[]> {
    const { units } = await this.pricingByUnit(BigInt(courtId));
    const today = vietnamNow();
    const prepared: PreparedSlot[] = [];
    for (const slot of slots) {
      assertSlotRange(slot.startMinute, slot.endMinute);
      if (!options.allowPast) {
        this.assertDate(slot.date);
        if (
          slot.date < today.date ||
          // Như bản cũ: chỉ khung giờ đã kết thúc mới là qua giờ; khung đang diễn ra vẫn đặt được
          (slot.date === today.date && slot.endMinute <= today.minute)
        ) {
          throw apiError(400, "slot_in_past", "Khung giờ đã qua, vui lòng chọn giờ khác.");
        }
      }
      const entry = units.get(BigInt(slot.unitId));
      if (!entry) throw apiError(404, "unit_not_found", "Sân chơi không còn nhận đặt.");
      if (!entry.table) {
        throw apiError(409, "slots_missing", `${entry.unit.name} chưa có khung giờ.`);
      }
      const quote = quoteSlot(entry.table, slot.date, slot.startMinute, slot.endMinute);
      prepared.push({
        unitId: entry.unit.id,
        date: slot.date,
        startMinute: slot.startMinute,
        endMinute: slot.endMinute,
        price: quote.price,
        timeSlotId: BigInt(quote.timeSlotId),
      });
    }
    for (let i = 0; i < prepared.length; i++) {
      for (let j = i + 1; j < prepared.length; j++) {
        const a = prepared[i];
        const b = prepared[j];
        if (
          a.unitId === b.unitId &&
          a.date === b.date &&
          overlaps(a.startMinute, a.endMinute, b.startMinute, b.endMinute)
        ) {
          throw apiError(400, "slots_overlap", "Hai khung giờ đã chọn bị chồng lên nhau.");
        }
      }
    }
    return prepared;
  }

  /* ---------- Giữ chỗ tạm ---------- */

  /** Giữ chỗ một khung giờ (mặc định 15 phút); giữ lại cùng khung giờ của chính mình thì làm mới hạn */
  async hold(user: AuthUser, courtId: number, slot: SlotInput, minutes = HOLD_MINUTES) {
    await this.sweepExpired();
    const [prepared] = await this.prepare(courtId, [slot], {
      allowPast: false,
    });
    const holderKey = `${user.kind}:${user.id}`;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + minutes * 60_000);
    try {
      const hold = await this.prisma.$transaction(async (tx) => {
        await this.assertSlotsFree(tx, BigInt(courtId), [prepared], holderKey);
        return tx.court_slot_holds.create({
          data: {
            unit_id: prepared.unitId,
            slot_date: dateValue(prepared.date),
            start_minute: prepared.startMinute,
            end_minute: prepared.endMinute,
            customer_id: user.kind === "customer" ? user.id : null,
            holder_key: holderKey,
            expires_at: expiresAt,
            created_at: now,
          },
        });
      });
      return { id: Number(hold.id), expiresAt: expiresAt.toISOString(), price: prepared.price };
    } catch (error) {
      if (isOverlapError(error)) {
        throw apiError(409, "slot_held", "Khung giờ này vừa có người khác chọn.");
      }
      throw error;
    }
  }

  async releaseHold(user: AuthUser, id: number) {
    await this.prisma.court_slot_holds.deleteMany({
      where: { id: BigInt(id), holder_key: `${user.kind}:${user.id}` },
    });
    return { ok: true };
  }

  /**
   * Trong transaction: xoá giữ chỗ hết hạn và giữ chỗ cũ của chính người đặt ở các khung giờ này, rồi báo lỗi nếu
   * còn đơn đã đặt (`slot_taken`) hoặc giữ chỗ của người khác (`slot_held`) chồng lên.
   */
  async assertSlotsFree(
    tx: Prisma.TransactionClient,
    courtId: bigint,
    slots: PreparedSlot[],
    holderKey: string,
  ) {
    await tx.court_slot_holds.deleteMany({ where: { expires_at: { lt: new Date() } } });
    const blocks = await tx.court_slot_blocks.findMany({ where: { court_id: courtId } });
    for (const slot of slots) {
      if (isBlocked(blocks, slot.unitId, slot.date, slot.startMinute, slot.endMinute)) {
        throw apiError(409, "slot_blocked", "Khung giờ này đang tạm đóng, vui lòng chọn giờ khác.");
      }
      const range = {
        unit_id: slot.unitId,
        ...overlapWhere(slot.date, slot.startMinute, slot.endMinute),
      };
      await tx.court_slot_holds.deleteMany({ where: { ...range, holder_key: holderKey } });
      const taken = await tx.court_booking_slots.findFirst({
        where: { ...range, status: "active" },
        select: { id: true },
      });
      if (taken) throw apiError(409, "slot_taken", "Khung giờ này đã có người đặt.");
      const held = await tx.court_slot_holds.findFirst({
        where: { ...range, holder_key: { not: holderKey } },
        select: { id: true },
      });
      if (held) throw apiError(409, "slot_held", "Khung giờ này vừa có người khác chọn.");
    }
  }

  /* ---------- Tạo đơn ---------- */

  /** Tiền của đơn sau khuyến mãi, giảm theo số khung hoặc cả ngày và mã giảm giá */
  private async price(
    courtId: number,
    slots: PreparedSlot[],
    couponCodes: string[] | undefined,
    customerId: string | null,
    buyerPhone: string | null = null,
  ): Promise<OrderPricing> {
    const court = await this.prisma.courts.findUnique({
      where: { id: BigInt(courtId) },
      select: { partner_id: true },
    });
    return this.discounts.compute({
      courtId: BigInt(courtId),
      partnerId: court?.partner_id ?? null,
      slots,
      couponCodes,
      customerId,
      buyerPhone,
    });
  }

  /**
   * Báo giá cả đơn trước khi đặt (xem trước các khoản giảm): giống hệt lúc tạo đơn nhưng không giữ chỗ, không tăng lượt
   * dùng mã.
   */
  async quoteOrder(
    user: AuthUser | null,
    input: {
      courtId: number;
      slots: SlotInput[];
      couponCodes?: string[];
      customerPackageId?: number;
      coachId?: number;
      services?: { serviceId: number; quantity: number }[];
      /** Số điện thoại người đặt (khách vãng lai), để báo giá có giảm giá khách quen */
      phone?: string;
    },
  ) {
    const slots = await this.prepare(input.courtId, input.slots, { allowPast: false });
    const services = await this.serviceExtras(input.courtId, input.services ?? []);
    const serviceTotal = services.reduce((sum, row) => sum + row.amount, 0);
    const coach = input.coachId
      ? await this.coach.quote(input.courtId, input.coachId, slots)
      : null;
    const packageUse = !input.customerPackageId
      ? null
      : user?.kind === "customer"
        ? await this.coverWithPackage(user.id, input.courtId, slots, input.customerPackageId)
        : input.phone
          ? await this.coverWithPackage(
              null,
              input.courtId,
              slots,
              input.customerPackageId,
              input.phone,
            )
          : null;
    const customer =
      user?.kind === "customer"
        ? await this.prisma.customers.findUnique({
            where: { id: user.id },
            select: { phone: true },
          })
        : null;
    const pricing = await this.price(
      input.courtId,
      slots,
      input.couponCodes,
      user?.kind === "customer" ? user.id : null,
      customer?.phone ?? input.phone ?? null,
    );
    return {
      packageSessions: packageUse?.covered.size ?? 0,
      subtotal: pricing.subtotal,
      promotionDiscount: pricing.promotionDiscount,
      systemDiscount: pricing.systemDiscount,
      couponDiscount: pricing.couponDiscount,
      coachTotal: coach?.total ?? 0,
      serviceTotal,
      services: services.map((row) => ({
        serviceId: Number(row.service_id),
        name: row.label,
        quantity: row.quantity,
        amount: row.amount,
      })),
      total: pricing.total + (coach?.total ?? 0) + serviceTotal,
      promotions: pricing.promotions,
      system: pricing.system,
      coupons: pricing.coupons.map((coupon) => ({
        code: coupon.code,
        name: coupon.name,
        type: coupon.type,
        value: coupon.value,
        discountAmount: coupon.discountAmount,
      })),
    };
  }

  /**
   * Chặn tạo đơn liên tục theo IP trình duyệt (như `BookingRateLimiter` của 365sport): vi phạm một trong hai là chặn. (a) IP
   * đang có từ 3 đơn chờ thanh toán trở lên; (b) IP vừa tạo đơn cách đây chưa đến 20 giây. Đơn đặt sân và đơn mua gói tính
   * chung (bản cũ để cả hai trong bảng `orders`). Không lấy được IP thì cho qua.
   */
  async assertRateLimit(ip: string | null) {
    if (!ip) return;
    const now = new Date();
    const [pendingBookings, pendingPackages, lastBooking, lastPackage] = await Promise.all([
      this.prisma.court_bookings.count({ where: { creator_ip: ip, status: "pending" } }),
      this.prisma.court_package_orders.count({
        where: { creator_ip: ip, status: "pending", expires_at: { gt: now } },
      }),
      this.prisma.court_bookings.findFirst({
        where: { creator_ip: ip },
        orderBy: { id: "desc" },
        select: { created_at: true },
      }),
      this.prisma.court_package_orders.findFirst({
        where: { creator_ip: ip },
        orderBy: { id: "desc" },
        select: { created_at: true },
      }),
    ]);
    if (pendingBookings + pendingPackages >= MAX_PENDING_PER_IP) {
      throw apiError(
        429,
        "too_many_pending",
        "Bạn đang có quá nhiều đơn chờ thanh toán. Vui lòng hoàn tất hoặc chờ các đơn cũ hết hạn trước khi đặt thêm.",
      );
    }
    const last = Math.max(
      lastBooking?.created_at?.getTime() ?? 0,
      lastPackage?.created_at?.getTime() ?? 0,
    );
    if (last > 0 && now.getTime() - last < COOLDOWN_SECONDS * 1000) {
      throw apiError(
        429,
        "booking_cooldown",
        "Bạn vừa đặt sân xong, vui lòng đợi ít giây trước khi đặt tiếp.",
      );
    }
  }

  /**
   * Khách dùng gói nhiều buổi của mình: kiểm tra gói, rồi các khung giờ sớm nhất do gói chi trả (giá 0 trên khung) như
   * `package_covered` của 365sport. Sửa trực tiếp giá trong `slots`.
   */
  private async coverWithPackage(
    customerId: string | null,
    courtId: number,
    slots: PreparedSlot[],
    packageId: number,
    /** Khách vãng lai: gói nhận theo số điện thoại (như `findValidForPhoneAndProduct` của 365sport) */
    guestPhone: string | null = null,
  ): Promise<{ id: bigint; covered: Set<number> }> {
    const customer = customerId
      ? await this.prisma.customers.findUnique({
          where: { id: customerId },
          select: { phone: true },
        })
      : null;
    const pack = await this.packages.assertUsable(
      packageId,
      customer?.phone ?? guestPhone ?? "",
      BigInt(courtId),
      slots.map((slot) => slot.unitId),
      customerId,
    );
    const order = slots
      .map((slot, index) => ({ slot, index }))
      .sort(
        (a, b) => a.slot.date.localeCompare(b.slot.date) || a.slot.startMinute - b.slot.startMinute,
      );
    const covered = new Set(order.slice(0, pack.sessions_remaining).map((item) => item.index));
    covered.forEach((index) => {
      slots[index] = { ...slots[index], price: 0 };
    });
    return { id: pack.id, covered };
  }

  /** Phần của đơn tạo từ tiền thuê HLV: khoản phát sinh `coach` đã nằm trong tổng đơn */
  /**
   * Dịch vụ của sân khách chọn lúc đặt: giá lấy từ bảng dịch vụ (có thể ghi đè theo sân), dịch vụ phải đang bật và có ở sân
   * đã chọn.
   */
  private async serviceExtras(
    courtId: number,
    services: { serviceId: number; quantity: number }[],
  ) {
    if (services.length === 0) return [];
    const assigns = await this.prisma.court_service_assigns.findMany({
      where: {
        court_id: BigInt(courtId),
        service_id: { in: services.map((item) => BigInt(item.serviceId)) },
        court_services: { is_active: true },
      },
      include: { court_services: true },
    });
    return services.map((item) => {
      const assign = assigns.find((candidate) => Number(candidate.service_id) === item.serviceId);
      if (!assign) {
        throw apiError(404, "service_not_found", "Dịch vụ này không có ở sân đã chọn.");
      }
      const unit = Math.round(Number(assign.price_override ?? assign.court_services.price));
      return {
        kind: "service",
        service_id: assign.service_id,
        label: assign.court_services.name,
        quantity: item.quantity,
        unit_price: unit,
        amount: unit * item.quantity,
      };
    });
  }

  /** Khoản phát sinh ghi cùng đơn lúc đặt: dòng thuê huấn luyện viên và các dịch vụ khách chọn */
  private coachFields(
    plan: CoachPlan | null,
    now: Date,
    services: Awaited<ReturnType<BookingsService["serviceExtras"]>> = [],
  ) {
    if (!plan && services.length === 0) return {};
    const rows = [
      ...(plan ? [{ ...this.coach.extraOf(plan), created_at: now }] : []),
      ...services.map((row) => ({ ...row, created_at: now })),
    ];
    return {
      extra_amount: (plan?.total ?? 0) + services.reduce((sum, row) => sum + row.amount, 0),
      court_booking_extras: { create: rows },
    };
  }

  /** Khách đặt sân: đơn chờ thanh toán, tự huỷ sau 15 phút (PayOS) hoặc 60 phút (chuyển khoản) nếu chưa trả cọc */
  async createForCustomer(user: AuthUser, input: CreateBookingInput, ip: string | null = null) {
    if (user.kind !== "customer") {
      throw apiError(403, "forbidden", "Chỉ khách hàng mới đặt sân trên website.");
    }
    await this.sweepExpired();
    const customer = await this.prisma.customers.findFirst({
      where: { id: user.id, deleted_at: null },
      select: { id: true, full_name: true, phone: true, status: true },
    });
    if (!customer) throw apiError(401, "unauthorized", "Phiên đăng nhập không còn hiệu lực.");
    if (customer.status !== "active") {
      throw apiError(403, "account_disabled", "Tài khoản đang bị khoá, không thể đặt sân.");
    }
    await this.assertRateLimit(ip);

    const name = input.buyer?.name ?? customer.full_name ?? "";
    const phone = input.buyer?.phone ?? customer.phone;
    if (name.trim().length < 2) throw apiError(400, "buyer_required", "Nhập họ tên người đặt.");

    const slots = await this.prepare(input.courtId, input.slots, {
      allowPast: false,
    });
    const packageUse = input.customerPackageId
      ? await this.coverWithPackage(customer.id, input.courtId, slots, input.customerPackageId)
      : null;
    const pricing = await this.price(input.courtId, slots, input.couponCodes, customer.id, phone);
    const coach = input.coachId
      ? await this.coach.quote(input.courtId, input.coachId, slots)
      : null;
    const services = await this.serviceExtras(input.courtId, input.services);
    const total =
      pricing.total + (coach?.total ?? 0) + services.reduce((sum, row) => sum + row.amount, 0);
    // Đơn do gói chi trả hết thì không cần thu tiền, nên không đòi sân phải có tài khoản nhận tiền
    const free = packageUse !== null && total === 0;
    if (!free) await this.assertPaymentReady(BigInt(input.courtId));
    const now = new Date();
    return this.insert({
      courtId: BigInt(input.courtId),
      holderKey: `customer:${user.id}`,
      slots,
      coupons: pricing.coupons,
      packageUse,
      coach,
      data: {
        ...pricingFields(pricing),
        ...this.coachFields(coach, now, services),
        customer_id: customer.id,
        creator_ip: ip,
        buyer_name: name,
        buyer_phone: phone,
        buyer_email: input.buyer?.email ?? null,
        source: "web",
        status: free ? "confirmed" : "pending",
        total_amount: total,
        deposit_amount: Math.round((total * DEPOSIT_PERCENT) / 100),
        note: input.note ?? null,
        expires_at: free
          ? null
          : new Date(now.getTime() + (await this.payMinutesFor(BigInt(input.courtId))) * 60_000),
      },
    });
  }

  /**
   * Tính giá đơn tạo tại quầy: khung giờ theo bảng giá (chọn được cột giá), dịch vụ của sân, phụ thu / giảm giá và tổng
   * sửa tay. Tổng sửa tay khác tổng tính được thì phần chênh ghi thành một khoản điều chỉnh để vẫn xem và gỡ được.
   */
  private async planAdmin(input: AdminPricingInput) {
    // Như 365sport: admin tạo đơn cũng đi qua cùng luồng đặt nên khung giờ đã qua bị từ chối
    const slots = await this.prepare(input.courtId, input.slots, {
      allowPast: false,
    });
    // Gói nhiều buổi: các khung giờ sớm nhất do gói chi trả (giá 0 trên khung), như `package_covered` của 365sport; phần còn lại vẫn
    // tính tiền
    let packageUse: { id: bigint; covered: Set<number> } | null = null;
    if (input.customerPackageId) {
      const pack = await this.prisma.court_customer_packages.findUnique({
        where: { id: BigInt(input.customerPackageId) },
        select: { id: true, sessions_remaining: true, expires_at: true },
      });
      if (
        !pack ||
        !(pack.sessions_remaining > 0 && (!pack.expires_at || pack.expires_at > new Date()))
      ) {
        throw apiError(422, "package_invalid", "Gói không tồn tại, đã hết buổi hoặc đã hết hạn.");
      }
      const order = slots
        .map((slot, index) => ({ slot, index }))
        .sort(
          (a, b) =>
            a.slot.date.localeCompare(b.slot.date) || a.slot.startMinute - b.slot.startMinute,
        );
      const covered = new Set(order.slice(0, pack.sessions_remaining).map((item) => item.index));
      covered.forEach((index) => {
        slots[index] = { ...slots[index], price: 0 };
      });
      packageUse = { id: pack.id, covered };
    }
    const listTotal = slots.reduce((sum, slot) => sum + slot.price, 0);
    // Như `OrderForm` của 365sport: đơn tạo tại quầy cũng được giảm theo khuyến mãi khung giờ, giảm cả ngày và giảm theo số
    // khung (không có mã giảm giá và giảm giá khách quen), để giá khách thấy trên lưới giờ và tiền của đơn luôn khớp
    const pricing = await this.price(input.courtId, slots, undefined, null, null);
    const slotsTotal = listTotal - pricing.promotionDiscount - pricing.systemDiscount;
    const coach = input.coachId
      ? await this.coach.quote(input.courtId, input.coachId, slots)
      : null;

    const extras: {
      kind: string;
      service_id: bigint | null;
      label: string;
      quantity: number;
      unit_price: number;
      amount: number;
    }[] = [];
    extras.push(...(await this.serviceExtras(input.courtId, input.services)));
    if (coach) extras.push(this.coach.extraOf(coach));
    for (const item of input.adjustments) {
      extras.push({
        kind: item.kind,
        service_id: null,
        label: item.label,
        quantity: 1,
        unit_price: item.amount,
        amount: (item.kind === "discount" ? -1 : 1) * item.amount,
      });
    }
    const computed = slotsTotal + extras.reduce((sum, extra) => sum + extra.amount, 0);
    if (computed < 0) throw apiError(400, "extra_negative", "Giảm giá lớn hơn tổng tiền của đơn.");
    if (input.totalOverride !== undefined && input.totalOverride !== computed) {
      const diff = input.totalOverride - computed;
      extras.push({
        kind: diff > 0 ? "surcharge" : "discount",
        service_id: null,
        label: "Điều chỉnh tổng tiền",
        quantity: 1,
        unit_price: Math.abs(diff),
        amount: diff,
      });
    }
    const extraTotal = extras.reduce((sum, extra) => sum + extra.amount, 0);
    return {
      slots,
      extras,
      listTotal,
      slotsTotal,
      extraTotal,
      total: slotsTotal + extraTotal,
      pricing,
      packageUse,
      coach,
    };
  }

  /** Xem trước giá của đơn tạo tại quầy (không giữ chỗ, không lưu): từng khung giờ, khoản phát sinh và tổng */
  async previewForAdmin(input: AdminPricingInput) {
    await this.sweepExpired();
    const plan = await this.planAdmin(input);
    return {
      slots: plan.slots.map((slot) => ({
        unitId: Number(slot.unitId),
        date: slot.date,
        startMinute: slot.startMinute,
        endMinute: slot.endMinute,
        price: slot.price,
      })),
      extras: plan.extras.map((extra) => ({
        kind: extra.kind,
        label: extra.label,
        quantity: extra.quantity,
        unitPrice: extra.unit_price,
        amount: extra.amount,
      })),
      listTotal: plan.listTotal,
      promotionDiscount: plan.pricing.promotionDiscount,
      systemDiscount: plan.pricing.systemDiscount,
      slotsTotal: plan.slotsTotal,
      extraTotal: plan.extraTotal,
      total: plan.total,
    };
  }

  /**
   * Admin tạo đơn tại quầy: xác nhận ngay hoặc chờ cọc, ghi nhận tiền đã thu (tiền mặt hoặc chuyển khoản), kèm dịch vụ,
   * phụ thu và tổng sửa tay; cho phép chọn cột giá và giờ đã qua.
   */
  async createForAdmin(user: AuthUser, input: AdminCreateBookingInput) {
    await this.sweepExpired();
    const plan = await this.planAdmin(input);
    const { total } = plan;
    if (input.customerPackageId) {
      await this.packages.assertUsable(
        input.customerPackageId,
        input.buyer.phone,
        BigInt(input.courtId),
        plan.slots.map((slot) => slot.unitId),
      );
    }
    // Khách doanh nghiệp (như `corporate_account_id` của 365sport): trừ hạn mức giờ của công ty, đơn xác nhận ngay và
    // không thu tiền từng đơn; không dùng chung với gói nhiều buổi
    let corporate: { id: bigint; hours: number } | null = null;
    if (input.corporateAccountId) {
      if (input.customerPackageId) {
        throw apiError(
          400,
          "corporate_package",
          "Không dùng gói nhiều buổi cùng tài khoản doanh nghiệp.",
        );
      }
      if (input.paidAmount > 0 || input.depositAmount > 0) {
        throw apiError(400, "corporate_paid", "Đơn doanh nghiệp không thu tiền từng đơn.");
      }
      const buyer = await this.prisma.customers.findFirst({
        where: { phone: input.buyer.phone, deleted_at: null },
        select: { id: true },
      });
      const court = await this.prisma.courts.findUnique({
        where: { id: BigInt(input.courtId) },
        select: { partner_id: true },
      });
      const hours = await this.corporate.assertUsable(
        input.corporateAccountId,
        { partnerId: court?.partner_id ?? null },
        buyer?.id ?? null,
        plan.slots,
      );
      corporate = { id: BigInt(input.corporateAccountId), hours };
    }
    if (input.paidAmount > total) {
      throw apiError(400, "paid_too_much", "Số tiền đã thu lớn hơn tổng tiền của đơn.");
    }
    if (input.depositAmount > total) {
      throw apiError(400, "deposit_too_much", "Tiền cọc lớn hơn tổng tiền của đơn.");
    }
    // Như bản cũ: đơn tiền mặt mặc định "chờ thanh toán", admin có thể chọn "đã thanh toán"; đã thu đủ cọc (hoặc đã
    // thu tiền khi không có cọc) thì xác nhận luôn, giống thao tác thu tiền sau đó
    // Đơn do gói chi trả hết (không còn tiền phải thu) thì xác nhận luôn như đơn "customer_package" của 365sport
    const confirmed =
      input.status === "confirmed" ||
      (input.paidAmount > 0 && input.paidAmount >= input.depositAmount) ||
      (plan.packageUse !== null && total === 0) ||
      corporate !== null;
    const customer = await this.prisma.customers.findFirst({
      where: { phone: input.buyer.phone, deleted_at: null },
      select: { id: true },
    });
    const now = new Date();
    return this.insert({
      courtId: BigInt(input.courtId),
      holderKey: `admin:${user.id}`,
      slots: plan.slots,
      paidCash: input.paidAmount,
      paidMethod: input.paymentMethod,
      createdBy: user.id,
      packageUse: plan.packageUse,
      corporateUse: corporate,
      coach: plan.coach,
      data: {
        ...(corporate
          ? { corporate_account_id: corporate.id, corporate_hours: corporate.hours }
          : {}),
        customer_id: customer?.id ?? null,
        buyer_name: input.buyer.name,
        buyer_phone: input.buyer.phone,
        buyer_email: input.buyer.email ?? null,
        source: "admin",
        status: confirmed ? "confirmed" : "pending",
        total_amount: total,
        extra_amount: plan.extraTotal,
        ...pricingFields(plan.pricing),
        deposit_amount: input.depositAmount,
        paid_amount: corporate ? total : input.paidAmount,
        note: input.note ?? null,
        admin_note: input.adminNote ?? null,
        team_name: input.teamName ?? null,
        description: input.description ?? null,
        ...(plan.extras.length > 0
          ? {
              court_booking_extras: {
                create: plan.extras.map((extra) => ({
                  ...extra,
                  created_by: user.id,
                  created_at: now,
                })),
              },
            }
          : {}),
      },
    });
  }

  private async insert(args: {
    courtId: bigint;
    holderKey: string;
    slots: PreparedSlot[];
    paidCash?: number;
    paidMethod?: "cash" | "bank_transfer";
    createdBy?: string;
    /** Mã giảm giá đã áp: tăng lượt dùng trong cùng transaction tạo đơn */
    coupons?: AppliedCoupon[];
    /** Gói nhiều buổi chi trả một số khung giờ (chỉ số trong `slots`): trừ buổi trong cùng transaction tạo đơn */
    packageUse?: { id: bigint; covered: Set<number> } | null;
    /** Hạn mức giờ của tài khoản doanh nghiệp: trừ có điều kiện trong cùng transaction tạo đơn */
    corporateUse?: { id: bigint; hours: number } | null;
    /** HLV thuê kèm đơn: khoá HLV, chặn trùng giờ và ghi dòng thuê trong cùng transaction tạo đơn */
    coach?: CoachPlan | null;
    data: Omit<
      Prisma.court_bookingsUncheckedCreateInput,
      "code" | "court_id" | "created_at" | "updated_at" | "created_by"
    >;
  }): Promise<BookingDto> {
    const now = new Date();
    try {
      const id = await this.prisma.$transaction(async (tx) => {
        await this.assertSlotsFree(tx, args.courtId, args.slots, args.holderKey);
        if (args.coach) await this.coach.assertFree(tx, args.coach);
        if (args.coupons?.length) await this.coupons.consume(tx, args.coupons);
        const booking = await tx.court_bookings.create({
          data: {
            ...args.data,
            code: newCode(vietnamNow(now).date),
            court_id: args.courtId,
            created_by: args.createdBy ?? null,
            created_at: now,
            updated_at: now,
            court_booking_slots: {
              create: args.slots.map((slot) => ({
                unit_id: slot.unitId,
                slot_date: dateValue(slot.date),
                start_minute: slot.startMinute,
                end_minute: slot.endMinute,
                price: slot.price,
                time_slot_id: slot.timeSlotId,
              })),
            },
            ...(args.paidCash
              ? {
                  court_booking_payments: {
                    create: {
                      kind: "payment",
                      method: args.paidMethod ?? "cash",
                      amount: args.paidCash,
                      status: "paid",
                      paid_at: now,
                      created_by: args.createdBy ?? null,
                      created_at: now,
                      updated_at: now,
                    },
                  },
                }
              : {}),
          },
          select: {
            id: true,
            court_booking_slots: {
              select: { id: true, unit_id: true, slot_date: true, start_minute: true },
            },
          },
        });
        if (args.coach) await this.coach.attach(tx, booking.id, args.coach);
        // Dịch vụ thuê dụng cụ có sẵn trong đơn tạo tại quầy: ghi lượt mượn, hết tồn thì từ chối cả đơn
        const rentedServices = await tx.court_booking_extras.findMany({
          where: { booking_id: booking.id, kind: "service", service_id: { not: null } },
          select: { id: true, service_id: true, quantity: true },
        });
        for (const extra of rentedServices) {
          await this.rentals.rent(
            tx,
            { id: extra.id, serviceId: extra.service_id, quantity: extra.quantity },
            args.createdBy ?? null,
          );
        }
        if (args.corporateUse) {
          await this.corporate.consume(tx, args.corporateUse.id, args.corporateUse.hours);
        }
        const use = args.packageUse;
        if (use && use.covered.size > 0) {
          // Trừ buổi có điều kiện còn đủ buổi: hai đơn cùng lúc không trừ vượt số buổi
          const taken =
            await tx.$executeRaw`update court_customer_packages set sessions_remaining = sessions_remaining - ${use.covered.size} where id = ${use.id} and sessions_remaining >= ${use.covered.size}`;
          if (taken === 0) {
            throw apiError(
              409,
              "package_exhausted",
              "Gói vừa bị dùng hết buổi bởi một đơn khác. Vui lòng thử lại.",
            );
          }
          const coveredSlots = [...use.covered].map((index) => args.slots[index]);
          await tx.court_package_redemptions.createMany({
            data: coveredSlots.map((slot) => ({
              package_id: use.id,
              booking_id: booking.id,
              slot_id:
                booking.court_booking_slots.find(
                  (row) =>
                    row.unit_id === slot.unitId &&
                    dateText(row.slot_date) === slot.date &&
                    row.start_minute === slot.startMinute,
                )?.id ?? null,
            })),
          });
        }
        return booking.id;
      });
      // Đơn do khách (đăng nhập hoặc vãng lai) tự đặt: báo khách và chủ sân; đơn nhân viên lập tại quầy thì không
      if (!args.createdBy) await this.notify.bookingEvent(id, "created");
      return this.byId(id);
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
  }

  /* ---------- Đổi giờ, đổi sân ---------- */

  /**
   * Khách tự đổi giờ / đổi sân đơn của mình. Quy tắc chặt hơn admin: đơn đã thanh toán, chưa nhận sân, tối đa 1 lần,
   * trước giờ chơi ít nhất 6 giờ và khung mới không đắt hơn.
   */
  async rescheduleForCustomer(user: AuthUser, code: string, input: RescheduleInput) {
    if (user.kind !== "customer") {
      throw apiError(403, "forbidden", "Chỉ khách hàng mới tự đổi giờ trên website.");
    }
    const row = await this.prisma.court_bookings.findUnique({
      where: { code },
      select: { id: true, customer_id: true },
    });
    if (!row || row.customer_id !== user.id) {
      throw apiError(404, "booking_not_found", "Không tìm thấy đơn đặt sân.");
    }
    return this.reschedule(row.id, input, "customer", user.id);
  }

  /** Admin đổi giờ / đổi sân: không giới hạn số lần hay thời gian; khung giờ mới đắt hơn thì cần `allowPriceDifference`; không đổi tổng tiền */
  rescheduleForAdmin(user: AuthUser, id: number, input: RescheduleInput) {
    return this.reschedule(BigInt(id), input, "admin", user.id);
  }

  /**
   * Dịch cả đơn (giữ độ dài từng khung giờ), có thể chuyển sang sân chơi khác của cùng cơ sở. Khung giờ cũ chuyển
   * `cancelled`, khung giờ mới thêm vào cùng đơn, trong một transaction nên không bao giờ đặt trùng. Như bản cũ, tổng tiền
   * của đơn giữ nguyên (không hoàn, không thu chênh lệch). `dryRun` chỉ tính và kiểm tra, không lưu.
   */
  private async reschedule(
    bookingId: bigint,
    input: RescheduleInput,
    actor: "admin" | "customer",
    actorId: string,
    flags: { weather?: { fee: number } } = {},
  ) {
    await this.sweepExpired();
    const row = await this.prisma.court_bookings.findUnique({
      where: { id: bookingId },
      include: {
        court_booking_slots: {
          where: { status: "active" },
          orderBy: [{ slot_date: "asc" }, { start_minute: "asc" }],
        },
      },
    });
    if (!row) throw apiError(404, "booking_not_found", "Không tìm thấy đơn đặt sân.");
    // Như bản cũ: đổi giờ chỉ cho đơn đã thanh toán, cả khách lẫn admin
    if (row.status !== "confirmed") {
      throw apiError(
        409,
        "reschedule_not_allowed",
        "Chỉ đơn đã thanh toán và chưa diễn ra mới đổi giờ được.",
      );
    }
    if (row.checked_in_at) {
      throw apiError(409, "reschedule_checked_in", "Đơn đã nhận sân, không đổi giờ được.");
    }
    if (row.no_show_at) {
      throw apiError(409, "reschedule_no_show", "Đơn đã bị đánh dấu vắng mặt, không đổi giờ được.");
    }
    const oldSlots = row.court_booking_slots;
    if (oldSlots.length === 0) {
      throw apiError(409, "reschedule_no_slots", "Đơn không còn khung giờ nào để đổi.");
    }

    const now = new Date();
    if (actor === "customer") {
      if (row.cancel_request_status === "pending") {
        throw apiError(
          409,
          "reschedule_cancel_pending",
          "Đơn đang có yêu cầu huỷ chờ duyệt, không đổi giờ được.",
        );
      }
      if (row.reschedule_count >= CUSTOMER_MAX_RESCHEDULES) {
        throw apiError(
          409,
          "reschedule_limit",
          `Mỗi đơn chỉ được tự đổi giờ ${CUSTOMER_MAX_RESCHEDULES} lần. Liên hệ chi nhánh nếu cần đổi tiếp.`,
        );
      }
      const lead =
        slotInstant(dateText(oldSlots[0].slot_date), oldSlots[0].start_minute).getTime() -
        now.getTime();
      if (lead < CUSTOMER_MIN_LEAD_MINUTES * 60_000) {
        throw apiError(
          409,
          "reschedule_too_late",
          `Chỉ đổi giờ được trước giờ chơi ít nhất ${CUSTOMER_MIN_LEAD_MINUTES / 60} giờ.`,
        );
      }
    }

    const courtId = Number(row.court_id);
    // Như bản cũ: giữ nguyên sân chơi, giờ mới phải ở tương lai và khung giờ mới phải có ở sân chơi
    const prepared: PreparedSlot[] = await this.prepare(
      courtId,
      shiftSlots(
        oldSlots.map((slot) => ({
          unitId: Number(slot.unit_id),
          date: dateText(slot.slot_date),
          startMinute: slot.start_minute,
          endMinute: slot.end_minute,
        })),
        input,
      ),
      { allowPast: false },
    );

    const unchanged = prepared.every(
      (slot, index) =>
        slot.unitId === oldSlots[index].unit_id &&
        slot.date === dateText(oldSlots[index].slot_date) &&
        slot.startMinute === oldSlots[index].start_minute,
    );
    if (unchanged) {
      throw apiError(400, "reschedule_unchanged", "Khung giờ mới trùng với khung giờ hiện tại.");
    }

    const oldTotal = Number(row.total_amount);
    const oldSlotsTotal = oldSlots.reduce((sum, slot) => sum + Number(slot.price), 0);
    const newSlotsTotal = prepared.reduce((sum, slot) => sum + slot.price, 0);
    // Như bản cũ, đổi giờ KHÔNG đổi tổng tiền của đơn và không hoàn hay thu chênh lệch; đổi lịch do thời tiết chỉ cộng thêm phí
    // đổi lịch (nếu có)
    const fee = flags.weather?.fee ?? 0;
    const newTotal = oldTotal + fee;
    const dearer = newSlotsTotal > oldSlotsTotal;
    if (!flags.weather && dearer && !(actor === "admin" && input.allowPriceDifference)) {
      throw apiError(
        409,
        "reschedule_more_expensive",
        "Khung giờ mới đắt hơn đơn hiện tại. Chọn khung giờ có giá bằng hoặc rẻ hơn, hoặc liên hệ chi nhánh.",
        { oldTotal: oldSlotsTotal, newTotal: newSlotsTotal },
      );
    }
    const refundDue = 0;

    const units = await this.prisma.court_units.findMany({
      where: { id: { in: [...new Set(prepared.map((slot) => slot.unitId))] } },
      select: { id: true, name: true },
    });
    const unitName = new Map(units.map((unit) => [unit.id, unit.name]));
    const summary = {
      oldTotal,
      newTotal,
      refundDue,
      slots: prepared.map((slot) => ({
        unitId: Number(slot.unitId),
        unitName: unitName.get(slot.unitId) ?? "",
        date: slot.date,
        startMinute: slot.startMinute,
        endMinute: slot.endMinute,
        price: slot.price,
      })),
    };

    try {
      await this.prisma.$transaction(async (tx) => {
        const fresh = await tx.court_bookings.findUnique({
          where: { id: bookingId },
          select: {
            status: true,
            checked_in_at: true,
            reschedule_count: true,
            court_booking_slots: { where: { status: "active" }, select: { id: true } },
          },
        });
        const sameSlots =
          fresh !== null &&
          fresh.court_booking_slots.length === oldSlots.length &&
          fresh.court_booking_slots.every((slot) => oldSlots.some((old) => old.id === slot.id));
        if (
          !fresh ||
          !sameSlots ||
          fresh.status !== row.status ||
          fresh.checked_in_at !== null ||
          fresh.reschedule_count !== row.reschedule_count
        ) {
          throw apiError(
            409,
            "booking_changed",
            "Đơn vừa được cập nhật, vui lòng tải lại rồi thử lại.",
          );
        }
        await tx.court_booking_slots.updateMany({
          where: { booking_id: bookingId, status: "active" },
          data: { status: "cancelled" },
        });
        await this.assertSlotsFree(tx, row.court_id, prepared, `reschedule:${bookingId}`);
        await tx.court_booking_slots.createMany({
          data: prepared.map((slot) => ({
            booking_id: bookingId,
            unit_id: slot.unitId,
            slot_date: dateValue(slot.date),
            start_minute: slot.startMinute,
            end_minute: slot.endMinute,
            price: slot.price,
            time_slot_id: slot.timeSlotId,
          })),
        });
        await tx.court_bookings.update({
          where: { id: bookingId },
          data: {
            ...(flags.weather
              ? {
                  total_amount: { increment: fee },
                  extra_amount: { increment: fee },
                  weather_resolution: "reschedule",
                  weather_resolved_at: now,
                }
              : { reschedule_count: { increment: 1 } }),
            rescheduled_at: now,
            updated_at: now,
          },
        });
        if (fee > 0) {
          await tx.court_booking_extras.create({
            data: {
              booking_id: bookingId,
              kind: "surcharge",
              label: "Phí đổi lịch do thời tiết",
              quantity: 1,
              unit_price: fee,
              amount: fee,
              note: "Đổi lịch do thời tiết",
              created_by: actorId,
              created_at: now,
            },
          });
        }
        if (input.dryRun) throw new DryRunDone();
      });
    } catch (error) {
      if (error instanceof DryRunDone) return { dryRun: true as const, ...summary, booking: null };
      if (isOverlapError(error)) {
        throw apiError(
          409,
          "slot_taken",
          "Khung giờ mới vừa có người đặt, vui lòng chọn giờ khác.",
        );
      }
      throw error;
    }
    // Khung giờ cũ của đơn vừa đổi giờ được nhả: báo người đang chờ
    await this.waitlist.notifyFreed(await this.waitlist.freedByBookings([bookingId]));
    if (actor === "admin") await this.notify.bookingEvent(bookingId, "rescheduled");
    return { dryRun: false as const, ...summary, booking: await this.byId(bookingId) };
  }

  /* ---------- Thời tiết xấu (như WeatherPolicyService của 365sport) ---------- */

  /**
   * Đơn có xử lý thời tiết được không: chưa huỷ, chưa từng xử lý thời tiết, đã thanh toán (đã xác nhận), thuộc sân NGOÀI
   * TRỜI và khung giờ sớm nhất nằm trong khoảng từ hôm nay đến `WEATHER_NEAR_FUTURE_DAYS` ngày tới.
   */
  private async weatherCheck(row: BookingRow): Promise<string | null> {
    if (row.status === "cancelled") return "Đơn này đã bị huỷ.";
    if (row.weather_resolution !== null) return "Đơn này đã được xử lý do thời tiết.";
    if (row.status !== "confirmed") {
      return "Đơn phải đã thanh toán hoặc đã đặt cọc mới áp dụng chính sách thời tiết.";
    }
    const court = await this.prisma.courts.findUnique({
      where: { id: row.court_id },
      select: { sport_categories: { select: { is_outdoor: true } } },
    });
    if (!court?.sport_categories.is_outdoor) {
      return "Chính sách thời tiết chỉ áp dụng cho sân ngoài trời.";
    }
    const active = row.court_booking_slots.filter((slot) => slot.status === "active");
    if (active.length === 0) return "Đơn không có khung giờ nào để xét.";
    const first = active.map((slot) => dateText(slot.slot_date)).sort()[0];
    const today = vietnamNow().date;
    if (first < today || first > addDaysText(today, WEATHER_NEAR_FUTURE_DAYS)) {
      return `Chính sách thời tiết chỉ áp dụng cho đơn từ hôm nay đến ${WEATHER_NEAR_FUTURE_DAYS} ngày tới.`;
    }
    return null;
  }

  private async weatherRow(id: number) {
    const row = await this.prisma.court_bookings.findUnique({
      where: { id: BigInt(id) },
      include: BOOKING_INCLUDE,
    });
    if (!row) throw apiError(404, "booking_not_found", "Không tìm thấy đơn đặt sân.");
    return row;
  }

  /** Đơn này áp dụng chính sách thời tiết được không (kèm lý do nếu không) và số tiền được hoàn nếu hoàn 100% */
  async weatherStatusOf(id: number) {
    const row = await this.weatherRow(id);
    const reason = await this.weatherCheck(row);
    return {
      eligible: reason === null,
      reason,
      resolution: row.weather_resolution,
      /** Số đã thu: hoàn 100% vì lỗi không phải do khách */
      refundAmount: Number(row.paid_amount),
    };
  }

  /**
   * Hoàn tiền do thời tiết: huỷ đơn, trả khung giờ và hoàn 100% số đã thu (thành khoản hoàn chờ xử lý), không theo chính
   * sách huỷ thường.
   */
  async weatherRefund(user: AuthUser, id: number) {
    const row = await this.weatherRow(id);
    const reason = await this.weatherCheck(row);
    if (reason) throw apiError(409, "weather_not_eligible", reason);
    return this.doCancel(row, {
      reason: "Hoàn tiền do thời tiết",
      refundAmount: Number(row.paid_amount),
      actorId: user.id,
      weather: true,
    });
  }

  /**
   * Đổi lịch do thời tiết: dịch cả đơn sang ngày giờ mới còn trống, tổng tiền giữ nguyên, có thể thu thêm phí đổi lịch (ghi
   * thành khoản phụ thu phải thu thêm). Không tính vào giới hạn đổi giờ.
   */
  async weatherReschedule(user: AuthUser, id: number, input: WeatherRescheduleInput) {
    const row = await this.weatherRow(id);
    const reason = await this.weatherCheck(row);
    if (reason) throw apiError(409, "weather_not_eligible", reason);
    return this.reschedule(
      row.id,
      {
        date: input.date,
        startMinute: input.startMinute,
        dryRun: input.dryRun,
        allowPriceDifference: true,
      },
      "admin",
      user.id,
      { weather: { fee: input.fee } },
    );
  }

  /**
   * Xoá HẲN đơn đặt sân (như `OrderController::destroy` của 365sport): không kiểm tra trạng thái, admin toàn quyền kể cả đơn đã
   * thanh toán; không khôi phục được. Khung giờ, thanh toán, khoản phát sinh và thông báo của đơn xoá theo (khoá ngoại
   * CASCADE). Trả về các mã đơn đã xoá; mã không tồn tại bị bỏ qua và liệt kê ở `notFound`.
   */
  async deleteBookings(ids: number[]) {
    const unique = [...new Set(ids)];
    const rows = await this.prisma.court_bookings.findMany({
      where: { id: { in: unique.map((id) => BigInt(id)) }, ...bookingScope() },
      select: { id: true, code: true },
    });
    const freed = await this.prisma.court_booking_slots.findMany({
      where: { booking_id: { in: rows.map((row) => row.id) }, status: "active" },
      select: { unit_id: true, slot_date: true, time_slot_id: true },
    });
    await this.prisma.$transaction(async (tx) => {
      // Dụng cụ đang thuê kèm đơn bị xoá: trả lại kho trước khi xoá dịch vụ của đơn
      await this.rentals.releaseBookings(
        tx,
        rows.map((row) => row.id),
      );
      // Đơn dùng gói bị xoá: trả lại buổi cho gói trước khi xoá nhật ký trừ buổi
      await this.packages.refundForBookings(
        tx,
        rows.map((row) => row.id),
      );
      await this.corporate.release(
        tx,
        rows.map((row) => row.id),
      );
      await tx.court_bookings.deleteMany({ where: { id: { in: rows.map((row) => row.id) } } });
    });
    await this.waitlist.notifyFreed(
      freed.flatMap((slot) =>
        slot.time_slot_id
          ? [
              {
                unitId: slot.unit_id,
                date: dateText(slot.slot_date),
                timeSlotId: slot.time_slot_id,
              },
            ]
          : [],
      ),
    );
    const done = new Set(rows.map((row) => Number(row.id)));
    return {
      deleted: rows.map((row) => ({ id: Number(row.id), code: row.code })),
      notFound: unique.filter((id) => !done.has(id)),
    };
  }

  /* ---------- Đặt định kỳ ---------- */

  /**
   * Lập kế hoạch từng buổi của chuỗi (mỗi tuần một buổi, cùng sân chơi và khung giờ): buổi nào đặt được kèm giá,
   * buổi nào không (ngoài giờ mở cửa, đã có đơn, đang giữ chỗ, đang bị khoá) kèm lý do.
   */
  private async planSeries(input: SeriesCreateInput) {
    const courtId = BigInt(input.courtId);
    const unitId = BigInt(input.unitId);
    const blocks = await this.prisma.court_slot_blocks.findMany({ where: { court_id: courtId } });
    const now = new Date();
    const items: {
      date: string;
      slot: PreparedSlot | null;
      issue: { code: string; message: string } | null;
    }[] = [];
    for (let week = 0; week < input.weeks; week++) {
      const date = addDaysText(input.startDate, 7 * week);
      let slot: PreparedSlot;
      try {
        [slot] = await this.prepare(
          input.courtId,
          [
            {
              unitId: input.unitId,
              date,
              startMinute: input.startMinute,
              endMinute: input.endMinute,
            },
          ],
          { allowPast: false },
        );
      } catch (error) {
        items.push({ date, slot: null, issue: describeError(error) });
        continue;
      }
      const range = {
        unit_id: unitId,
        ...overlapWhere(date, slot.startMinute, slot.endMinute),
      };
      let issue: { code: string; message: string } | null = null;
      if (isBlocked(blocks, unitId, date, slot.startMinute, slot.endMinute)) {
        issue = { code: "slot_blocked", message: "Khung giờ đang tạm đóng." };
      } else if (
        await this.prisma.court_booking_slots.findFirst({
          where: { ...range, status: "active" },
          select: { id: true },
        })
      ) {
        issue = { code: "slot_taken", message: "Đã có đơn khác ở khung giờ này." };
      } else if (
        await this.prisma.court_slot_holds.findFirst({
          where: { ...range, expires_at: { gte: now } },
          select: { id: true },
        })
      ) {
        issue = { code: "slot_held", message: "Khung giờ đang được người khác giữ chỗ." };
      }
      items.push({ date, slot: issue ? null : slot, issue });
    }
    return items;
  }

  /**
   * Admin tạo chuỗi đặt định kỳ: mỗi buổi là một đơn xác nhận riêng (chưa thu tiền, thu từng đơn như thường), giá tính
   * theo bảng giá của từng ngày. Có ngày không đặt được thì từ chối cả chuỗi trừ khi `skipUnavailable`; `dryRun` chỉ xem.
   */
  async createSeries(user: AuthUser, input: SeriesCreateInput) {
    await this.sweepExpired();
    const plan = await this.planSeries(input);
    const ok = plan.filter((item) => item.slot !== null);
    const bad = plan.filter((item) => item.slot === null);
    const serviceRows = await this.serviceExtras(input.courtId, input.services ?? []);
    const servicesPerSession = serviceRows.reduce((sum, row) => sum + row.amount, 0);
    const summary = {
      weeks: input.weeks,
      available: ok.length,
      unavailable: bad.length,
      servicesPerSession,
      total: ok.reduce((sum, item) => sum + (item.slot?.price ?? 0) + servicesPerSession, 0),
      dates: plan.map((item) => ({
        date: item.date,
        price: item.slot?.price ?? null,
        issue: item.issue,
      })),
    };
    if (input.dryRun) return { dryRun: true as const, ...summary, series: null };
    if (ok.length === 0) {
      throw apiError(
        409,
        "series_no_dates",
        "Không có ngày nào đặt được. Chọn sân chơi hoặc khung giờ khác.",
        { dates: summary.dates },
      );
    }
    if (bad.length > 0 && !input.skipUnavailable) {
      throw apiError(
        409,
        "series_conflict",
        `Có ${bad.length} ngày không đặt được. Bật "Bỏ qua ngày không đặt được" hoặc đổi khung giờ.`,
        { dates: summary.dates },
      );
    }

    const phone = normalizePhone(input.buyer.phone) ?? input.buyer.phone;
    const customer = await this.prisma.customers.findFirst({
      where: { phone, deleted_at: null },
      select: { id: true },
    });

    const courtId = BigInt(input.courtId);
    const unitId = BigInt(input.unitId);
    const now = new Date();
    try {
      const id = await this.prisma.$transaction(async (tx) => {
        const series = await tx.court_booking_series.create({
          data: {
            court_id: courtId,
            unit_id: unitId,
            weekday: weekdayOf(ok[0].date),
            start_minute: input.startMinute,
            end_minute: input.endMinute,
            date_from: dateValue(ok[0].date),
            date_to: dateValue(ok[ok.length - 1].date),
            buyer_name: input.buyer.name,
            buyer_phone: phone,
            buyer_email: input.buyer.email ?? null,
            customer_id: customer?.id ?? null,
            note: input.note ?? null,
            created_by: user.id,
            created_at: now,
            updated_at: now,
          },
          select: { id: true },
        });
        for (const item of ok) {
          const slot = item.slot as PreparedSlot;
          await this.assertSlotsFree(tx, courtId, [slot], `admin:${user.id}`);
          await tx.court_bookings.create({
            data: {
              code: newCode(vietnamNow(now).date),
              court_id: courtId,
              series_id: series.id,
              customer_id: customer?.id ?? null,
              created_by: user.id,
              buyer_name: input.buyer.name,
              buyer_phone: phone,
              buyer_email: input.buyer.email ?? null,
              source: "admin",
              status: "confirmed",
              total_amount: slot.price + servicesPerSession,
              extra_amount: servicesPerSession,
              deposit_amount: 0,
              paid_amount: input.paidNow ? slot.price + servicesPerSession : 0,
              note: input.note ?? null,
              created_at: now,
              updated_at: now,
              ...(serviceRows.length > 0
                ? {
                    court_booking_extras: {
                      create: serviceRows.map((row) => ({
                        ...row,
                        created_by: user.id,
                        created_at: now,
                      })),
                    },
                  }
                : {}),
              ...(input.paidNow && slot.price + servicesPerSession > 0
                ? {
                    court_booking_payments: {
                      create: {
                        kind: "payment",
                        method: input.paymentMethod,
                        amount: slot.price + servicesPerSession,
                        status: "paid",
                        paid_at: now,
                        created_by: user.id,
                        created_at: now,
                        updated_at: now,
                      },
                    },
                  }
                : {}),
              court_booking_slots: {
                create: {
                  unit_id: slot.unitId,
                  slot_date: dateValue(slot.date),
                  start_minute: slot.startMinute,
                  end_minute: slot.endMinute,
                  price: slot.price,
                  time_slot_id: slot.timeSlotId,
                },
              },
            },
          });
        }
        return series.id;
      });
      return { dryRun: false as const, ...summary, series: await this.seriesDetail(id) };
    } catch (error) {
      if (isOverlapError(error)) {
        throw apiError(409, "slot_taken", "Có khung giờ vừa có người đặt, vui lòng xem trước lại.");
      }
      throw error;
    }
  }

  private async seriesRow(id: bigint) {
    return this.prisma.court_booking_series.findUnique({
      where: { id },
      include: {
        courts: { select: { id: true, name: true } },
        court_units: { select: { id: true, name: true } },
        court_bookings: {
          orderBy: { id: "asc" },
          include: {
            court_booking_slots: { orderBy: [{ slot_date: "asc" }, { start_minute: "asc" }] },
          },
        },
      },
    });
  }

  private toSeriesDto(row: NonNullable<Awaited<ReturnType<BookingsService["seriesRow"]>>>) {
    const today = vietnamNow().date;
    const bookings = row.court_bookings.map((booking) => {
      const slot =
        booking.court_booking_slots.find((item) => item.status === "active") ??
        booking.court_booking_slots[0];
      return {
        id: Number(booking.id),
        code: booking.code,
        date: slot ? dateText(slot.slot_date) : dateText(row.date_from),
        startMinute: slot?.start_minute ?? row.start_minute,
        endMinute: slot?.end_minute ?? row.end_minute,
        status: booking.status,
        totalAmount: Number(booking.total_amount),
        paidAmount: Number(booking.paid_amount),
        checkedIn: booking.checked_in_at !== null,
      };
    });
    const upcoming = bookings.filter(
      (booking) =>
        (booking.status === "pending" || booking.status === "confirmed") && booking.date >= today,
    );
    return {
      id: Number(row.id),
      court: { id: Number(row.courts.id), name: row.courts.name },
      unit: { id: Number(row.court_units.id), name: row.court_units.name },
      weekday: row.weekday,
      startMinute: row.start_minute,
      endMinute: row.end_minute,
      dateFrom: dateText(row.date_from),
      dateTo: dateText(row.date_to),
      buyer: { name: row.buyer_name, phone: row.buyer_phone, email: row.buyer_email },
      note: row.note,
      cancelledAt: row.cancelled_at?.toISOString() ?? null,
      cancelReason: row.cancel_reason,
      createdAt: row.created_at?.toISOString() ?? null,
      counts: {
        total: bookings.length,
        upcoming: upcoming.length,
        cancelled: bookings.filter((booking) => booking.status === "cancelled").length,
      },
      nextDate: upcoming.map((booking) => booking.date).sort()[0] ?? null,
      bookings,
    };
  }

  /** Chi tiết một chuỗi: thông tin và các buổi (mỗi buổi là một đơn) */
  async seriesDetail(id: number | bigint) {
    const row = await this.seriesRow(BigInt(id));
    if (!row) throw apiError(404, "series_not_found", "Không tìm thấy chuỗi đặt định kỳ.");
    return this.toSeriesDto(row);
  }

  /** Danh sách chuỗi (đang hoạt động hoặc đã huỷ), tìm theo tên hoặc SĐT người đặt; không kèm danh sách buổi */
  async listSeries(query: SeriesListQuery) {
    const keyword = query.q?.trim();
    const where: Prisma.court_booking_seriesWhereInput = {
      ...(query.status === "active" && { cancelled_at: null }),
      ...(query.status === "cancelled" && { cancelled_at: { not: null } }),
      ...(keyword && {
        OR: [
          { buyer_name: { contains: keyword, mode: "insensitive" } },
          { buyer_phone: { contains: keyword.replace(/\s+/g, "") } },
        ],
      }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.court_booking_series.findMany({
        where,
        include: {
          courts: { select: { id: true, name: true } },
          court_units: { select: { id: true, name: true } },
          court_bookings: {
            include: {
              court_booking_slots: { orderBy: [{ slot_date: "asc" }, { start_minute: "asc" }] },
            },
          },
        },
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.court_booking_series.count({ where }),
    ]);
    return {
      items: rows.map((row) => ({ ...this.toSeriesDto(row), bookings: undefined })),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  /**
   * Huỷ cả chuỗi: huỷ từng buổi chưa diễn ra (đơn chờ hoặc đã xác nhận, chưa nhận sân, giờ bắt đầu còn ở phía trước)
   * theo đúng quy tắc huỷ của admin (tiền hoàn tính theo chính sách của cơ sở, thành khoản hoàn chờ xử lý). Buổi đã qua,
   * đã nhận sân hoặc đã huỷ giữ nguyên.
   */
  async cancelSeries(user: AuthUser, id: number, reason: string | null) {
    const row = await this.prisma.court_booking_series.findUnique({
      where: { id: BigInt(id) },
      include: {
        court_bookings: {
          where: { status: { in: ["pending", "confirmed"] }, checked_in_at: null },
          include: {
            court_booking_slots: {
              where: { status: "active" },
              orderBy: [{ slot_date: "asc" }, { start_minute: "asc" }],
            },
          },
        },
      },
    });
    if (!row) throw apiError(404, "series_not_found", "Không tìm thấy chuỗi đặt định kỳ.");
    const now = Date.now();
    const upcoming = row.court_bookings.filter((booking) => {
      const first = booking.court_booking_slots[0];
      return first && slotInstant(dateText(first.slot_date), first.start_minute).getTime() > now;
    });
    if (upcoming.length === 0) {
      throw apiError(
        409,
        "series_nothing_to_cancel",
        "Chuỗi không còn buổi nào chưa diễn ra để huỷ.",
      );
    }
    let refundDue = 0;
    for (const booking of upcoming) {
      const result = await this.cancel(
        user,
        { id: Number(booking.id) },
        { reason: reason ?? "Huỷ cả chuỗi đặt định kỳ" },
      );
      refundDue += result.refundDue;
    }
    const at = new Date();
    await this.prisma.court_booking_series.update({
      where: { id: row.id },
      data: { cancelled_at: at, cancel_reason: reason ?? "Huỷ cả chuỗi", updated_at: at },
    });
    return {
      cancelled: upcoming.length,
      refundDue,
      series: await this.seriesDetail(row.id),
    };
  }

  /* ---------- Khách vãng lai (không đăng nhập) ---------- */

  /** Chỉ những gì khách vãng lai cần thấy: không có ghi chú nội bộ, người tạo hay các khoản thu chi tiết */
  private toGuestDto(row: BookingRow) {
    const dto = this.toDto(row);
    const remaining = Math.max(0, dto.totalAmount - dto.paidAmount);
    const state =
      dto.status === "cancelled"
        ? "cancelled"
        : dto.paidAmount >= dto.totalAmount
          ? "paid"
          : dto.paidAmount >= dto.depositAmount && dto.paidAmount > 0
            ? "deposit_paid"
            : dto.paidAmount > 0
              ? "partial"
              : "unpaid";
    return {
      code: dto.code,
      status: dto.status,
      court: dto.court,
      slots: dto.slots.filter((slot) => slot.status === "active"),
      buyer: dto.buyer,
      note: dto.note,
      bankTransferStatus: dto.bankTransferStatus,
      checkedInAt: dto.checkedInAt,
      cancelledAt: dto.cancelledAt,
      cancelReason: dto.cancelReason,
      payment: {
        state,
        total: dto.totalAmount,
        deposit: dto.depositAmount,
        paid: dto.paidAmount,
        remaining,
        /** Hạn thanh toán của đơn chờ: quá hạn thì đơn tự huỷ */
        dueBy: dto.status === "pending" ? dto.expiresAt : null,
      },
    };
  }

  /**
   * Đơn của khách vãng lai theo mã đơn và số điện thoại. Mã sai, số điện thoại sai hay đơn của khách đã đăng ký đều trả
   * cùng một lỗi không tìm thấy để không lộ đơn của người khác.
   */
  async guestRow(code: string, phoneInput: string) {
    await this.sweepExpired();
    const phone = normalizePhone(phoneInput);
    const row = await this.prisma.court_bookings.findUnique({
      where: { code: code.trim().toUpperCase() },
      include: BOOKING_INCLUDE,
    });
    const owner = row ? (normalizePhone(row.buyer_phone) ?? row.buyer_phone) : null;
    if (!row || !phone || row.customer_id !== null || owner !== phone) {
      throw apiError(
        404,
        "booking_not_found",
        "Không tìm thấy đơn đặt sân. Kiểm tra lại mã đơn và số điện thoại.",
      );
    }
    return row;
  }

  /**
   * Khách vãng lai đặt sân: đơn chờ thanh toán, tự huỷ sau 15 phút (PayOS) hoặc 60 phút (chuyển khoản) nếu chưa trả cọc, không gắn tài khoản. Mỗi số điện thoại giữ tối đa 3 đơn chờ cùng lúc.
   */
  async createForGuest(input: GuestCreateInput, ip: string | null = null) {
    await this.sweepExpired();
    const phone = normalizePhone(input.buyer.phone);
    if (!phone) throw apiError(400, "phone_invalid", "Số điện thoại không hợp lệ.");

    const now = new Date();
    await this.assertRateLimit(ip);
    await this.assertPaymentReady(BigInt(input.courtId));

    const slots = await this.prepare(input.courtId, input.slots, {
      allowPast: false,
    });
    const packageUse = input.customerPackageId
      ? await this.coverWithPackage(null, input.courtId, slots, input.customerPackageId, phone)
      : null;
    const pricing = await this.price(input.courtId, slots, input.couponCodes, null, phone);
    const coach = input.coachId
      ? await this.coach.quote(input.courtId, input.coachId, slots)
      : null;
    const services = await this.serviceExtras(input.courtId, input.services);
    const total =
      pricing.total + (coach?.total ?? 0) + services.reduce((sum, row) => sum + row.amount, 0);
    // Đơn do gói chi trả hết thì không cần thu tiền, nên không đòi sân phải có tài khoản nhận tiền
    const free = packageUse !== null && total === 0;
    if (!free) await this.assertPaymentReady(BigInt(input.courtId));
    const created = await this.insert({
      courtId: BigInt(input.courtId),
      holderKey: `guest:${phone}`,
      slots,
      coupons: pricing.coupons,
      packageUse,
      coach,
      data: {
        ...pricingFields(pricing),
        ...this.coachFields(coach, now, services),
        customer_id: null,
        creator_ip: ip,
        buyer_name: input.buyer.name,
        buyer_phone: phone,
        buyer_email: input.buyer.email ?? null,
        source: "web",
        status: free ? "confirmed" : "pending",
        total_amount: total,
        deposit_amount: Math.round((total * DEPOSIT_PERCENT) / 100),
        note: input.note ?? null,
        guest_device_token: input.deviceToken ?? null,
        expires_at: free
          ? null
          : new Date(now.getTime() + (await this.payMinutesFor(BigInt(input.courtId))) * 60_000),
      },
    });
    return this.guestLookup(created.code, phone);
  }

  /** Gói còn dùng được của một số điện thoại ở một sân (khách vãng lai chọn khi đặt) */
  guestUsablePackages(courtId: number, phone: string) {
    return this.packages.usable(phone, courtId);
  }

  /**
   * Danh sách đơn của khách vãng lai theo số điện thoại (như `GET guest/orders?phone=`): mới nhất trước, tối đa 50 đơn,
   * không gồm đơn của khách đã đăng ký. Số điện thoại không hợp lệ hoặc chưa có đơn thì trả danh sách rỗng.
   */
  async guestList(phoneInput: string) {
    await this.sweepExpired();
    const phone = normalizePhone(phoneInput);
    if (!phone) return { items: [] };
    const rows = await this.prisma.court_bookings.findMany({
      where: { buyer_phone: phone, customer_id: null },
      include: BOOKING_INCLUDE,
      orderBy: { id: "desc" },
      take: 50,
    });
    return { items: rows.map((row) => this.toGuestDto(row)) };
  }

  /** Trạng thái đơn và thanh toán gọn để app hỏi lại định kỳ (như `GET guest/orders/{code}/payment-status`) */
  async guestPaymentStatus(code: string, phone: string) {
    const { code: orderCode, status, payment } = this.toGuestDto(await this.guestRow(code, phone));
    return { code: orderCode, status, payment };
  }

  /** Tra cứu đơn: khung giờ, trạng thái và trạng thái thanh toán (số còn lại, hạn thanh toán) */
  async guestLookup(code: string, phone: string) {
    return this.toGuestDto(await this.guestRow(code, phone));
  }

  /**
   * Trang xem đơn công khai theo mã (như `/thong-tin-dat-phong/{code}` của 365sport): ai có mã đơn cũng xem được, kể cả
   * đơn của khách đã đăng ký. Chỉ trả thông tin cần thiết để thanh toán và xem lịch; tên và số điện thoại người đặt bị che.
   */
  async publicRow(code: string) {
    await this.sweepExpired();
    const row = await this.prisma.court_bookings.findUnique({
      where: { code: code.trim().toUpperCase() },
      include: BOOKING_INCLUDE,
    });
    if (!row) throw apiError(404, "booking_not_found", "Không tìm thấy đơn đặt sân.");
    return row;
  }

  async publicByCode(code: string) {
    const row = await this.publicRow(code);
    const dto = this.toGuestDto(row);
    const phone = row.buyer_phone;
    const maskedName = row.buyer_name
      .split(/\s+/)
      .filter(Boolean)
      .map((word) => `${word.slice(0, 1)}***`)
      .join(" ");
    return {
      ...dto,
      buyer: {
        name: maskedName,
        phone: phone.length >= 6 ? `${phone.slice(0, 3)}****${phone.slice(-2)}` : "***",
        email: null,
      },
      note: null,
    };
  }

  async publicTransfer(code: string) {
    return this.transferFor(await this.publicRow(code));
  }

  async publicPayos(code: string) {
    const row = await this.publicRow(code);
    return this.payosLinkFor(row, this.customerDue(row));
  }

  /** Cập nhật thông tin liên hệ của đơn đang chờ thanh toán */
  async guestUpdate(code: string, input: GuestUpdateInput) {
    const row = await this.guestRow(code, input.phone);
    // Như bản cũ: chỉ sửa đơn đang chờ thanh toán
    if (row.status !== "pending") {
      throw apiError(409, "guest_update_closed", "Đơn này không còn cập nhật được.");
    }
    await this.prisma.court_bookings.update({
      where: { id: row.id },
      data: {
        ...(input.name !== undefined && { buyer_name: input.name }),
        ...(input.email !== undefined && { buyer_email: input.email }),
        ...(input.note !== undefined && { note: input.note }),
        ...(input.deviceToken !== undefined && { guest_device_token: input.deviceToken }),
        updated_at: new Date(),
      },
    });
    return this.guestLookup(code, input.phone);
  }

  /* ---------- Đọc, huỷ ---------- */

  /**
   * Trục thanh toán của đơn (tách khỏi trạng thái đơn như 365sport): chưa thu, thu một phần, đã thu đủ, hoàn tiền chờ xử lý,
   * đã hoàn tiền. Đơn đã huỷ chỉ có "hoàn tiền" khi có khoản hoàn; còn lại là "không thu".
   */
  private paymentStatusOf(row: BookingRow): BookingDto["paymentStatus"] {
    const refunds = row.court_booking_payments.filter((payment) => payment.kind === "refund");
    if (refunds.some((payment) => payment.status !== "paid")) return "refund_pending";
    if (refunds.length > 0) return "refunded";
    if (row.status === "cancelled") return "none";
    const paid = Number(row.paid_amount);
    const total = Number(row.total_amount);
    if (total > 0 && paid <= 0) return "unpaid";
    if (paid < total) return "partial";
    return "paid";
  }

  private toDto(row: BookingRow): BookingDto {
    return {
      id: Number(row.id),
      code: row.code,
      status: row.status === "confirmed" && row.no_show_at ? "no_show" : row.status,
      source: row.source,
      court: { id: Number(row.courts.id), name: row.courts.name, slug: row.courts.slug },
      buyer: { name: row.buyer_name, phone: row.buyer_phone, email: row.buyer_email },
      slots: row.court_booking_slots.map((slot) => ({
        id: Number(slot.id),
        unitId: Number(slot.unit_id),
        unitName: slot.court_units.name,
        date: dateText(slot.slot_date),
        startMinute: slot.start_minute,
        endMinute: slot.end_minute,
        price: Number(slot.price),
        status: slot.status,
      })),
      totalAmount: Number(row.total_amount),
      depositAmount: Number(row.deposit_amount),
      paidAmount: Number(row.paid_amount),
      note: row.note,
      adminNote: row.admin_note,
      expiresAt: row.expires_at?.toISOString() ?? null,
      checkedInAt: row.checked_in_at?.toISOString() ?? null,
      checkedOutAt: row.checked_out_at?.toISOString() ?? null,
      cancelledAt: row.cancelled_at?.toISOString() ?? null,
      cancelReason: row.cancel_reason,
      extraAmount: Number(row.extra_amount),
      bankTransferStatus: row.bank_transfer_status,
      paymentProof: row.payment_proof,
      couponDiscount: Number(row.coupon_discount),
      promotionDiscount: Number(row.promotion_discount),
      systemDiscount: Number(row.system_discount),
      coupons: Array.isArray(row.coupon_codes) ? (row.coupon_codes as BookingDto["coupons"]) : [],
      teamName: row.team_name,
      description: row.description,
      rescheduleCount: row.reschedule_count,
      weatherResolution: row.weather_resolution,
      rescheduledAt: row.rescheduled_at?.toISOString() ?? null,
      seriesId: row.series_id === null ? null : Number(row.series_id),
      cancelRequest: row.cancel_request_status
        ? {
            status: row.cancel_request_status as "pending" | "approved" | "rejected",
            requestedAt: row.cancel_requested_at?.toISOString() ?? null,
            reason: row.cancel_request_reason,
            reviewedAt: row.cancel_request_reviewed_at?.toISOString() ?? null,
            note: row.cancel_request_note,
          }
        : null,
      refundPreview: row.status === "confirmed" ? this.refundOf(row) : null,
      paymentStatus: this.paymentStatusOf(row),
      payments: row.court_booking_payments.map((payment) => ({
        id: Number(payment.id),
        kind: payment.kind,
        method: payment.method,
        amount: Number(payment.amount),
        status: payment.status,
        paidAt: payment.paid_at?.toISOString() ?? null,
      })),
      createdAt: row.created_at?.toISOString() ?? null,
    };
  }

  async byId(id: bigint): Promise<BookingDto> {
    const row = await this.prisma.court_bookings.findUnique({
      where: { id },
      include: BOOKING_INCLUDE,
    });
    if (!row) throw apiError(404, "booking_not_found", "Không tìm thấy đơn đặt sân.");
    return this.toDto(row);
  }

  /** Đơn của khách đang đăng nhập (mới nhất trước) */
  async mine(user: AuthUser, page: number, limit: number, courtId?: number) {
    await this.sweepExpired();
    const where: Prisma.court_bookingsWhereInput = {
      customer_id: user.id,
      ...(courtId && { court_id: BigInt(courtId) }),
    };
    const [rows, total, mine] = await Promise.all([
      this.prisma.court_bookings.findMany({
        where,
        include: BOOKING_INCLUDE,
        orderBy: { id: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.court_bookings.count({ where }),
      // Các sân khách từng đặt, để lọc theo sân ở trang tài khoản
      this.prisma.court_bookings.groupBy({ by: ["court_id"], where: { customer_id: user.id } }),
    ]);
    const courts = await this.prisma.courts.findMany({
      where: { id: { in: mine.map((item) => item.court_id) } },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
    return {
      items: rows.map((row) => this.toDto(row)),
      total,
      page,
      limit,
      courts: courts.map((court) => ({ id: Number(court.id), name: court.name })),
    };
  }

  /**
   * Tài khoản nhận tiền của một sân: tài khoản đang bật của đối tác sở hữu sân (ưu tiên đúng chi nhánh), không có thì
   * tài khoản mặc định của nền tảng trong biến môi trường, không có nữa thì `null` (chưa bật chuyển khoản).
   */
  /**
   * Như `payment_not_configured` của 365sport: sân chưa có tài khoản nhận tiền (của đối tác hoặc mặc định nền tảng) thì không
   * nhận đặt online, để khách không bị đẩy tới bước thanh toán rồi mới lỗi.
   */
  /**
   * Cách thu tiền hiệu lực của sân (như `Partner::effectivePaymentMethod` của 365sport): đối tác chọn PayOS hoặc chuyển
   * khoản; chọn chuyển khoản mà chưa có tài khoản nhận tiền, hoặc chọn PayOS mà chưa có khoá, thì dùng cách còn lại.
   * Đối tác chưa chọn (null): có tài khoản ngân hàng thì chuyển khoản, không thì PayOS. `null` khi không có cách nào.
   */
  async paymentMethodFor(courtId: bigint): Promise<PaymentMethod | null> {
    const court = await this.prisma.courts.findUnique({
      where: { id: courtId },
      select: { partner_id: true, partners: { select: { payment_method_preference: true } } },
    });
    const [account, payos] = await Promise.all([
      this.bankAccountFor(courtId),
      this.payos.available(court?.partner_id ?? null),
    ]);
    const choice = court?.partners?.payment_method_preference ?? null;
    const wantsBank = choice !== null && choice.startsWith("bank_transfer");
    if (choice === "payos") return payos ? "payos" : account ? "bank_transfer" : null;
    if (wantsBank) return account ? "bank_transfer" : payos ? "payos" : null;
    return account ? "bank_transfer" : payos ? "payos" : null;
  }

  /** Hạn thanh toán của đơn mới: PayOS 15 phút, chuyển khoản 60 phút */
  private async payMinutesFor(courtId: bigint): Promise<number> {
    return (await this.paymentMethodFor(courtId)) === "payos" ? PAYOS_MINUTES : PAYMENT_MINUTES;
  }

  /** Sân có tài khoản nhận tiền (chuyển khoản hoặc PayOS) chưa: trang xác nhận đặt lịch dùng để cảnh báo trước khi khách nhập thông tin */
  async isPaymentReady(courtId: bigint): Promise<boolean> {
    const court = await this.prisma.courts.findUnique({
      where: { id: courtId },
      select: { partner_id: true },
    });
    return Boolean(
      (await this.bankAccountFor(courtId)) ||
      (await this.payos.available(court?.partner_id ?? null)),
    );
  }

  private async assertPaymentReady(courtId: bigint) {
    if (!(await this.isPaymentReady(courtId))) {
      throw apiError(
        422,
        "payment_not_configured",
        "Sân này chưa nhận đặt online: chủ sân chưa thiết lập tài khoản nhận tiền. Vui lòng liên hệ sân để đặt.",
      );
    }
  }

  /**
   * Danh sách giao dịch thanh toán và hoàn tiền của mọi đơn (mới nhất trước): lọc theo loại, trạng thái và phương thức, kèm
   * mã đơn và sân. Dùng cho trang Giao dịch của admin.
   */
  async listPayments(query: PaymentListQuery) {
    const where: Prisma.court_booking_paymentsWhereInput = {
      AND: [{ court_bookings: bookingScope() }],
      ...(query.kind && { kind: query.kind }),
      ...(query.status && { status: query.status }),
      ...(query.method && { method: query.method }),
    };
    const [rows, total, paidSum] = await Promise.all([
      this.prisma.court_booking_payments.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        include: {
          court_bookings: {
            select: { id: true, code: true, buyer_name: true, courts: { select: { name: true } } },
          },
        },
      }),
      this.prisma.court_booking_payments.count({ where }),
      this.prisma.court_booking_payments.aggregate({
        where: { ...where, status: "paid" },
        _sum: { amount: true },
      }),
    ]);
    return {
      items: rows.map((row) => ({
        id: Number(row.id),
        bookingId: Number(row.court_bookings.id),
        bookingCode: row.court_bookings.code,
        buyer: row.court_bookings.buyer_name,
        court: row.court_bookings.courts.name,
        kind: row.kind,
        method: row.method,
        amount: Number(row.amount),
        status: row.status,
        providerRef: row.provider_ref,
        note: row.note,
        paidAt: row.paid_at?.toISOString() ?? null,
        createdAt: row.created_at?.toISOString() ?? null,
      })),
      total,
      page: query.page,
      limit: query.limit,
      /** Tổng tiền các giao dịch đã thanh toán khớp bộ lọc */
      paidTotal: Number(paidSum._sum.amount ?? 0),
    };
  }

  async bankAccountFor(courtId: bigint): Promise<BankAccount | null> {
    const court = await this.prisma.courts.findUnique({
      where: { id: courtId },
      select: { partner_id: true, branch_id: true },
    });
    if (court?.partner_id) {
      const accounts = await this.prisma.partner_sepay_accounts.findMany({
        where: { partner_id: court.partner_id, is_active: true },
        orderBy: { id: "asc" },
      });
      const own =
        accounts.find((item) => item.branch_id !== null && item.branch_id === court.branch_id) ??
        accounts.find((item) => item.branch_id === null);
      if (own) {
        return {
          bankName: own.bank_code,
          bankBin: own.bank_bin,
          accountNumber: own.account_number,
          accountHolder: own.account_holder,
        };
      }
    }
    const bin = this.config.get("PAYMENT_BANK_BIN", { infer: true });
    const number = this.config.get("PAYMENT_BANK_ACCOUNT", { infer: true });
    const holder = this.config.get("PAYMENT_BANK_HOLDER", { infer: true });
    if (!bin || !number || !holder) return null;
    return {
      bankName: this.config.get("PAYMENT_BANK_NAME", { infer: true }) ?? null,
      bankBin: bin,
      accountNumber: number,
      accountHolder: holder,
    };
  }

  /**
   * Thông tin chuyển khoản của đơn đang chờ thanh toán (VietQR, nội dung là mã đơn). `null` khi đơn không còn chờ thanh
   * toán, đã đủ tiền cọc hoặc chưa cấu hình tài khoản nhận tiền.
   */
  private async transferFor(row: BookingRow): Promise<TransferInfo | null> {
    // Đơn chờ thanh toán: số tiền cọc còn thiếu, hạn giữ chỗ. Đơn đã xác nhận có khoản phát sinh do khách tự đặt thêm:
    // phần chênh `total - paid`, hạn của mã QR phát sinh (15 phút)
    const due = this.customerDue(row);
    if (!due) return null;
    const { amount } = due;
    return this.transferInfo(row, amount, due.dueBy);
  }

  /**
   * Thông tin thanh toán của một khoản: VietQR (khi sân có tài khoản nhận tiền) và/hoặc PayOS (khi có khoá). Sân chỉ dùng
   * PayOS thì các trường ngân hàng để rỗng và `qrUrl` rỗng. `null` khi sân không có cách nhận tiền nào.
   */
  private async transferInfo(
    row: BookingRow,
    amount: number,
    dueBy: Date | null,
    /** `customer`: chỉ cách thu hiệu lực của sân; `admin`: cả hai để thu tại quầy hoặc gửi khách */
    mode: "customer" | "admin" = "customer",
  ): Promise<TransferInfo | null> {
    const [account, payos, method] = await Promise.all([
      this.bankAccountFor(row.courts.id),
      this.payos.available(row.courts.partner_id),
      this.paymentMethodFor(row.courts.id),
    ]);
    if (!method) return null;
    const bank = mode === "admin" || method === "bank_transfer" ? account : null;
    const withPayos = mode === "admin" ? payos : method === "payos";
    const qr = (target: BankAccount) => vietQrUrl(target, amount, row.code);
    return {
      ...(bank ?? { bankName: null, bankBin: "", accountNumber: "", accountHolder: "" }),
      amount,
      content: row.code,
      qrUrl: bank ? qr(bank) : "",
      dueBy: dueBy?.toISOString() ?? null,
      payos: withPayos,
      method,
      // Sân thu bằng PayOS: giữ sẵn tài khoản ngân hàng cho trường hợp PayOS lỗi
      fallback:
        method === "payos" && mode === "customer" && account
          ? {
              bankName: account.bankName,
              accountNumber: account.accountNumber,
              accountHolder: account.accountHolder,
              qrUrl: qr(account),
            }
          : null,
      proofStatus: row.bank_transfer_status,
    };
  }

  /** Khoản khách còn phải trả và hạn trả; `null` khi đơn không còn chờ thanh toán hoặc khoản phát sinh đã hết hạn */
  private customerDue(row: BookingRow): { amount: number; dueBy: Date | null } | null {
    const extra = row.status === "confirmed" && row.extra_due_at !== null;
    if (row.status !== "pending" && !extra) return null;
    const amount = extra
      ? Number(row.total_amount) - Number(row.paid_amount)
      : Number(row.deposit_amount) - Number(row.paid_amount);
    if (amount <= 0) return null;
    if (extra && row.extra_due_at && row.extra_due_at.getTime() < Date.now()) return null;
    return { amount, dueBy: extra ? row.extra_due_at : row.expires_at };
  }

  /** Khoản admin thu ở trang chi tiết đơn (đơn chờ thanh toán thu cọc còn thiếu, đơn đã xác nhận thu phần còn lại) */
  private adminDue(row: BookingRow): { amount: number; dueBy: Date | null } | null {
    if (row.status !== "pending" && row.status !== "confirmed") return null;
    const paid = Number(row.paid_amount);
    const deposit = Number(row.deposit_amount) - paid;
    const amount =
      row.status === "pending" && deposit > 0 ? deposit : Number(row.total_amount) - paid;
    if (amount <= 0) return null;
    return { amount, dueBy: row.status === "pending" ? row.expires_at : null };
  }

  private async payosLinkFor(row: BookingRow, due: { amount: number; dueBy: Date | null } | null) {
    if (!due) {
      throw apiError(409, "nothing_to_pay", "Đơn này không còn khoản nào cần thanh toán.");
    }
    try {
      return await this.payos.linkForBooking(
        { id: row.id, code: row.code, partnerId: row.courts.partner_id },
        due.amount,
        due.dueBy,
      );
    } catch (error) {
      await this.fallBackToBank(row, error);
      throw error;
    }
  }

  /**
   * PayOS lỗi (không tạo được link) mà sân có tài khoản ngân hàng: kéo hạn giữ chỗ lên 60 phút kể từ lúc tạo đơn như đơn
   * chuyển khoản, để khách chuyển khoản thay thế (như 365sport). Giao diện hiện tài khoản dự phòng trong `transfer.fallback`.
   */
  private async fallBackToBank(row: BookingRow, error: unknown) {
    const body = error instanceof HttpException ? error.getResponse() : null;
    const code =
      typeof body === "object" && body !== null ? (body as { code?: string }).code : null;
    if (row.status !== "pending" || !row.expires_at || !row.created_at) return;
    if (code !== "payos_error" || !(await this.bankAccountFor(row.courts.id))) return;
    const until = new Date(row.created_at.getTime() + PAYMENT_MINUTES * 60_000);
    if (until.getTime() <= row.expires_at.getTime()) return;
    await this.prisma.court_bookings.updateMany({
      where: { id: row.id, status: "pending" },
      data: { expires_at: until, updated_at: new Date() },
    });
  }

  /** Link thanh toán PayOS cho đơn của khách đã đăng nhập */
  async customerPayos(user: AuthUser, code: string) {
    const row = await this.customerRow(user, code);
    return this.payosLinkFor(row, this.customerDue(row));
  }

  /**
   * Trang kết quả sau PayOS: trạng thái đơn theo mã đơn PayOS (`orderCode` PayOS gắn vào địa chỉ quay về). Chỉ trả mã
   * đơn và trạng thái; xem chi tiết vẫn cần đăng nhập hoặc mã đơn kèm số điện thoại. Trạng thái do webhook cập nhật.
   */
  async payosReturn(orderCode: string) {
    if (!/^\d{6,20}$/.test(orderCode)) {
      throw apiError(404, "payment_not_found", "Không tìm thấy giao dịch thanh toán.");
    }
    await this.sweepExpired();
    const link = await this.prisma.court_payos_links.findUnique({
      where: { order_code: BigInt(orderCode) },
      select: { booking_id: true },
    });
    const row = link
      ? await this.prisma.court_bookings.findUnique({
          where: { id: link.booking_id },
          select: { code: true, status: true, paid_amount: true, total_amount: true },
        })
      : null;
    if (!row) throw apiError(404, "payment_not_found", "Không tìm thấy giao dịch thanh toán.");
    return {
      code: row.code,
      status: row.status,
      paid: Number(row.paid_amount),
      total: Number(row.total_amount),
    };
  }

  /** Link thanh toán PayOS cho đơn của khách vãng lai */
  async guestPayos(code: string, phone: string) {
    const row = await this.guestRow(code, phone);
    return this.payosLinkFor(row, this.customerDue(row));
  }

  /** Link thanh toán PayOS để admin gửi khách */
  async adminPayos(id: bigint) {
    const row = await this.prisma.court_bookings.findUniqueOrThrow({
      where: { id },
      include: BOOKING_INCLUDE,
    });
    return this.payosLinkFor(row, this.adminDue(row));
  }

  /** Thông tin chuyển khoản của một đơn theo mã nội bộ (đơn chờ thanh toán hoặc khoản phát sinh còn hạn) */
  async transferById(id: bigint) {
    const row = await this.prisma.court_bookings.findUniqueOrThrow({
      where: { id },
      include: BOOKING_INCLUDE,
    });
    return this.transferFor(row);
  }

  /**
   * Mã VietQR để admin thu tiền ở trang chi tiết đơn: đơn chờ thanh toán thu phần cọc còn thiếu (hết cọc thì thu phần còn lại),
   * đơn đã xác nhận thu phần còn lại `total - paid`. Đơn đã đóng, đã đủ tiền hoặc sân chưa có tài khoản nhận tiền thì null.
   */
  async adminTransfer(id: bigint) {
    const row = await this.prisma.court_bookings.findUniqueOrThrow({
      where: { id },
      include: BOOKING_INCLUDE,
    });
    const due = this.adminDue(row);
    if (!due) return null;
    const { amount } = due;
    return this.transferInfo(row, amount, due.dueBy, "admin");
  }

  /** Thông tin chuyển khoản của đơn khách vãng lai (mã đơn kèm số điện thoại) */
  async guestTransfer(code: string, phone: string) {
    return this.transferFor(await this.guestRow(code, phone));
  }

  /** Đơn của khách đã đăng nhập theo mã; đơn của người khác báo không tìm thấy */
  async customerRow(user: AuthUser, code: string) {
    await this.sweepExpired();
    const row = await this.prisma.court_bookings.findUnique({
      where: { code },
      include: BOOKING_INCLUDE,
    });
    if (!row || row.customer_id !== user.id) {
      throw apiError(404, "booking_not_found", "Không tìm thấy đơn đặt sân.");
    }
    return row;
  }

  /** Thông tin chuyển khoản của đơn của khách đã đăng nhập */
  async customerTransfer(user: AuthUser, code: string) {
    await this.sweepExpired();
    const row = await this.prisma.court_bookings.findUnique({
      where: { code },
      include: BOOKING_INCLUDE,
    });
    if (!row || row.customer_id !== user.id) {
      throw apiError(404, "booking_not_found", "Không tìm thấy đơn đặt sân.");
    }
    return this.transferFor(row);
  }

  /** Chi tiết đơn theo mã; khách chỉ xem được đơn của mình */
  async detailByCode(user: AuthUser, code: string) {
    await this.sweepExpired();
    const row = await this.prisma.court_bookings.findUnique({
      where: { code },
      include: BOOKING_INCLUDE,
    });
    if (!row || row.customer_id !== user.id) {
      throw apiError(404, "booking_not_found", "Không tìm thấy đơn đặt sân.");
    }
    return this.toDto(row);
  }

  /* ---------- Huỷ đơn, yêu cầu huỷ, hoàn tiền (như OrderCancelRequestService của 365sport) ---------- */

  /** Giờ bắt đầu khung giờ đầu tiên còn hiệu lực của đơn */
  private firstStart(row: BookingRow): Date | null {
    const active = row.court_booking_slots.filter((slot) => slot.status === "active");
    if (active.length === 0) return null;
    const starts = active.map((slot) =>
      slotInstant(dateText(slot.slot_date), slot.start_minute).getTime(),
    );
    return new Date(Math.min(...starts));
  }

  /** Tiền hoàn nếu huỷ NGAY BÂY GIỜ: số đã thu × phần trăm theo mốc giờ của chi nhánh */
  private refundOf(row: BookingRow): { percent: number; amount: number } {
    const start = this.firstStart(row);
    const hoursLeft = start ? (start.getTime() - Date.now()) / 3_600_000 : 0;
    const percent = refundPercentFor(readTiers(row.courts.cancellation_tiers), hoursLeft);
    return { percent, amount: refundAmountFor(Number(row.paid_amount), percent) };
  }

  /**
   * Huỷ thật: trả các khung giờ, ghi khoản hoàn chờ xử lý (nếu có) và đóng yêu cầu huỷ đang chờ (nếu có).
   * Hoàn tiền thực hiện ngoài hệ thống; nhân viên xác nhận ở trang Hoàn tiền.
   */
  private async doCancel(
    row: BookingRow,
    options: {
      reason: string;
      refundAmount: number;
      actorId: string | null;
      note?: string | null;
      /** Huỷ và hoàn tiền do thời tiết xấu: ghi `weather_resolution = refund` */
      weather?: boolean;
    },
  ) {
    const now = new Date();
    // Đơn doanh nghiệp không thu tiền từng đơn nên không có khoản hoàn nào
    if (row.corporate_account_id) options = { ...options, refundAmount: 0 };
    await this.prisma.$transaction(async (tx) => {
      await tx.court_booking_slots.updateMany({
        where: { booking_id: row.id },
        data: { status: "cancelled" },
      });
      await tx.court_bookings.update({
        where: { id: row.id },
        data: {
          status: "cancelled",
          cancelled_at: now,
          cancel_reason: options.reason,
          updated_at: now,
          ...(options.weather && { weather_resolution: "refund", weather_resolved_at: now }),
          ...(row.cancel_request_status === "pending" && {
            cancel_request_status: "approved",
            cancel_request_reviewed_at: now,
            cancel_request_reviewed_by: options.actorId,
            cancel_request_note: options.note ?? null,
          }),
        },
      });
      if (options.refundAmount > 0) {
        await tx.court_booking_payments.create({
          data: {
            booking_id: row.id,
            kind: "refund",
            method: null,
            amount: options.refundAmount,
            status: "pending",
            note: options.weather ? "Hoàn tiền do thời tiết" : "Hoàn tiền do huỷ đơn",
            created_by: options.actorId,
            created_at: now,
            updated_at: now,
          },
        });
      }
    });
    // Đơn dùng gói nhiều buổi bị huỷ: trả lại buổi cho gói
    await this.prisma.$transaction((tx) => this.packages.refundForBookings(tx, [row.id]));
    await this.prisma.$transaction((tx) => this.corporate.release(tx, [row.id]));
    // Đơn huỷ: dụng cụ thuê kèm đơn được trả lại kho
    await this.prisma.$transaction((tx) => this.rentals.releaseBookings(tx, [row.id]));
    // Như 365sport: đơn huỷ thu hồi điểm đã tích và trừ lại chi tiêu của hạng thành viên
    await this.membership.onBookingCancelled(row.id);
    // Khung giờ của đơn huỷ được nhả: báo người đang chờ
    await this.waitlist.notifyFreed(await this.waitlist.freedByBookings([row.id]));
    await this.notify.bookingEvent(row.id, "cancelled", {
      reason: options.reason,
      amount: options.refundAmount,
    });
    return { ...(await this.byId(row.id)), refundDue: options.refundAmount };
  }

  /**
   * Huỷ đơn. Admin: huỷ trực tiếp, tiền hoàn gợi ý theo chính sách của chi nhánh và sửa được trong khoảng 0 đến số
   * đã thu. Khách: đơn chưa thanh toán huỷ ngay (không có tiền để hoàn); đơn đã thanh toán chỉ **gửi yêu cầu huỷ** để
   * admin duyệt, khi khung giờ đầu tiên chưa bắt đầu.
   */
  async cancel(
    user: AuthUser,
    key: { code?: string; id?: number },
    input: { reason?: string | null; refundAmount?: number } = {},
  ): Promise<BookingDto & { refundDue: number; requested?: boolean }> {
    const row = await this.prisma.court_bookings.findUnique({
      where: key.code ? { code: key.code } : { id: BigInt(key.id ?? 0) },
      include: BOOKING_INCLUDE,
    });
    // Admin và chủ sân (đối tác, phạm vi sân đã giới hạn ở CourtScopeGuard) huỷ đơn trực tiếp; khách chỉ gửi yêu cầu
    const isAdmin = user.kind === "admin" || user.kind === "partner";
    if (!row || (!isAdmin && row.customer_id !== user.id)) {
      throw apiError(404, "booking_not_found", "Không tìm thấy đơn đặt sân.");
    }
    if (row.status === "cancelled") {
      throw apiError(409, "already_cancelled", "Đơn này đã được huỷ.");
    }
    if (row.status === "completed" || row.no_show_at) {
      throw apiError(409, "booking_closed", "Đơn đã kết thúc, không thể huỷ.");
    }

    if (isAdmin) {
      if (row.status !== "confirmed") {
        throw apiError(409, "cancel_unpaid", "Chỉ huỷ được đơn đã thanh toán.");
      }
      // Như bản cũ: admin huỷ thì mặc định hoàn toàn bộ số đã thu (mốc 70% chỉ áp cho khách tự huỷ), admin sửa được
      // Đơn doanh nghiệp không thu tiền từng đơn nên không có gì để hoàn; giờ được trả về hạn mức khi huỷ
      const refundAmount = row.corporate_account_id
        ? 0
        : (input.refundAmount ?? Number(row.paid_amount));
      if (refundAmount > Number(row.paid_amount)) {
        throw apiError(400, "refund_too_much", "Số tiền hoàn lớn hơn số đã thu.");
      }
      return this.doCancel(row, {
        reason: input.reason ?? "Admin huỷ",
        refundAmount,
        actorId: user.id,
      });
    }

    // Như bản cũ: đơn chưa thanh toán thì khách không huỷ được (hết hạn sẽ tự huỷ)
    if (row.status === "pending") {
      throw apiError(
        409,
        "cancel_unpaid",
        "Đơn chưa thanh toán nên chưa huỷ được, đơn sẽ tự huỷ khi hết hạn.",
      );
    }
    if (row.cancel_request_status === "pending") {
      throw apiError(
        409,
        "cancel_request_pending",
        "Yêu cầu huỷ của bạn đang chờ duyệt, vui lòng đợi phản hồi.",
      );
    }
    const start = this.firstStart(row);
    if (!start || start.getTime() <= Date.now()) {
      throw apiError(
        409,
        "cancel_not_allowed",
        "Đã tới hoặc qua giờ chơi, không thể gửi yêu cầu huỷ.",
      );
    }
    const now = new Date();
    await this.prisma.court_bookings.update({
      where: { id: row.id },
      data: {
        cancel_request_status: "pending",
        cancel_requested_at: now,
        cancel_request_reason: input.reason ?? null,
        cancel_request_reviewed_at: null,
        cancel_request_reviewed_by: null,
        cancel_request_note: null,
        updated_at: now,
      },
    });
    await this.notify.bookingEvent(row.id, "cancel_requested", { reason: input.reason ?? null });
    return { ...(await this.byId(row.id)), refundDue: 0, requested: true };
  }

  /** Khách xem trước: huỷ bây giờ có được không, hoàn bao nhiêu, chính sách của chi nhánh */
  async cancelPreview(user: AuthUser, code: string) {
    const row = await this.prisma.court_bookings.findUnique({
      where: { code },
      include: BOOKING_INCLUDE,
    });
    if (!row || row.customer_id !== user.id) {
      throw apiError(404, "booking_not_found", "Không tìm thấy đơn đặt sân.");
    }
    const start = this.firstStart(row);
    let reason: string | null = null;
    if (row.status === "cancelled") reason = "Đơn này đã được huỷ.";
    else if (row.status === "pending") {
      // Như 365sport: đơn chưa thanh toán không có nút huỷ, tự hết hạn nếu không trả tiền
      reason = "Đơn chưa thanh toán nên chưa huỷ được. Đơn sẽ tự hết hạn nếu bạn không thanh toán.";
    } else if (row.status === "completed" || row.no_show_at) {
      reason = "Đơn đã kết thúc, không thể huỷ.";
    } else if (row.status === "confirmed" && row.cancel_request_status === "pending") {
      reason = "Yêu cầu huỷ của bạn đang chờ duyệt.";
    } else if (row.status === "confirmed" && (!start || start.getTime() <= Date.now())) {
      reason = "Đã tới hoặc qua giờ chơi, không thể huỷ.";
    }
    const canCancel = reason === null;
    const refund = canCancel && row.status === "confirmed" ? this.refundOf(row) : null;
    const tiers = readTiers(row.courts.cancellation_tiers);
    return {
      code: row.code,
      canCancel,
      /** true = đơn chưa thanh toán, huỷ ngay; false = gửi yêu cầu để admin duyệt */
      immediate: row.status === "pending",
      refundPercent: refund?.percent ?? 0,
      refundAmount: refund?.amount ?? 0,
      requestStatus: row.cancel_request_status,
      policy: { tiers, defaultPercent: tiers ? null : DEFAULT_REFUND_PERCENT },
      reason,
    };
  }

  /** Admin duyệt yêu cầu huỷ: huỷ thật, hoàn theo chính sách tại thời điểm duyệt */
  async approveCancelRequest(user: AuthUser, id: number, note: string | null) {
    const row = await this.prisma.court_bookings.findUnique({
      where: { id: BigInt(id) },
      include: BOOKING_INCLUDE,
    });
    if (!row) throw apiError(404, "booking_not_found", "Không tìm thấy đơn đặt sân.");
    if (row.cancel_request_status !== "pending" || row.status !== "confirmed") {
      throw apiError(409, "no_cancel_request", "Đơn này không có yêu cầu huỷ nào đang chờ duyệt.");
    }
    const start = this.firstStart(row);
    if (!start || start.getTime() <= Date.now()) {
      throw apiError(
        409,
        "cancel_not_allowed",
        "Đã tới hoặc qua giờ chơi, không huỷ theo yêu cầu được nữa. Hãy từ chối yêu cầu.",
      );
    }
    return this.doCancel(row, {
      reason: row.cancel_request_reason ?? "Khách huỷ",
      refundAmount: this.refundOf(row).amount,
      actorId: user.id,
      note,
    });
  }

  /** Admin từ chối yêu cầu huỷ: đơn giữ nguyên, khách được gửi lại yêu cầu mới */
  async rejectCancelRequest(user: AuthUser, id: number, note: string | null) {
    const now = new Date();
    const done = await this.prisma.court_bookings.updateMany({
      where: { id: BigInt(id), cancel_request_status: "pending" },
      data: {
        cancel_request_status: "rejected",
        cancel_request_reviewed_at: now,
        cancel_request_reviewed_by: user.id,
        cancel_request_note: note,
        updated_at: now,
      },
    });
    if (done.count === 0) {
      throw apiError(409, "no_cancel_request", "Đơn này không có yêu cầu huỷ nào đang chờ duyệt.");
    }
    await this.notify.bookingEvent(id, "cancel_rejected", { reason: note });
    return this.byId(BigInt(id));
  }

  /** Các khoản hoàn tiền: chờ xử lý, đã hoàn, hoặc tất cả; tìm theo mã đơn, tên, SĐT */
  async refunds(query: {
    status: "pending" | "done" | "all";
    q?: string;
    page: number;
    limit: number;
  }) {
    const where: Prisma.court_booking_paymentsWhereInput = {
      AND: [{ court_bookings: bookingScope() }],
      kind: "refund",
      ...(query.status === "pending" && { status: "pending" }),
      ...(query.status === "done" && { status: "paid" }),
      ...(query.q && {
        court_bookings: {
          OR: [
            { code: { contains: query.q.toUpperCase() } },
            { buyer_name: { contains: query.q, mode: "insensitive" } },
            { buyer_phone: { contains: query.q } },
          ],
        },
      }),
    };
    const [rows, total, pending] = await Promise.all([
      this.prisma.court_booking_payments.findMany({
        where,
        include: {
          court_bookings: {
            select: {
              id: true,
              code: true,
              buyer_name: true,
              buyer_phone: true,
              cancelled_at: true,
              courts: { select: { name: true } },
            },
          },
        },
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.court_booking_payments.count({ where }),
      this.prisma.court_booking_payments.aggregate({
        where: { kind: "refund", status: "pending" },
        _count: { _all: true },
        _sum: { amount: true },
      }),
    ]);
    return {
      items: rows.map((row) => ({
        id: Number(row.id),
        bookingId: Number(row.court_bookings.id),
        code: row.court_bookings.code,
        buyer: { name: row.court_bookings.buyer_name, phone: row.court_bookings.buyer_phone },
        court: row.court_bookings.courts.name,
        amount: Number(row.amount),
        status: row.status,
        method: row.method,
        note: row.note,
        cancelledAt: row.court_bookings.cancelled_at?.toISOString() ?? null,
        paidAt: row.paid_at?.toISOString() ?? null,
      })),
      total,
      page: query.page,
      limit: query.limit,
      pendingCount: pending._count._all,
      pendingAmount: Number(pending._sum.amount ?? 0),
    };
  }

  /** Nhân viên xác nhận đã hoàn tiền cho khách (tiền mặt hoặc chuyển khoản); không xử lý trùng */
  async completeRefund(
    user: AuthUser,
    id: number,
    input: { method: "cash" | "bank_transfer"; note?: string | null },
  ) {
    // Khoản hoàn của đơn ngoài phạm vi (đối tác khác, cơ sở không được gán) coi như không tồn tại
    const row = await this.prisma.court_booking_payments.findFirst({
      where: { id: BigInt(id), court_bookings: bookingScope() },
    });
    if (!row || row.kind !== "refund") {
      throw apiError(404, "refund_not_found", "Không tìm thấy khoản hoàn tiền.");
    }
    const now = new Date();
    // Điều kiện trong `where` để hai lần bấm cùng lúc chỉ một lần ghi được
    const done = await this.prisma.court_booking_payments.updateMany({
      where: { id: row.id, status: "pending" },
      data: {
        status: "paid",
        method: input.method,
        paid_at: now,
        updated_at: now,
        ...(input.note ? { note: input.note } : {}),
        raw: { completedBy: user.id },
      },
    });
    if (done.count === 0) {
      throw apiError(409, "refund_already_done", "Khoản hoàn tiền này đã được xử lý trước đó.");
    }
    await this.notify.bookingEvent(row.booking_id, "refunded", { amount: Number(row.amount) });
    return { id, status: "paid" as const, method: input.method, paidAt: now.toISOString() };
  }

  /* ---------- Admin ---------- */

  /** Bộ lọc dùng chung cho danh sách và xuất file: sân, yêu cầu huỷ, ngày chơi (một ngày hoặc khoảng), từ khoá */
  /** Các đơn có đúng 1, đúng 2 hoặc từ 3 khung giờ (đang giữ) trở lên */
  private async slotCountIds(slots: "1" | "2" | "3"): Promise<bigint[]> {
    const having =
      slots === "1"
        ? Prisma.sql`count(*) = 1`
        : slots === "2"
          ? Prisma.sql`count(*) = 2`
          : Prisma.sql`count(*) >= 3`;
    const rows = await this.prisma.$queryRaw<{ booking_id: bigint }[]>(
      Prisma.sql`select booking_id from court_booking_slots where status = 'active' group by booking_id having ${having}`,
    );
    return rows.map((row) => row.booking_id);
  }

  /** Các đơn theo trạng thái thanh toán (không tính đơn đã huỷ, trừ lọc hoàn tiền) */
  private async paymentIds(payment: "unpaid" | "partial" | "paid" | "refund"): Promise<bigint[]> {
    const where =
      payment === "unpaid"
        ? Prisma.sql`status <> 'cancelled' and total_amount > 0 and paid_amount = 0`
        : payment === "partial"
          ? Prisma.sql`status <> 'cancelled' and paid_amount > 0 and paid_amount < total_amount`
          : payment === "paid"
            ? Prisma.sql`status <> 'cancelled' and paid_amount >= total_amount`
            : Prisma.sql`exists (select 1 from court_booking_payments p where p.booking_id = court_bookings.id and p.kind = 'refund')`;
    const rows = await this.prisma.$queryRaw<{ id: bigint }[]>(
      Prisma.sql`select id from court_bookings where ${where}`,
    );
    return rows.map((row) => row.id);
  }

  /** Giao của các bộ lọc theo danh sách mã (số khung giờ, trạng thái thanh toán); undefined là không lọc */
  private async idFilters(query: Pick<AdminListQuery, "slots" | "payment">) {
    let ids: bigint[] | undefined;
    for (const part of [
      query.slots ? await this.slotCountIds(query.slots) : undefined,
      query.payment ? await this.paymentIds(query.payment) : undefined,
    ]) {
      if (!part) continue;
      ids = ids ? ids.filter((id) => part.includes(id)) : part;
    }
    return ids;
  }

  private adminBase(
    query: Pick<
      AdminListQuery,
      | "courtId"
      | "cancelRequest"
      | "date"
      | "from"
      | "to"
      | "q"
      | "method"
      | "hasServices"
      | "createdFrom"
      | "createdTo"
    > & { slotIds?: bigint[] },
  ): Prisma.court_bookingsWhereInput {
    const slotDate = query.date
      ? dateValue(query.date)
      : query.from || query.to
        ? {
            ...(query.from && { gte: dateValue(query.from) }),
            ...(query.to && { lte: dateValue(query.to) }),
          }
        : undefined;
    return {
      // Nhân viên bị giới hạn cơ sở hoặc chỉ xem đơn của mình: bộ lọc của người dùng chỉ thu hẹp thêm
      AND: [bookingScope()],
      ...(query.courtId && { court_id: BigInt(query.courtId) }),
      ...(query.cancelRequest && { cancel_request_status: "pending" }),
      ...(query.method && {
        court_booking_payments: {
          some: { kind: "payment", status: "paid", method: query.method },
        },
      }),
      ...(query.hasServices && {
        court_booking_extras: { some: { voided_at: null, kind: { in: ["service", "rental"] } } },
      }),
      ...((query.createdFrom || query.createdTo) && {
        created_at: {
          ...(query.createdFrom && { gte: new Date(`${query.createdFrom}T00:00:00+07:00`) }),
          ...(query.createdTo && {
            lt: new Date(new Date(`${query.createdTo}T00:00:00+07:00`).getTime() + 86_400_000),
          }),
        },
      }),
      ...(query.slotIds && { id: { in: query.slotIds } }),
      ...(slotDate && { court_booking_slots: { some: { slot_date: slotDate, status: "active" } } }),
      ...(query.q && {
        OR: [
          { code: { contains: query.q.toUpperCase() } },
          { buyer_name: { contains: query.q, mode: "insensitive" } },
          { buyer_phone: { contains: query.q } },
        ],
      }),
    };
  }

  /**
   * Bộ lọc theo trạng thái hiển thị: "no_show" là đơn đã xác nhận có `no_show_at` (bản cũ không đổi `status` khi vắng
   * mặt), "confirmed" là đơn đã xác nhận chưa vắng mặt.
   */
  private statusWhere(status?: string): Prisma.court_bookingsWhereInput {
    if (!status) return {};
    if (status === "no_show") return { status: "confirmed", no_show_at: { not: null } };
    if (status === "confirmed") return { status: "confirmed", no_show_at: null };
    return { status };
  }

  async adminList(query: AdminListQuery) {
    await this.sweepExpired();
    const slotIds = await this.idFilters(query);
    const base = this.adminBase({ ...query, slotIds });
    const where = { ...base, ...this.statusWhere(query.status) };
    const [rows, total, groups, noShows, cancelRequestsPending] = await Promise.all([
      this.prisma.court_bookings.findMany({
        where,
        include: BOOKING_INCLUDE,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.court_bookings.count({ where }),
      this.prisma.court_bookings.groupBy({ by: ["status"], where: base, _count: { _all: true } }),
      this.prisma.court_bookings.count({ where: { ...base, ...this.statusWhere("no_show") } }),
      this.prisma.court_bookings.count({
        where: { cancel_request_status: "pending", ...bookingScope() },
      }),
    ]);
    return {
      items: rows.map((row) => this.toDto(row)),
      total,
      page: query.page,
      limit: query.limit,
      stats: {
        ...Object.fromEntries(groups.map((group) => [group.status, group._count._all])),
        // Đơn vắng mặt vẫn là "confirmed" trong database nhưng tính riêng ở thẻ "Vắng mặt"
        confirmed:
          (groups.find((group) => group.status === "confirmed")?._count._all ?? 0) - noShows,
        no_show: noShows,
      },
      cancelRequestsPending,
    };
  }

  adminDetail(id: number) {
    return this.byId(BigInt(id));
  }

  /** Đổi trạng thái (xác nhận, hoàn thành, vắng mặt) và ghi chú nội bộ */
  /** Xuất đơn theo bộ lọc ra CSV (tối đa 5.000 đơn mới nhất); `truncated` báo còn đơn chưa xuất */
  async adminExport(query: AdminExportQuery) {
    const slotIds = await this.idFilters(query);
    const where: Prisma.court_bookingsWhereInput = {
      AND: [
        this.adminBase({ ...query, slotIds }),
        this.statusWhere(query.status),
        ...(query.ids ? [{ id: { in: query.ids.split(",").map(BigInt) } }] : []),
      ],
    };
    const rows = await this.prisma.court_bookings.findMany({
      where,
      include: BOOKING_INCLUDE,
      orderBy: { id: "desc" },
      take: EXPORT_LIMIT + 1,
    });
    const truncated = rows.length > EXPORT_LIMIT;
    const items = rows.slice(0, EXPORT_LIMIT).map((row) => this.toDto(row));
    const today = vietnamNow().date;
    if (query.format === "accounting") {
      const ids = items.map((item) => BigInt(item.id));
      const [extras, invoices] = await Promise.all([
        this.prisma.court_booking_extras.findMany({
          where: { booking_id: { in: ids }, voided_at: null },
          orderBy: { id: "asc" },
        }),
        this.prisma.court_invoice_requests.findMany({
          where: { booking_id: { in: ids }, status: "issued" },
          select: { booking_id: true },
        }),
      ]);
      const issued = new Set(invoices.map((invoice) => Number(invoice.booking_id)));
      const accounting = items
        .filter((item) => item.status !== "cancelled")
        .map((item) => ({
          courtName: item.court.name,
          createdAt: item.createdAt,
          buyerName: item.buyer.name,
          adminNote: item.adminNote,
          slots: item.slots
            .filter((slot) => slot.status === "active")
            .map((slot) => ({
              date: slot.date,
              unitName: slot.unitName,
              startMinute: slot.startMinute,
              endMinute: slot.endMinute,
              price: slot.price,
            })),
          extras: extras
            .filter((extra) => Number(extra.booking_id) === item.id)
            .map((extra) => ({
              label: extra.label,
              quantity: extra.quantity,
              unitPrice: Number(extra.unit_price),
              amount: Number(extra.amount),
            })),
          totalAmount: item.totalAmount,
          invoiceIssued: issued.has(item.id),
        }));
      return {
        filename: `ke-toan-${today}.xlsx`,
        count: accounting.length,
        truncated,
        xlsx: (await accountingToXlsx(accounting)).toString("base64"),
      };
    }
    const exported = items.map((item) => ({
      code: item.code,
      status: item.status,
      source: item.source,
      courtName: item.court.name,
      slots: item.slots
        .filter((slot) => slot.status === "active")
        .map((slot) => ({
          date: slot.date,
          unitName: slot.unitName,
          startMinute: slot.startMinute,
          endMinute: slot.endMinute,
        })),
      buyerName: item.buyer.name,
      buyerPhone: item.buyer.phone,
      buyerEmail: item.buyer.email,
      totalAmount: item.totalAmount,
      depositAmount: item.depositAmount,
      paidAmount: item.paidAmount,
      note: item.note,
      adminNote: item.adminNote,
      createdAt: item.createdAt,
    }));
    if (query.format === "xlsx") {
      return {
        filename: `don-dat-san-${today}.xlsx`,
        count: items.length,
        truncated,
        xlsx: (await bookingsToXlsx(exported)).toString("base64"),
      };
    }
    return {
      filename: `don-dat-san-${today}.csv`,
      count: items.length,
      truncated,
      csv: bookingsToCsv(exported),
    };
  }

  /**
   * Đánh dấu khách đã đặt (đã xác nhận, tức đã thanh toán hoặc cọc) mà không đến, như `Order::markNoShow` của 365sport:
   * chỉ ghi nhãn `no_show_at` và cộng `customers.no_show_count`; KHÔNG đổi `status`, không giải phóng khung giờ, không
   * hoàn tiền. Chỉ đánh dấu một lần (cập nhật có điều kiện nên bấm đúp không cộng hai lần).
   */
  private async markNoShow(row: {
    id: bigint;
    status: string;
    checked_in_at: Date | null;
    court_booking_slots: { status: string; slot_date: Date; start_minute: number }[];
  }) {
    if (row.checked_in_at || row.status === "completed") {
      throw apiError(409, "already_checked_in", "Đơn đã nhận sân, không đánh dấu vắng mặt được.");
    }
    if (row.status !== "confirmed") {
      throw apiError(
        409,
        "not_payable",
        "Chỉ đơn đã thanh toán (đã xác nhận) mới đánh dấu vắng mặt được.",
      );
    }
    // Như 365sport: chỉ đánh dấu vắng mặt khi giờ chơi sớm nhất đã qua
    const starts = row.court_booking_slots
      .filter((slot) => slot.status === "active")
      .map((slot) => slotInstant(dateText(slot.slot_date), slot.start_minute).getTime());
    if (starts.length > 0 && Math.min(...starts) > Date.now()) {
      throw apiError(
        409,
        "no_show_too_early",
        "Chưa tới giờ chơi nên chưa đánh dấu vắng mặt được.",
      );
    }
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const done = await tx.court_bookings.updateMany({
        where: { id: row.id, status: "confirmed", no_show_at: null, checked_in_at: null },
        data: { no_show_at: now, updated_at: now },
      });
      if (done.count === 0) {
        throw apiError(409, "booking_no_show", "Đơn này đã được đánh dấu vắng mặt.");
      }
      const booking = await tx.court_bookings.findUnique({
        where: { id: row.id },
        select: { customer_id: true },
      });
      if (booking?.customer_id) {
        await tx.customers.update({
          where: { id: booking.customer_id },
          data: { no_show_count: { increment: 1 } },
        });
      }
    });
    return this.byId(row.id);
  }

  async adminUpdate(
    id: number,
    input: {
      status?: string;
      adminNote?: string | null;
      buyerName?: string;
      buyerPhone?: string;
      buyerEmail?: string | null;
      teamName?: string | null;
      description?: string | null;
      note?: string | null;
    },
  ) {
    const row = await this.prisma.court_bookings.findUnique({
      where: { id: BigInt(id) },
      include: { court_booking_slots: true },
    });
    if (!row) throw apiError(404, "booking_not_found", "Không tìm thấy đơn đặt sân.");
    if (input.status && row.status === "cancelled") {
      throw apiError(409, "already_cancelled", "Đơn đã huỷ, không đổi trạng thái được.");
    }
    if (input.status === "completed") {
      throw apiError(400, "use_check_out", "Hoàn thành đơn bằng thao tác Trả sân.");
    }
    if (input.status === "no_show") return this.markNoShow(row);
    if (input.status === "confirmed" && row.status !== "pending") {
      throw apiError(409, "not_pending", "Chỉ đơn chờ thanh toán mới xác nhận được.");
    }
    const now = new Date();
    // Đổi số điện thoại: chuẩn hoá, và nối lại với tài khoản khách có số mới (nếu có)
    let phoneData: { buyer_phone: string; customer_id: string | null } | null = null;
    if (input.buyerPhone !== undefined) {
      const phone = normalizePhone(input.buyerPhone);
      if (!phone) {
        throw apiError(400, "invalid_phone", "Số điện thoại chưa đúng. Ví dụ: 0912 345 678");
      }
      const customer = await this.prisma.customers.findFirst({
        where: { phone, deleted_at: null },
        select: { id: true },
      });
      phoneData = { buyer_phone: phone, customer_id: customer?.id ?? null };
    }
    await this.prisma.court_bookings.update({
      where: { id: row.id },
      data: {
        ...(input.status && { status: input.status, expires_at: null }),
        ...(input.adminNote !== undefined && { admin_note: input.adminNote }),
        ...(input.buyerName !== undefined && { buyer_name: input.buyerName }),
        ...(input.buyerEmail !== undefined && { buyer_email: input.buyerEmail }),
        ...(input.teamName !== undefined && { team_name: input.teamName }),
        ...(input.description !== undefined && { description: input.description }),
        ...(input.note !== undefined && { note: input.note }),
        ...phoneData,
        updated_at: now,
      },
    });
    return this.byId(row.id);
  }

  /* ---------- Nhận sân, trả sân, mã QR (như OrderLifecycleService của 365sport) ---------- */

  /** Mã nhận sân 8 ký tự (HMAC theo mã đơn): chỉ khách sở hữu đơn lấy được, nhân viên quét hoặc nhập để nhận sân */
  private checkInCode(code: string): string {
    const secret = this.config.get("JWT_SECRET", { infer: true });
    return createHmac("sha256", secret).update(code).digest("hex").slice(0, 8).toUpperCase();
  }

  private codeMatches(code: string, given: string): boolean {
    const expected = Buffer.from(this.checkInCode(code));
    const actual = Buffer.from(given.trim().toUpperCase());
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }

  /** Cửa sổ nhận sân: từ 30 phút trước giờ chơi đầu tiên đến hết khung giờ cuối (chỉ tính khung còn hiệu lực) */
  private checkInWindow(
    slots: { slot_date: Date; start_minute: number; end_minute: number; status: string }[],
  ): { from: Date; until: Date } | null {
    const active = slots.filter((slot) => slot.status === "active");
    if (active.length === 0) return null;
    const starts = active.map((slot) => slotInstant(dateText(slot.slot_date), slot.start_minute));
    const ends = active.map((slot) => slotInstant(dateText(slot.slot_date), slot.end_minute));
    return {
      from: new Date(Math.min(...starts.map((d) => d.getTime())) - CHECKIN_EARLY_MINUTES * 60_000),
      until: new Date(Math.max(...ends.map((d) => d.getTime()))),
    };
  }

  /** Mã nhận sân và QR của đơn cho khách sở hữu đơn (chỉ đơn đã xác nhận, chưa huỷ) */
  async checkInCodeFor(user: AuthUser, code: string) {
    const row = await this.prisma.court_bookings.findUnique({
      where: { code },
      include: { court_booking_slots: true },
    });
    if (!row || row.customer_id !== user.id) {
      throw apiError(404, "booking_not_found", "Không tìm thấy đơn đặt sân.");
    }
    if (row.status !== "confirmed") {
      throw apiError(
        422,
        "check_in_code_unavailable",
        "Chỉ đơn đã thanh toán và còn hiệu lực mới có mã nhận sân.",
      );
    }
    const window = this.checkInWindow(row.court_booking_slots);
    return {
      code: row.code,
      checkInCode: this.checkInCode(row.code),
      qrPayload: `SPORT365:${row.code}:${this.checkInCode(row.code)}`,
      checkedInAt: row.checked_in_at?.toISOString() ?? null,
      validFrom: window?.from.toISOString() ?? null,
      validUntil: window?.until.toISOString() ?? null,
    };
  }

  /**
   * Nhận sân. Chỉ đơn đã xác nhận (đã thanh toán), chưa huỷ, chưa vắng mặt, chưa nhận sân. Phải trong cửa sổ từ 30 phút
   * trước giờ chơi đầu tiên đến hết giờ cuối; nhân viên có thể ép (`force`) để sửa sai sót, khách quét mã thì không.
   */
  async checkIn(
    user: AuthUser,
    key: { id?: number; code?: string },
    options: { code?: string; force?: boolean } = {},
  ) {
    const row = await this.prisma.court_bookings.findUnique({
      where: key.code ? { code: key.code } : { id: BigInt(key.id ?? 0) },
      include: { court_booking_slots: true },
    });
    if (!row) throw apiError(404, "booking_not_found", "Không tìm thấy đơn đặt sân.");
    if (options.code && !this.codeMatches(row.code, options.code)) {
      throw apiError(422, "check_in_code_invalid", "Mã nhận sân không khớp với đơn này.");
    }
    if (row.status === "cancelled") {
      throw apiError(
        409,
        row.weather_resolution === "refund" ? "weather_refunded" : "booking_cancelled",
        row.weather_resolution === "refund"
          ? "Đơn đã được hoàn tiền do thời tiết, không nhận sân được."
          : "Đơn này đã bị huỷ.",
      );
    }
    if (row.no_show_at) {
      throw apiError(409, "booking_no_show", "Đơn này đã được đánh dấu vắng mặt.");
    }
    if (row.status === "pending") {
      throw apiError(409, "not_paid", "Chỉ đơn đã thanh toán mới nhận sân được.");
    }
    if (row.checked_out_at || row.status === "completed") {
      throw apiError(409, "already_checked_out", "Đơn này đã trả sân.");
    }
    if (row.checked_in_at) throw apiError(409, "already_checked_in", "Đơn này đã nhận sân.");

    if (!options.force) {
      const window = this.checkInWindow(row.court_booking_slots);
      const now = Date.now();
      if (window && now < window.from.getTime()) {
        throw apiError(
          409,
          "too_early",
          `Chỉ nhận sân được từ ${CHECKIN_EARLY_MINUTES} phút trước giờ chơi.`,
        );
      }
      if (window && now > window.until.getTime()) {
        throw apiError(409, "too_late", "Đã quá giờ chơi của đơn này.");
      }
    }

    const now = new Date();
    // Điều kiện trong `where` để hai lần bấm cùng lúc chỉ một lần ghi được
    const done = await this.prisma.court_bookings.updateMany({
      where: { id: row.id, status: "confirmed", checked_in_at: null },
      data: { checked_in_at: now, checked_in_by: user.id, updated_at: now },
    });
    if (done.count === 0) throw apiError(409, "already_checked_in", "Đơn này đã nhận sân.");
    return this.byId(row.id);
  }

  /** Nhận sân bằng nội dung mã QR của khách (`SPORT365:<mã đơn>:<mã>`); luôn phải trong khung giờ */
  async checkInScan(user: AuthUser, payload: string) {
    const match = /^SPORT365:([A-Za-z0-9]+):([A-Za-z0-9]{8})$/.exec(payload.trim());
    if (!match) throw apiError(422, "qr_invalid", "Đây không phải mã nhận sân hợp lệ.");
    const row = await this.prisma.court_bookings.findUnique({
      where: { code: match[1].toUpperCase() },
      select: { id: true, code: true },
    });
    if (!row || !this.codeMatches(row.code, match[2])) {
      throw apiError(404, "booking_not_found", "Không tìm thấy đơn hoặc mã không khớp.");
    }
    return this.checkIn(user, { id: Number(row.id) });
  }

  /** Trả sân: chỉ sau khi đã nhận sân; đơn chuyển sang hoàn thành */
  async checkOut(user: AuthUser, id: number) {
    const row = await this.prisma.court_bookings.findUnique({ where: { id: BigInt(id) } });
    if (!row) throw apiError(404, "booking_not_found", "Không tìm thấy đơn đặt sân.");
    if (row.checked_out_at || row.status === "completed") {
      throw apiError(409, "already_checked_out", "Đơn này đã trả sân.");
    }
    if (row.status !== "confirmed" || !row.checked_in_at) {
      throw apiError(409, "not_checked_in", "Đơn phải nhận sân trước khi trả sân.");
    }
    const now = new Date();
    const done = await this.prisma.court_bookings.updateMany({
      where: { id: row.id, status: "confirmed", checked_out_at: null },
      data: { status: "completed", checked_out_at: now, checked_out_by: user.id, updated_at: now },
    });
    if (done.count === 0) throw apiError(409, "already_checked_out", "Đơn này đã trả sân.");
    // Kết thúc buổi chơi: dụng cụ thuê kèm đơn được trả lại kho
    await this.prisma.$transaction((tx) => this.rentals.releaseBookings(tx, [row.id]));
    return this.byId(row.id);
  }

  /** Ghi nhận thu tiền tại quầy; đủ cọc thì đơn chờ thanh toán chuyển thành đã xác nhận */
  async adminCollect(
    user: AuthUser,
    id: number,
    input: { amount: number; method: "cash" | "bank_transfer"; note?: string | null },
  ) {
    const row = await this.prisma.court_bookings.findUnique({ where: { id: BigInt(id) } });
    if (!row) throw apiError(404, "booking_not_found", "Không tìm thấy đơn đặt sân.");
    if (row.status === "cancelled") {
      throw apiError(409, "already_cancelled", "Đơn đã huỷ, không thu tiền được.");
    }
    const paid = Number(row.paid_amount) + input.amount;
    if (paid > Number(row.total_amount)) {
      throw apiError(400, "paid_too_much", "Số tiền thu vượt quá tổng tiền của đơn.");
    }
    const now = new Date();
    const confirm = row.status === "pending" && paid >= Number(row.deposit_amount);
    await this.prisma.$transaction([
      this.prisma.court_booking_payments.create({
        data: {
          booking_id: row.id,
          kind: "payment",
          method: input.method,
          amount: input.amount,
          status: "paid",
          note: input.note ?? null,
          paid_at: now,
          created_by: user.id,
          created_at: now,
          updated_at: now,
        },
      }),
      this.prisma.court_bookings.update({
        where: { id: row.id },
        data: {
          paid_amount: paid,
          ...(confirm && { status: "confirmed", expires_at: null }),
          updated_at: now,
        },
      }),
    ]);
    if (confirm) {
      await this.membership.onBookingPaid(row.id);
      await this.notify.bookingEvent(row.id, "paid");
    } else if (
      row.status === "confirmed" &&
      Number(row.paid_amount) < Number(row.total_amount) &&
      paid >= Number(row.total_amount)
    ) {
      // Đơn đã xác nhận nhờ cọc, nay thu đủ phần còn lại (như `order_remaining_paid` của 365sport)
      await this.notify.bookingEvent(row.id, "remaining_paid");
    }
    return this.byId(row.id);
  }
}
