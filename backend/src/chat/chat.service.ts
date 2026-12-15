import { NotificationsService } from "../notifications/notifications.service.js";
import { Injectable } from "@nestjs/common";
import { z } from "zod";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import { RateLimiter } from "../common/rate-limiter.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { newUlid, zPage } from "../common/values.js";

const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/;

export const conversationsQuery = zPage.extend({
  search: z.string().trim().max(100).optional(),
  unread: z.enum(["1"]).optional(),
});

/** `orderId` bỏ trống hoặc `general` là kênh chung, còn lại là số của đơn */
export const threadQuery = z.object({
  orderId: z.union([z.literal("general"), z.coerce.number().int().positive()]).optional(),
  beforeId: z.string().regex(ULID).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const sendBody = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Nhập nội dung tin nhắn.")
    .max(2000, "Tin nhắn tối đa 2000 ký tự."),
  orderId: z.number().int().positive().nullish(),
});

export const statusBody = z.object({ status: z.enum(["open", "closed"]) });

type Thread = { orderId: bigint | null };

const preview = (body: string) => body.replace(/\s+/g, " ").slice(0, 100);

/**
 * Tin nhắn giữa khách và quản trị (như ChatConversation, ChatMessage của 365sport): mỗi khách một cuộc trò chuyện,
 * trong đó có kênh chung và một kênh riêng cho từng đơn. Cập nhật theo thời gian thực bằng cách hỏi lại định kỳ
 * (chưa có WebSocket hay thông báo đẩy).
 */
@Injectable()
export class ChatService {
  /** Khách gửi tối đa 30 tin mỗi phút, chống gửi dồn */
  private readonly customerLimit = new RateLimiter(30, 60_000);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: NotificationsService,
  ) {}

  private message(
    row: {
      id: string;
      order_id: bigint | null;
      sender_type: string;
      sender_id: string;
      body: string;
      read_at: Date | null;
      created_at: Date | null;
    },
    names: Map<string, string>,
  ) {
    return {
      id: row.id,
      orderId: row.order_id === null ? null : Number(row.order_id),
      senderType: row.sender_type,
      senderName: names.get(row.sender_id) ?? null,
      body: row.body,
      readAt: row.read_at?.toISOString() ?? null,
      createdAt: row.created_at?.toISOString() ?? null,
    };
  }

  private async namesOf(
    rows: { sender_type: string; sender_id: string }[],
    customerName: string | null,
  ) {
    const names = new Map<string, string>();
    const staff = [
      ...new Set(rows.filter((r) => r.sender_type === "admin").map((r) => r.sender_id)),
    ];
    if (staff.length > 0) {
      const users = await this.prisma.users.findMany({
        where: { id: { in: staff } },
        select: { id: true, full_name: true, email: true },
      });
      for (const user of users) names.set(user.id, user.full_name ?? user.email ?? "Quản trị viên");
    }
    for (const row of rows) {
      if (row.sender_type === "customer" && customerName) names.set(row.sender_id, customerName);
    }
    return names;
  }

  private threadOf(orderId: number | "general" | null | undefined): Thread {
    return { orderId: typeof orderId === "number" ? BigInt(orderId) : null };
  }

  /* ---------------- Quản trị ---------------- */

  async conversations(query: z.infer<typeof conversationsQuery>) {
    const where = {
      ...(query.unread && { admin_unread: { gt: 0 } }),
      ...(query.search && {
        customers: {
          OR: [
            { full_name: { contains: query.search, mode: "insensitive" as const } },
            { phone: { contains: query.search } },
          ],
        },
      }),
    };
    const [total, unreadTotal, rows] = await Promise.all([
      this.prisma.chat_conversations.count({ where }),
      this.prisma.chat_conversations.count({ where: { admin_unread: { gt: 0 } } }),
      this.prisma.chat_conversations.findMany({
        where,
        orderBy: [{ last_message_at: { sort: "desc", nulls: "last" } }, { created_at: "desc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        include: { customers: { select: { id: true, full_name: true, phone: true } } },
      }),
    ]);
    return {
      items: rows.map((row) => ({
        id: row.id,
        status: row.status,
        unread: row.admin_unread,
        preview: row.last_message_preview,
        lastMessageAt: row.last_message_at?.toISOString() ?? null,
        customer: {
          id: row.customers.id,
          name: row.customers.full_name ?? "Khách",
          phone: row.customers.phone,
        },
      })),
      total,
      unreadTotal,
      page: query.page,
      limit: query.limit,
    };
  }

  private async conversation(id: string) {
    if (!ULID.test(id)) throw apiError(404, "chat_not_found", "Không tìm thấy cuộc trò chuyện.");
    const conv = await this.prisma.chat_conversations.findUnique({
      where: { id },
      include: { customers: { select: { id: true, full_name: true, phone: true } } },
    });
    if (!conv) throw apiError(404, "chat_not_found", "Không tìm thấy cuộc trò chuyện.");
    return conv;
  }

  private async assertOrder(customerId: string, orderId: bigint | null) {
    if (orderId === null) return null;
    const order = await this.prisma.orders.findFirst({
      where: { id: orderId, customer_id: customerId },
      select: {
        id: true,
        order_code: true,
        status: true,
        buyer_name: true,
        buyer_phone: true,
        full_amount: true,
      },
    });
    if (!order) throw apiError(404, "order_not_found", "Không tìm thấy đơn của khách này.");
    return order;
  }

  /** Mở một kênh (chung hoặc theo đơn) của cuộc trò chuyện: trả tin nhắn và đánh dấu tin của khách là đã đọc */
  async thread(id: string, query: z.infer<typeof threadQuery>) {
    const conv = await this.conversation(id);
    const { orderId } = this.threadOf(query.orderId);
    const order = await this.assertOrder(conv.customer_id, orderId);

    const match = { conversation_id: id, order_id: orderId };
    await this.prisma.chat_messages.updateMany({
      where: { ...match, sender_type: "customer", read_at: null },
      data: { read_at: new Date() },
    });
    const remaining = await this.prisma.chat_messages.count({
      where: { conversation_id: id, sender_type: "customer", read_at: null },
    });
    if (remaining !== conv.admin_unread) {
      await this.prisma.chat_conversations.update({
        where: { id },
        data: { admin_unread: remaining },
      });
    }

    const rows = await this.prisma.chat_messages.findMany({
      where: { ...match, ...(query.beforeId && { id: { lt: query.beforeId } }) },
      orderBy: { id: "desc" },
      take: query.limit + 1,
    });
    const page = rows.slice(0, query.limit).reverse();
    const names = await this.namesOf(page, conv.customers.full_name ?? "Khách");

    const [orders, unreadByOrder] = await Promise.all([
      this.prisma.orders.findMany({
        where: { customer_id: conv.customer_id },
        orderBy: { created_at: "desc" },
        take: 50,
        select: { id: true, order_code: true, status: true, created_at: true },
      }),
      this.prisma.chat_messages.groupBy({
        by: ["order_id"],
        where: { conversation_id: id, sender_type: "customer", read_at: null },
        _count: { _all: true },
      }),
    ]);
    const unread = (key: bigint | null) =>
      unreadByOrder.find((item) => item.order_id === key)?._count._all ?? 0;

    return {
      conversation: {
        id: conv.id,
        status: conv.status,
        customer: {
          id: conv.customers.id,
          name: conv.customers.full_name ?? "Khách",
          phone: conv.customers.phone,
        },
      },
      generalUnread: unread(null),
      orders: orders.map((row) => ({
        id: Number(row.id),
        code: row.order_code,
        status: row.status,
        createdAt: row.created_at?.toISOString() ?? null,
        unread: unread(row.id),
      })),
      order: order && {
        id: Number(order.id),
        code: order.order_code,
        status: order.status,
        buyerName: order.buyer_name,
        buyerPhone: order.buyer_phone,
        amount: order.full_amount === null ? null : Number(order.full_amount),
      },
      messages: page.map((row) => this.message(row, names)),
      hasMore: rows.length > query.limit,
    };
  }

  async send(user: AuthUser, id: string, body: z.infer<typeof sendBody>) {
    const conv = await this.conversation(id);
    const { orderId } = this.threadOf(body.orderId);
    await this.assertOrder(conv.customer_id, orderId);
    const now = new Date();
    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.chat_messages.create({
        data: {
          id: newUlid(),
          conversation_id: id,
          order_id: orderId,
          sender_type: "admin",
          sender_id: user.id,
          body: body.body,
          created_at: now,
          updated_at: now,
        },
      });
      await tx.chat_conversations.update({
        where: { id },
        data: {
          last_message_preview: preview(body.body),
          last_message_at: now,
          customer_unread: { increment: 1 },
          // Trả lời thì cuộc trò chuyện mở lại
          status: "open",
          updated_at: now,
        },
      });
      return created;
    });
    await this.notify.adminChatReplied(conv.customer_id, body.body);
    return this.message(row, await this.namesOf([row], null));
  }

  async setStatus(id: string, status: "open" | "closed") {
    await this.conversation(id);
    await this.prisma.chat_conversations.update({
      where: { id },
      data: { status, updated_at: new Date() },
    });
    return { id, status };
  }

  /* ---------------- Khách ---------------- */

  private async ensure(customerId: string) {
    const existing = await this.prisma.chat_conversations.findUnique({
      where: { customer_id: customerId },
    });
    if (existing) return existing;
    const now = new Date();
    try {
      return await this.prisma.chat_conversations.create({
        data: { id: newUlid(), customer_id: customerId, created_at: now, updated_at: now },
      });
    } catch {
      // Hai yêu cầu cùng lúc: lấy bản đã được tạo
      const again = await this.prisma.chat_conversations.findUnique({
        where: { customer_id: customerId },
      });
      if (again) return again;
      throw apiError(500, "chat_create_failed", "Không mở được cuộc trò chuyện.");
    }
  }

  /** Khách mở kênh chat (tạo cuộc trò chuyện nếu chưa có) và nhận tin mới nhất; `orderCode` để mở kênh của một đơn */
  async customerThread(
    user: AuthUser,
    query: { orderCode?: string; beforeId?: string; limit: number },
  ) {
    const conv = await this.ensure(user.id);
    let orderId: bigint | null = null;
    if (query.orderCode) {
      const order = await this.prisma.orders.findFirst({
        where: { order_code: query.orderCode, customer_id: user.id },
        select: { id: true },
      });
      if (!order) throw apiError(404, "order_not_found", "Không tìm thấy đơn.");
      orderId = order.id;
    }
    const rows = await this.prisma.chat_messages.findMany({
      where: {
        conversation_id: conv.id,
        order_id: orderId,
        ...(query.beforeId && { id: { lt: query.beforeId } }),
      },
      orderBy: { id: "desc" },
      take: query.limit + 1,
    });
    const page = rows.slice(0, query.limit).reverse();
    const names = await this.namesOf(page, null);
    return {
      conversationId: conv.id,
      unread: conv.customer_unread,
      messages: page.map((row) => this.message(row, names)),
      hasMore: rows.length > query.limit,
    };
  }

  async customerSend(user: AuthUser, body: z.infer<typeof sendBody> & { orderCode?: string }) {
    this.customerLimit.consume(user.id, "Bạn gửi tin quá nhanh. Vui lòng thử lại sau ít phút.");
    const conv = await this.ensure(user.id);
    let orderId: bigint | null = null;
    if (body.orderId) {
      await this.assertOrder(user.id, BigInt(body.orderId));
      orderId = BigInt(body.orderId);
    }
    const now = new Date();
    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.chat_messages.create({
        data: {
          id: newUlid(),
          conversation_id: conv.id,
          order_id: orderId,
          sender_type: "customer",
          sender_id: user.id,
          body: body.body,
          created_at: now,
          updated_at: now,
        },
      });
      await tx.chat_conversations.update({
        where: { id: conv.id },
        data: {
          last_message_preview: preview(body.body),
          last_message_at: now,
          admin_unread: { increment: 1 },
          status: "open",
          updated_at: now,
        },
      });
      return created;
    });
    return this.message(row, new Map());
  }

  /** Khách đã đọc hết tin của quản trị */
  async customerRead(user: AuthUser) {
    const conv = await this.ensure(user.id);
    await this.prisma.$transaction([
      this.prisma.chat_messages.updateMany({
        where: { conversation_id: conv.id, sender_type: "admin", read_at: null },
        data: { read_at: new Date() },
      }),
      this.prisma.chat_conversations.update({
        where: { id: conv.id },
        data: { customer_unread: 0 },
      }),
    ]);
    return { ok: true };
  }
}
