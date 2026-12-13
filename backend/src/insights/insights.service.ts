import { Injectable } from "@nestjs/common";
import { createHash } from "node:crypto";
import { z } from "zod";
import { allowedCourtIds } from "../access/court-scope.js";
import { apiError } from "../common/errors.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { zPage } from "../common/values.js";

export const listQuery = zPage.extend({
  search: z.string().trim().max(100).optional(),
  filter: z.string().trim().max(30).optional(),
});
type ListQuery = z.infer<typeof listQuery>;

export const commentPatch = z.object({
  isVisible: z.boolean().optional(),
  isPinned: z.boolean().optional(),
});
export const replyBody = z.object({ text: z.string().trim().min(1, "Nhập nội dung.").max(2000) });
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => value || null);
export const provincePatch = z.object({
  name: z.string().trim().min(1, "Vui lòng nhập tên.").max(255),
  image: optionalText(255),
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
  phoneCode: z.number().int().min(0).max(9999).nullable(),
});

const hhmm = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
const date = (value: Date) => value.toISOString().slice(0, 10);
const page = <T>(items: T[], total: number, query: ListQuery) => ({
  items,
  total,
  page: query.page,
  limit: query.limit,
});

/** Mã đối tượng bình luận của bài viết: bài nằm ở WordPress theo slug (dài tuỳ ý) nên lưu băm 36 ký tự đầu của sha1 */
const POST_TYPE = "post";
const postKey = (slug: string) => createHash("sha1").update(slug).digest("hex").slice(0, 36);

/** Bỏ thẻ HTML khỏi chữ khách nhập (như `strip_tags` của 365sport) */
const stripTags = (value: string) => value.replace(/<[^>]*>/g, "").trim();

export const publicCommentBody = z.object({
  /** Khách vãng lai bắt buộc nhập tên (2 đến 50 ký tự); khách đã đăng nhập thì Next.js gửi tên trong hồ sơ */
  name: z
    .string()
    .trim()
    .min(2, "Nhập tên của bạn (2 đến 50 ký tự).")
    .max(50, "Tên tối đa 50 ký tự."),
  text: z.string().trim().min(2, "Bình luận quá ngắn.").max(2000, "Bình luận tối đa 2000 ký tự."),
});
export const publicCommentQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export const postSlug = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[A-Za-z0-9._~%-]+$/, "Đường dẫn bài viết không hợp lệ.");

@Injectable()
/**
 * Các màn hình xem dữ liệu khách quan tâm và dữ liệu phụ cho admin: danh sách chờ khung giờ, sân yêu thích, khách vãng
 * lai, thông báo đặt sân, bình luận, tỉnh thành. Sân của người dùng bị giới hạn chi nhánh thì chỉ thấy phần của sân mình.
 */
@Injectable()
export class InsightsService {
  constructor(private readonly prisma: PrismaService) {}

  private courtFilter() {
    const ids = allowedCourtIds();
    return ids ? { in: ids } : undefined;
  }

  /* ---- Danh sách chờ khung giờ ---- */

  async waitlists(query: ListQuery) {
    const courtIn = this.courtFilter();
    const where = {
      ...(courtIn && { court_units: { court_id: courtIn } }),
      ...(query.filter === "notified" && { notified_at: { not: null } }),
      ...(query.filter === "waiting" && { notified_at: null }),
      ...(query.search && {
        customers: {
          OR: [
            { phone: { contains: query.search } },
            { full_name: { contains: query.search, mode: "insensitive" as const } },
          ],
        },
      }),
    };
    const [total, rows] = await Promise.all([
      this.prisma.court_slot_waitlists.count({ where }),
      this.prisma.court_slot_waitlists.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        include: {
          customers: { select: { full_name: true, phone: true } },
          court_time_slots: { select: { start_minute: true, end_minute: true } },
          court_units: { select: { name: true, courts: { select: { name: true } } } },
        },
      }),
    ]);
    return page(
      rows.map((row) => ({
        id: Number(row.id),
        customerName: row.customers.full_name,
        phone: row.customers.phone,
        courtName: row.court_units.courts.name,
        unitName: row.court_units.name,
        date: date(row.slot_date),
        time: `${hhmm(row.court_time_slots.start_minute)} - ${hhmm(row.court_time_slots.end_minute)}`,
        notifiedAt: row.notified_at?.toISOString() ?? null,
        createdAt: row.created_at.toISOString(),
      })),
      total,
      query,
    );
  }

  /* ---- Sân yêu thích ---- */

  async wishlists(query: ListQuery) {
    const courtIn = this.courtFilter();
    const where = {
      ...(courtIn && { court_id: courtIn }),
      ...(query.search && {
        OR: [
          { customers: { phone: { contains: query.search } } },
          { customers: { full_name: { contains: query.search, mode: "insensitive" as const } } },
          { courts: { name: { contains: query.search, mode: "insensitive" as const } } },
        ],
      }),
    };
    const [total, rows, top] = await Promise.all([
      this.prisma.court_wishlists.count({ where }),
      this.prisma.court_wishlists.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        include: {
          customers: { select: { full_name: true, phone: true } },
          courts: { select: { name: true } },
        },
      }),
      this.prisma.court_wishlists.groupBy({
        by: ["court_id"],
        where: courtIn ? { court_id: courtIn } : {},
        _count: { _all: true },
        orderBy: { _count: { court_id: "desc" } },
        take: 5,
      }),
    ]);
    const names = await this.prisma.courts.findMany({
      where: { id: { in: top.map((item) => item.court_id) } },
      select: { id: true, name: true },
    });
    return {
      ...page(
        rows.map((row) => ({
          id: Number(row.id),
          customerName: row.customers.full_name,
          phone: row.customers.phone,
          courtName: row.courts.name,
          createdAt: row.created_at.toISOString(),
        })),
        total,
        query,
      ),
      top: top.map((item) => ({
        courtName: names.find((name) => name.id === item.court_id)?.name ?? "",
        count: item._count._all,
      })),
    };
  }

  /* ---- Khách vãng lai ---- */

  async guests(query: ListQuery) {
    const where = query.search
      ? {
          OR: [
            { phone: { contains: query.search } },
            { full_name: { contains: query.search, mode: "insensitive" as const } },
          ],
        }
      : {};
    const [total, rows] = await Promise.all([
      this.prisma.guest_customers.count({ where }),
      this.prisma.guest_customers.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        include: {
          provinces: { select: { name: true } },
          customers: { select: { full_name: true, phone: true } },
        },
      }),
    ]);
    return page(
      rows.map((row) => ({
        id: Number(row.id),
        fullName: row.full_name,
        phone: row.phone,
        provinceName: row.provinces?.name ?? null,
        accountName: row.customers?.full_name ?? null,
        accountPhone: row.customers?.phone ?? null,
        createdAt: row.created_at?.toISOString() ?? null,
      })),
      total,
      query,
    );
  }

  /* ---- Thông báo đặt sân đã gửi (trong ứng dụng) ---- */

  async notifications(query: ListQuery) {
    const where = {
      ...(query.filter && { kind: query.filter }),
      ...(query.search && {
        OR: [
          { buyer_phone: { contains: query.search } },
          { title: { contains: query.search, mode: "insensitive" as const } },
        ],
      }),
    };
    const [total, rows, kinds] = await Promise.all([
      this.prisma.court_booking_notifications.count({ where }),
      this.prisma.court_booking_notifications.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        include: { customers: { select: { full_name: true } } },
      }),
      this.prisma.court_booking_notifications.groupBy({ by: ["kind"], _count: { _all: true } }),
    ]);
    return {
      ...page(
        rows.map((row) => ({
          id: Number(row.id),
          kind: row.kind,
          title: row.title,
          body: row.body,
          phone: row.buyer_phone,
          customerName: row.customers?.full_name ?? null,
          bookingId: row.booking_id === null ? null : Number(row.booking_id),
          readAt: row.read_at?.toISOString() ?? null,
          createdAt: row.created_at.toISOString(),
        })),
        total,
        query,
      ),
      kinds: kinds.map((item) => ({ kind: item.kind, count: item._count._all })),
    };
  }

  /* ---- Bình luận ---- */

  async comments(query: ListQuery) {
    const where = {
      ...(query.filter === "hidden" && { is_visible: false }),
      ...(query.filter === "visible" && { is_visible: true }),
      ...(query.search && {
        OR: [
          { name: { contains: query.search, mode: "insensitive" as const } },
          { text: { contains: query.search, mode: "insensitive" as const } },
        ],
      }),
    };
    const [total, rows] = await Promise.all([
      this.prisma.comments.count({ where }),
      this.prisma.comments.findMany({
        where,
        orderBy: [{ is_pinned: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        include: { comment_replies: { orderBy: { id: "asc" } } },
      }),
    ]);
    return page(
      rows.map((row) => ({
        id: Number(row.id),
        name: row.name,
        text: row.text,
        isVisible: row.is_visible,
        isPinned: row.is_pinned,
        target: `${row.commentable_type.split("\\").pop() ?? ""} #${row.commentable_id}`,
        createdAt: row.created_at?.toISOString() ?? null,
        replies: row.comment_replies.map((reply) => ({
          id: Number(reply.id),
          name: reply.name,
          text: reply.text,
          isVisible: reply.is_visible,
          createdAt: reply.created_at?.toISOString() ?? null,
        })),
      })),
      total,
      query,
    );
  }

  /** Bình luận đang hiện của một bài viết (ghim lên đầu, mới nhất trước) kèm phản hồi đang hiện */
  async publicComments(slug: string, query: z.infer<typeof publicCommentQuery>) {
    const where = {
      commentable_type: POST_TYPE,
      commentable_id: postKey(slug),
      is_visible: true,
    };
    const [total, rows] = await Promise.all([
      this.prisma.comments.count({ where }),
      this.prisma.comments.findMany({
        where,
        orderBy: [{ is_pinned: "desc" }, { created_at: "desc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        include: {
          comment_replies: { where: { is_visible: true }, orderBy: { created_at: "asc" } },
        },
      }),
    ]);
    return {
      items: rows.map((row) => ({
        id: Number(row.id),
        name: row.name,
        text: row.text,
        pinned: row.is_pinned,
        createdAt: row.created_at?.toISOString() ?? null,
        replies: row.comment_replies.map((reply) => ({
          id: Number(reply.id),
          name: reply.name,
          text: reply.text,
          createdAt: reply.created_at?.toISOString() ?? null,
        })),
      })),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  /** Khách gửi bình luận bài viết: hiện ngay như 365sport, nội dung đã bỏ thẻ HTML */
  async publicComment(slug: string, input: z.infer<typeof publicCommentBody>) {
    const name = stripTags(input.name);
    const text = stripTags(input.text);
    if (name.length < 2 || text.length < 2) {
      throw apiError(422, "comment_invalid", "Tên và bình luận không được để trống.");
    }
    const now = new Date();
    const row = await this.prisma.comments.create({
      data: {
        name,
        text,
        commentable_type: POST_TYPE,
        commentable_id: postKey(slug),
        is_visible: true,
        created_at: now,
        updated_at: now,
      },
    });
    return {
      id: Number(row.id),
      name: row.name,
      text: row.text,
      createdAt: row.created_at?.toISOString() ?? null,
    };
  }

  async patchComment(id: number, body: z.infer<typeof commentPatch>) {
    const done = await this.prisma.comments.updateMany({
      where: { id: BigInt(id) },
      data: {
        ...(body.isVisible !== undefined && { is_visible: body.isVisible }),
        ...(body.isPinned !== undefined && { is_pinned: body.isPinned }),
        updated_at: new Date(),
      },
    });
    if (done.count === 0) throw apiError(404, "comment_not_found", "Không tìm thấy bình luận.");
    return { ok: true };
  }

  async replyComment(userId: string, id: number, body: z.infer<typeof replyBody>) {
    const exists = await this.prisma.comments.count({ where: { id: BigInt(id) } });
    if (!exists) throw apiError(404, "comment_not_found", "Không tìm thấy bình luận.");
    const now = new Date();
    await this.prisma.comment_replies.create({
      data: {
        comment_id: BigInt(id),
        account_id: userId,
        name: "Quản trị viên",
        text: body.text,
        created_at: now,
        updated_at: now,
      },
    });
    return { ok: true };
  }

  async removeComment(id: number) {
    const done = await this.prisma.comments.deleteMany({ where: { id: BigInt(id) } });
    if (done.count === 0) throw apiError(404, "comment_not_found", "Không tìm thấy bình luận.");
    return { ok: true };
  }

  async removeReply(id: number) {
    const done = await this.prisma.comment_replies.deleteMany({ where: { id: BigInt(id) } });
    if (done.count === 0) throw apiError(404, "reply_not_found", "Không tìm thấy phản hồi.");
    return { ok: true };
  }

  /* ---- Tỉnh thành ---- */

  async provinces(query: ListQuery) {
    const where = query.search
      ? { name: { contains: query.search, mode: "insensitive" as const } }
      : {};
    const [total, rows] = await Promise.all([
      this.prisma.provinces.count({ where }),
      this.prisma.provinces.findMany({
        where,
        orderBy: { name: "asc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);
    const wards = await this.prisma.wards.groupBy({
      by: ["province_code"],
      where: {
        province_code: { in: rows.flatMap((row) => (row.code === null ? [] : [row.code])) },
      },
      _count: { _all: true },
    });
    return page(
      rows.map((row) => ({
        id: Number(row.id),
        code: row.code === null ? null : Number(row.code),
        name: row.name,
        slug: row.slug,
        divisionType: row.division_type,
        phoneCode: row.phone_code,
        image: row.image,
        latitude: row.latitude === null ? null : Number(row.latitude),
        longitude: row.longitude === null ? null : Number(row.longitude),
        wardCount:
          wards.find((ward) => row.code !== null && ward.province_code === row.code)?._count._all ??
          0,
      })),
      total,
      query,
    );
  }

  async saveProvince(id: number, body: z.infer<typeof provincePatch>) {
    const done = await this.prisma.provinces.updateMany({
      where: { id: BigInt(id) },
      data: {
        name: body.name,
        image: body.image,
        latitude: body.latitude,
        longitude: body.longitude,
        phone_code: body.phoneCode,
        updated_at: new Date(),
      },
    });
    if (done.count === 0) throw apiError(404, "province_not_found", "Không tìm thấy tỉnh thành.");
    return { ok: true };
  }
}
