import { Injectable } from "@nestjs/common";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type {
  CustomerBlockBody,
  CustomerListQuery,
  CustomerStatusBody,
} from "./customers.schemas.js";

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
      ...(query.status === "blocked" && { court_customer_blocks: { some: {} } }),
      ...(keyword && {
        OR: [
          { full_name: { contains: keyword, mode: "insensitive" } },
          { phone: { contains: keyword.replace(/\s+/g, "") } },
        ],
      }),
    };
    const [rows, total, all, inactive, blocked] = await Promise.all([
      this.prisma.customers.findMany({
        where,
        select: {
          id: true,
          full_name: true,
          phone: true,
          status: true,
          total_spending: true,
          created_at: true,
          _count: { select: { court_bookings: true, court_customer_blocks: true } },
        },
        orderBy: [{ created_at: { sort: "desc", nulls: "last" } }, { id: "asc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.customers.count({ where }),
      this.prisma.customers.count({ where: { deleted_at: null } }),
      this.prisma.customers.count({ where: { deleted_at: null, status: { not: "active" } } }),
      this.prisma.customers.count({
        where: { deleted_at: null, court_customer_blocks: { some: {} } },
      }),
    ]);
    return {
      items: rows.map((row) => ({
        id: row.id,
        name: row.full_name,
        phone: row.phone,
        status: row.status,
        totalSpending: Number(row.total_spending),
        bookingCount: row._count.court_bookings,
        blockedCourtCount: row._count.court_customer_blocks,
        createdAt: row.created_at?.toISOString() ?? null,
      })),
      total,
      page: query.page,
      limit: query.limit,
      counts: { all, inactive, blocked },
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
        court_customer_blocks: {
          orderBy: { id: "desc" },
          include: { courts: { select: { id: true, name: true } } },
        },
        membership_tiers: { select: { name: true } },
        _count: { select: { court_bookings: true } },
      },
    });
    if (!customer) throw apiError(404, "not_found", "Không tìm thấy khách hàng.");

    const blockedIds = customer.court_customer_blocks.map((block) => block.court_id);
    const [bookings, courts] = await Promise.all([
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
      this.prisma.courts.findMany({
        where: { id: { notIn: blockedIds } },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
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
      totalSpending: Number(customer.total_spending),
      hasCccd: Boolean(customer.cccd_front || customer.cccd_qr_image),
      createdAt: customer.created_at?.toISOString() ?? null,
      bookingCount: customer._count.court_bookings,
      companions: customer.customer_companions.map((companion) => ({
        id: Number(companion.id),
        name: companion.full_name,
        hasCccd: Boolean(companion.cccd_front || companion.cccd_qr_image),
      })),
      blocks: customer.court_customer_blocks.map((block) => ({
        id: Number(block.id),
        courtId: Number(block.court_id),
        courtName: block.courts.name,
        reason: block.reason,
        createdAt: block.created_at?.toISOString() ?? null,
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
      blockableCourts: courts.map((court) => ({ id: Number(court.id), name: court.name })),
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

  /** Chặn khách đặt một sân thể thao (cơ sở / chi nhánh đặt sân); chặn lại lần nữa thì cập nhật lý do */
  async block(user: AuthUser, id: string, courtId: number, body: CustomerBlockBody) {
    await this.mustExist(id);
    const court = await this.prisma.courts.findUnique({
      where: { id: BigInt(courtId) },
      select: { id: true },
    });
    if (!court) throw apiError(404, "court_not_found", "Không tìm thấy sân.");
    const now = new Date();
    await this.prisma.court_customer_blocks.upsert({
      where: { customer_id_court_id: { customer_id: id, court_id: court.id } },
      create: {
        customer_id: id,
        court_id: court.id,
        reason: body.reason ?? null,
        blocked_by: user.id,
        created_at: now,
        updated_at: now,
      },
      update: { reason: body.reason ?? null, blocked_by: user.id, updated_at: now },
    });
    return this.detail(id);
  }

  /** Bỏ chặn khách ở một sân (không có chặn thì bỏ qua) */
  async unblock(id: string, courtId: number) {
    await this.mustExist(id);
    await this.prisma.court_customer_blocks.deleteMany({
      where: { customer_id: id, court_id: BigInt(courtId) },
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
