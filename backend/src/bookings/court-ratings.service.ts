import { NotificationsService } from "../notifications/notifications.service.js";
import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { apiError } from "../common/errors.js";
import { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { zId, zPage } from "../common/values.js";

export const ratingBody = z.object({
  star: z.number().int().min(1, "Chọn từ 1 đến 5 sao.").max(5, "Chọn từ 1 đến 5 sao."),
  comment: z
    .string()
    .trim()
    .max(1000, "Nội dung tối đa 1000 ký tự.")
    .nullish()
    .transform((value) => value || null),
});
export const ratingPageQuery = z.object({ page: z.coerce.number().int().min(1).default(1) });
export const ratingAdminQuery = zPage.extend({
  courtId: zId.optional(),
  star: z.coerce.number().int().min(1).max(5).optional(),
  hidden: z.enum(["0", "1"]).optional(),
  replied: z.enum(["0", "1"]).optional(),
  q: z.string().trim().max(100).optional(),
});
/** Trả lời công khai bắt buộc có nội dung (như 365sport); gỡ phản hồi dùng `DELETE :id/reply` */
export const replyBody = z.object({
  reply: z
    .string()
    .trim()
    .min(1, "Nhập nội dung phản hồi.")
    .max(1000, "Phản hồi tối đa 1000 ký tự."),
});
export const moderateBody = z.object({ hidden: z.boolean() });

const PUBLIC_PAGE_SIZE = 10;
/** Đơn đã thanh toán trở lên mới được đánh giá (bản cũ: `paid`, `completed`) */
const DONE = ["confirmed", "completed"];

type AdminRow = Prisma.court_ratingsGetPayload<{
  include: {
    customers: { select: { full_name: true; phone: true } };
    courts: { select: { name: true } };
  };
}>;

/**
 * Đánh giá và yêu thích sân (như `RatingController`, `RatingAdminController` và `WishlistController` của 365sport). Đánh giá gắn
 * với chi nhánh (`courts`): mỗi khách một đánh giá, chỉ khi đã có đơn thanh toán tại chi nhánh. Đánh giá bị ẩn không hiện công
 * khai và không tính vào điểm trung bình.
 */
@Injectable()
export class CourtRatingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: NotificationsService,
  ) {}

  private async court(courtId: number) {
    const court = await this.prisma.courts.findFirst({
      where: { id: BigInt(courtId), deleted_at: null, is_active: true },
      select: { id: true },
    });
    if (!court) throw apiError(404, "court_not_found", "Sân không tồn tại.");
    return court;
  }

  /** Tính lại điểm trung bình của chi nhánh từ các đánh giá đang hiển thị (`recalcRoomScore`) */
  private async recalc(courtId: bigint) {
    const avg = await this.prisma.court_ratings.aggregate({
      where: { court_id: courtId, is_hidden: false },
      _avg: { star: true },
    });
    const score = avg._avg.star === null ? null : Math.round(avg._avg.star * 10) / 10;
    await this.prisma.courts.update({ where: { id: courtId }, data: { rating_score: score } });
    return score;
  }

  /** Đánh giá công khai của một chi nhánh: điểm, phân bố sao và danh sách phân trang */
  async list(courtId: number, page: number) {
    const court = await this.court(courtId);
    const where = { court_id: court.id, is_hidden: false };
    const [rows, total, distribution, courtRow] = await Promise.all([
      this.prisma.court_ratings.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (page - 1) * PUBLIC_PAGE_SIZE,
        take: PUBLIC_PAGE_SIZE,
        include: { customers: { select: { full_name: true } } },
      }),
      this.prisma.court_ratings.count({ where }),
      this.prisma.court_ratings.groupBy({ by: ["star"], where, _count: { _all: true } }),
      this.prisma.courts.findUnique({ where: { id: court.id }, select: { rating_score: true } }),
    ]);
    const count = (star: number) => distribution.find((row) => row.star === star)?._count._all ?? 0;
    return {
      summary: {
        average:
          courtRow?.rating_score === null || !courtRow ? null : Number(courtRow.rating_score),
        total,
        distribution: { 5: count(5), 4: count(4), 3: count(3), 2: count(2), 1: count(1) },
      },
      items: rows.map((row) => ({
        id: Number(row.id),
        userName: row.customers.full_name ?? "Ẩn danh",
        star: row.star,
        comment: row.comment,
        reply: row.reply,
        repliedAt: row.replied_at?.toISOString() ?? null,
        createdAt: row.created_at.toISOString(),
      })),
      page,
      pageSize: PUBLIC_PAGE_SIZE,
    };
  }

  /** Đánh giá của tôi tại chi nhánh (null nếu chưa đánh giá) */
  async mine(customerId: string, courtId: number) {
    const court = await this.court(courtId);
    const row = await this.prisma.court_ratings.findUnique({
      where: { customer_id_court_id: { customer_id: customerId, court_id: court.id } },
    });
    return { rating: row ? { id: Number(row.id), star: row.star, comment: row.comment } : null };
  }

  /** Khách đánh giá (tạo mới hoặc sửa): cần có đơn đã thanh toán tại chi nhánh này */
  async save(customerId: string, courtId: number, input: z.infer<typeof ratingBody>) {
    const court = await this.court(courtId);
    const done = await this.prisma.court_bookings.findFirst({
      where: { customer_id: customerId, court_id: court.id, status: { in: DONE } },
      orderBy: { id: "desc" },
      select: { id: true },
    });
    if (!done) {
      throw apiError(
        403,
        "rating_requires_booking",
        "Bạn cần có đơn đặt sân đã hoàn thành mới có thể đánh giá.",
      );
    }
    const key = { customer_id_court_id: { customer_id: customerId, court_id: court.id } };
    const existed = (await this.prisma.court_ratings.findUnique({ where: key })) !== null;
    const now = new Date();
    const row = await this.prisma.court_ratings.upsert({
      where: key,
      create: {
        customer_id: customerId,
        court_id: court.id,
        booking_id: done.id,
        star: input.star,
        comment: input.comment,
      },
      update: { star: input.star, comment: input.comment, booking_id: done.id, updated_at: now },
    });
    const score = await this.recalc(court.id);
    return {
      created: !existed,
      rating: { id: Number(row.id), star: row.star, comment: row.comment },
      courtRatingScore: score,
    };
  }

  async remove(customerId: string, courtId: number) {
    const court = await this.court(courtId);
    const found = await this.prisma.court_ratings.findUnique({
      where: { customer_id_court_id: { customer_id: customerId, court_id: court.id } },
    });
    if (!found) throw apiError(404, "rating_not_found", "Bạn chưa đánh giá sân này.");
    await this.prisma.court_ratings.delete({ where: { id: found.id } });
    await this.recalc(court.id);
    return { ok: true };
  }

  /* ---------- Quản trị ---------- */

  private adminDto(row: AdminRow) {
    return {
      id: Number(row.id),
      courtId: Number(row.court_id),
      courtName: row.courts.name,
      customerName: row.customers.full_name,
      customerPhone: row.customers.phone,
      star: row.star,
      comment: row.comment,
      hidden: row.is_hidden,
      reply: row.reply,
      repliedAt: row.replied_at?.toISOString() ?? null,
      createdAt: row.created_at.toISOString(),
    };
  }

  private readonly adminInclude = {
    customers: { select: { full_name: true, phone: true } },
    courts: { select: { name: true } },
  } as const;

  async adminList(query: z.infer<typeof ratingAdminQuery>) {
    const where: Prisma.court_ratingsWhereInput = {
      ...(query.courtId ? { court_id: BigInt(query.courtId) } : {}),
      ...(query.star ? { star: query.star } : {}),
      ...(query.hidden ? { is_hidden: query.hidden === "1" } : {}),
      ...(query.replied
        ? query.replied === "1"
          ? { reply: { not: null } }
          : { reply: null }
        : {}),
      ...(query.q
        ? {
            OR: [
              { comment: { contains: query.q, mode: "insensitive" } },
              { customers: { full_name: { contains: query.q, mode: "insensitive" } } },
            ],
          }
        : {}),
    };
    const [rows, total, hidden, unanswered] = await Promise.all([
      this.prisma.court_ratings.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        include: this.adminInclude,
      }),
      this.prisma.court_ratings.count({ where }),
      this.prisma.court_ratings.count({ where: { is_hidden: true } }),
      this.prisma.court_ratings.count({ where: { reply: null, is_hidden: false } }),
    ]);
    return {
      items: rows.map((row) => this.adminDto(row)),
      total,
      hidden,
      unanswered,
      page: query.page,
      limit: query.limit,
    };
  }

  private async adminRow(id: number) {
    const row = await this.prisma.court_ratings.findUnique({
      where: { id: BigInt(id) },
      include: this.adminInclude,
    });
    if (!row) throw apiError(404, "rating_not_found", "Không tìm thấy đánh giá.");
    return row;
  }

  /** Trả lời công khai (bắt buộc có nội dung) */
  async reply(id: number, adminId: string, input: z.infer<typeof replyBody>) {
    const row = await this.adminRow(id);
    const now = new Date();
    await this.prisma.court_ratings.update({
      where: { id: row.id },
      data: { reply: input.reply, replied_at: now, replied_by: adminId, updated_at: now },
    });
    await this.notify.ratingReplied(row.id);
    return this.adminDto(await this.adminRow(id));
  }

  /** Gỡ phản hồi đã đăng */
  async removeReply(id: number) {
    const row = await this.adminRow(id);
    await this.prisma.court_ratings.update({
      where: { id: row.id },
      data: { reply: null, replied_at: null, replied_by: null, updated_at: new Date() },
    });
    return this.adminDto(await this.adminRow(id));
  }

  /** Ẩn hoặc hiện lại: đánh giá ẩn không hiện công khai và không tính vào điểm trung bình */
  async moderate(id: number, input: z.infer<typeof moderateBody>) {
    const row = await this.adminRow(id);
    await this.prisma.court_ratings.update({
      where: { id: row.id },
      data: { is_hidden: input.hidden, updated_at: new Date() },
    });
    await this.recalc(row.court_id);
    return this.adminDto(await this.adminRow(id));
  }

  async adminRemove(id: number) {
    const row = await this.adminRow(id);
    await this.prisma.court_ratings.delete({ where: { id: row.id } });
    await this.recalc(row.court_id);
    return { ok: true };
  }

  /* ---------- Yêu thích ---------- */

  /** Bật hoặc bỏ yêu thích một chi nhánh; trả trạng thái sau khi đổi */
  async toggleWishlist(customerId: string, courtId: number) {
    const court = await this.court(courtId);
    const key = { customer_id_court_id: { customer_id: customerId, court_id: court.id } };
    const found = await this.prisma.court_wishlists.findUnique({ where: key });
    if (found) {
      await this.prisma.court_wishlists.delete({ where: { id: found.id } });
      return { wishlisted: false };
    }
    try {
      await this.prisma.court_wishlists.create({
        data: { customer_id: customerId, court_id: court.id },
      });
    } catch (error) {
      // Hai lần bấm cùng lúc: bản còn lại đã tạo, coi như đã yêu thích
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) {
        throw error;
      }
    }
    return { wishlisted: true };
  }

  async wishlist(customerId: string) {
    const rows = await this.prisma.court_wishlists.findMany({
      where: { customer_id: customerId, courts: { deleted_at: null, is_active: true } },
      orderBy: { id: "desc" },
      include: {
        courts: { select: { id: true, slug: true, name: true, address: true, rating_score: true } },
      },
    });
    return {
      items: rows.map((row) => ({
        courtId: Number(row.courts.id),
        slug: row.courts.slug,
        name: row.courts.name,
        address: row.courts.address,
        ratingScore: row.courts.rating_score === null ? null : Number(row.courts.rating_score),
        savedAt: row.created_at.toISOString(),
      })),
    };
  }

  /** Chi nhánh nào trong danh sách khách đã yêu thích (để hiện trái tim đã bật) */
  async wishlistedIds(customerId: string): Promise<number[]> {
    const rows = await this.prisma.court_wishlists.findMany({
      where: { customer_id: customerId },
      select: { court_id: true },
    });
    return rows.map((row) => Number(row.court_id));
  }
}
