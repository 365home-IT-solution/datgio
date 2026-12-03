import { Injectable } from "@nestjs/common";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { CustomerListQuery, CustomerStatusBody } from "./customers.schemas.js";

/** Số đơn đặt sân gần đây hiện trong hồ sơ khách */
const RECENT_BOOKINGS = 10;

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Danh sách khách (không tính tài khoản đã xoá), kèm số đơn và số sân đang chặn */
  async list(query: CustomerListQuery) {
    const keyword = query.q?.trim();
    const where: Prisma.customersWhereInput = {
      deleted_at: null,
      ...(query.status === "active" && { status: "active" }),
      ...(query.status === "inactive" && { status: { not: "active" } }),
      ...(keyword && {
        OR: [
          { full_name: { contains: keyword, mode: "insensitive" } },
          { phone: { contains: keyword.replace(/\s+/g, "") } },
        ],
      }),
    };
    const [rows, total, all, inactive] = await Promise.all([
      this.prisma.customers.findMany({
        where,
        select: {
          id: true,
          full_name: true,
          phone: true,
          status: true,
          total_spending: true,
          created_at: true,
          _count: { select: { court_bookings: true } },
        },
        orderBy: [{ created_at: { sort: "desc", nulls: "last" } }, { id: "asc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.customers.count({ where }),
      this.prisma.customers.count({ where: { deleted_at: null } }),
      this.prisma.customers.count({ where: { deleted_at: null, status: { not: "active" } } }),
    ]);
    return {
      items: rows.map((row) => ({
        id: row.id,
        name: row.full_name,
        phone: row.phone,
        status: row.status,
        totalSpending: Number(row.total_spending),
        bookingCount: row._count.court_bookings,
        createdAt: row.created_at?.toISOString() ?? null,
      })),
      total,
      page: query.page,
      limit: query.limit,
      counts: { all, inactive },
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

  private async mustExist(id: string) {
    const found = await this.prisma.customers.findFirst({
      where: { id, deleted_at: null },
      select: { id: true },
    });
    if (!found) throw apiError(404, "not_found", "Không tìm thấy khách hàng.");
  }
}
