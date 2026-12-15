import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { normalizePhone } from "../auth/credentials.js";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { MembershipService } from "./membership.service.js";
import type {
  CustomerCreateBody,
  CustomerListQuery,
  CustomerStatusBody,
  CustomerUpdateBody,
  AssignCouponBody,
} from "./customers.schemas.js";

/** Số đơn đặt sân gần đây hiện trong hồ sơ khách */
const RECENT_BOOKINGS = 10;

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly membership: MembershipService,
  ) {}

  /** Danh sách khách (không tính tài khoản đã xoá), kèm số đơn và số sân đang chặn */
  async list(query: CustomerListQuery) {
    const keyword = query.q?.trim();
    const where: Prisma.customersWhereInput = {
      ...(query.trashed === "without" && { deleted_at: null }),
      ...(query.trashed === "only" && { deleted_at: { not: null } }),
      ...(query.status === "active" && { status: "active" }),
      ...(query.status === "inactive" && { status: { not: "active" } }),
      ...(keyword && {
        OR: [
          { full_name: { contains: keyword, mode: "insensitive" } },
          { phone: { contains: keyword.replace(/\s+/g, "") } },
        ],
      }),
    };
    const [rows, total, all, inactive, deleted] = await Promise.all([
      this.prisma.customers.findMany({
        where,
        select: {
          id: true,
          full_name: true,
          phone: true,
          status: true,
          total_spending: true,
          no_show_count: true,
          created_at: true,
          deleted_at: true,
          _count: { select: { court_bookings: true } },
        },
        orderBy: [{ created_at: { sort: "desc", nulls: "last" } }, { id: "asc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.customers.count({ where }),
      this.prisma.customers.count({ where: { deleted_at: null } }),
      this.prisma.customers.count({ where: { deleted_at: null, status: { not: "active" } } }),
      this.prisma.customers.count({ where: { deleted_at: { not: null } } }),
    ]);
    return {
      items: rows.map((row) => ({
        id: row.id,
        name: row.full_name,
        phone: row.phone,
        status: row.status,
        totalSpending: Number(row.total_spending),
        noShowCount: row.no_show_count,
        bookingCount: row._count.court_bookings,
        createdAt: row.created_at?.toISOString() ?? null,
        deletedAt: row.deleted_at?.toISOString() ?? null,
      })),
      total,
      page: query.page,
      limit: query.limit,
      counts: { all, inactive, deleted },
    };
  }

  /**
   * Hồ sơ khách: thông tin, người đi cùng, đơn đặt sân gần đây, sân đang chặn và các sân còn có thể chặn.
   * Không trả ảnh CCCD hay mật khẩu; chỉ cho biết đã có giấy tờ hay chưa.
   */
  async detail(id: string) {
    const customer = await this.prisma.customers.findFirst({
      where: { id, deleted_at: null },
      include: {
        customer_companions: { orderBy: { id: "desc" } },
        membership_tiers: { select: { id: true, name: true } },
        _count: { select: { court_bookings: true } },
      },
    });
    if (!customer) throw apiError(404, "not_found", "Không tìm thấy khách hàng.");

    const [bookings] = await Promise.all([
      this.prisma.court_bookings.findMany({
        where: { customer_id: id },
        orderBy: { id: "desc" },
        take: RECENT_BOOKINGS,
        select: {
          id: true,
          code: true,
          status: true,
          total_amount: true,
          paid_amount: true,
          created_at: true,
          courts: { select: { name: true } },
        },
      }),
    ]);

    return {
      id: customer.id,
      name: customer.full_name,
      phone: customer.phone,
      phoneVerified: customer.phone_verified_at !== null,
      status: customer.status,
      dateOfBirth: customer.date_of_birth?.toISOString().slice(0, 10) ?? null,
      province: customer.province_name,
      membershipTier: customer.membership_tiers?.name ?? null,
      membershipTierId: customer.membership_tiers ? Number(customer.membership_tiers.id) : null,
      loyaltyPoints: customer.loyalty_points,
      noShowCount: customer.no_show_count,
      skillLevel: customer.skill_level,
      sportLevels:
        customer.sport_levels && typeof customer.sport_levels === "object"
          ? (customer.sport_levels as Record<string, string>)
          : {},
      totalSpending: Number(customer.total_spending),
      hasCccd: Boolean(customer.cccd_front || customer.cccd_qr_image),
      createdAt: customer.created_at?.toISOString() ?? null,
      bookingCount: customer._count.court_bookings,
      companions: customer.customer_companions.map((companion) => ({
        id: Number(companion.id),
        name: companion.full_name,
        hasCccd: Boolean(companion.cccd_front || companion.cccd_qr_image),
      })),
      bookings: bookings.map((booking) => ({
        id: Number(booking.id),
        code: booking.code,
        court: booking.courts.name,
        status: booking.status,
        totalAmount: Number(booking.total_amount),
        paidAmount: Number(booking.paid_amount),
        createdAt: booking.created_at?.toISOString() ?? null,
      })),
    };
  }

  /** Khoá hoặc mở lại tài khoản khách; khách bị khoá không đăng nhập và không đặt sân được */
  async setStatus(id: string, body: CustomerStatusBody) {
    await this.mustExist(id);
    await this.prisma.customers.update({
      where: { id },
      data: { status: body.status, updated_at: new Date() },
    });
    return this.detail(id);
  }

  /**
   * Admin tạo khách: SĐT chuẩn hoá và không trùng khách đang có. Gán hạng chào mừng và nối các đơn của khách
   * vãng lai cùng số này như lúc khách tự đăng ký.
   */
  async create(body: CustomerCreateBody) {
    const phone = normalizePhone(body.phone);
    if (!phone) {
      throw apiError(400, "invalid_phone", "Số điện thoại chưa đúng. Ví dụ: 0912 345 678");
    }
    const taken = await this.prisma.customers.findFirst({
      where: { phone },
      select: { id: true, deleted_at: true },
    });
    if (taken?.deleted_at) {
      throw apiError(
        409,
        "phone_deleted",
        "Số điện thoại này thuộc tài khoản đã bị xoá nên không tạo lại được.",
      );
    }
    if (taken) throw apiError(409, "phone_taken", "Số điện thoại này đã có tài khoản.");
    const now = new Date();
    const row = await this.prisma.customers.create({
      data: {
        id: randomUUID(),
        phone,
        full_name: body.fullName,
        date_of_birth: body.dateOfBirth ? new Date(`${body.dateOfBirth}T00:00:00Z`) : null,
        status: "active",
        created_at: now,
        updated_at: now,
      },
    });
    await this.membership.assignWelcomeTier(row.id);
    await this.membership.claimGuestData(row.id, phone);
    return this.detail(row.id);
  }

  async update(id: string, body: CustomerUpdateBody) {
    const current = await this.mustExist(id);
    const now = new Date();
    let phoneData: { phone?: string; phone_verified_at?: Date | null } = {};
    if (body.phone !== undefined) {
      const phone = normalizePhone(body.phone);
      if (!phone) {
        throw apiError(400, "invalid_phone", "Số điện thoại chưa đúng. Ví dụ: 0912 345 678");
      }
      if (phone !== current.phone) {
        const taken = await this.prisma.customers.findFirst({
          where: { phone, id: { not: id } },
          select: { id: true, deleted_at: true },
        });
        if (taken?.deleted_at) {
          throw apiError(
            409,
            "phone_deleted",
            "Số điện thoại này thuộc tài khoản đã bị xoá nên không dùng lại được.",
          );
        }
        if (taken) throw apiError(409, "phone_taken", "Số điện thoại này đã có tài khoản.");
        // Số mới chưa được xác thực; các đơn của khách vãng lai cùng số mới được nối vào tài khoản
        phoneData = { phone, phone_verified_at: null };
      }
    }
    if (body.phoneVerified !== undefined) {
      phoneData.phone_verified_at = body.phoneVerified
        ? (phoneData.phone_verified_at ?? current.phone_verified_at ?? now)
        : null;
    }
    await this.prisma.customers.update({
      where: { id },
      data: {
        full_name: body.fullName,
        date_of_birth: body.dateOfBirth ? new Date(`${body.dateOfBirth}T00:00:00Z`) : null,
        ...phoneData,
        updated_at: now,
      },
    });
    if (phoneData.phone && phoneData.phone !== current.phone) {
      await this.membership.claimGuestData(id, phoneData.phone);
    }
    return this.detail(id);
  }

  /** Gán mã giảm giá cho nhiều khách; khách đã có mã hoặc đã xoá bị bỏ qua */
  async assignCoupon(body: AssignCouponBody) {
    const coupon = await this.prisma.court_coupons.findUnique({
      where: { id: BigInt(body.couponId) },
      select: { id: true },
    });
    if (!coupon) throw apiError(404, "coupon_not_found", "Không tìm thấy mã giảm giá.");
    const customers = await this.prisma.customers.findMany({
      where: { id: { in: body.customerIds }, deleted_at: null },
      select: { id: true },
    });
    const now = new Date();
    const result = await this.prisma.court_coupon_customers.createMany({
      data: customers.map((customer) => ({
        coupon_id: coupon.id,
        customer_id: customer.id,
        assigned_at: now,
      })),
      skipDuplicates: true,
    });
    return { assigned: result.count, skipped: body.customerIds.length - result.count };
  }

  /**
   * Xoá mềm như lúc khách tự xoá tài khoản: giữ nguyên SĐT ở dòng đã xoá nên số đó không đăng ký lại được (như 365sport);
   * các đơn đã đặt vẫn giữ `buyer_phone`.
   */
  async remove(id: string) {
    await this.mustExist(id);
    const now = new Date();
    await this.prisma.customers.update({
      where: { id },
      data: {
        deleted_at: now,
        updated_at: now,
      },
    });
    return { ok: true as const };
  }

  /**
   * Khôi phục khách đã xoá (như `RestoreAction` của 365sport): bỏ dấu xoá mềm, giữ nguyên hồ sơ, điểm, hạng và đơn. Số điện
   * thoại vẫn nằm ở dòng này nên không xung đột với tài khoản nào khác.
   */
  async restore(id: string) {
    const found = await this.prisma.customers.findFirst({
      where: { id, deleted_at: { not: null } },
      select: { id: true },
    });
    if (!found) throw apiError(404, "not_found", "Không tìm thấy khách đã xoá.");
    await this.prisma.customers.update({
      where: { id },
      data: { deleted_at: null, updated_at: new Date() },
    });
    return this.detail(id);
  }

  private async mustExist(id: string) {
    const found = await this.prisma.customers.findFirst({
      where: { id, deleted_at: null },
      select: { id: true, phone: true, phone_verified_at: true },
    });
    if (!found) throw apiError(404, "not_found", "Không tìm thấy khách hàng.");
    return found;
  }
}
