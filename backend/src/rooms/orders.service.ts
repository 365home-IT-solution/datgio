import { Injectable } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.js";
import { apiError } from "../common/errors.js";
import { PrivateFilesService } from "../media/private-files.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { num } from "./values.js";

export type OrderStage = "pending" | "checked_in" | "staying" | "checked_out" | "cancelled";

export type OrderSummary = {
  id: string;
  orderCode: string | null;
  guest: string;
  phone: string | null;
  rooms: string[];
  branch: string | null;
  checkinAt: string | null;
  checkoutAt: string | null;
  amount: number | null;
  stage: string;
  cancelled: boolean;
  payment: string | null;
  createdAt: string | null;
};

/** Số đơn theo từng trạng thái (không phụ thuộc bộ lọc trạng thái, có tính ô tìm kiếm) */
export type OrderCounts = Record<"all" | OrderStage, number>;

export type OrderList = {
  items: OrderSummary[];
  total: number;
  page: number;
  limit: number;
  counts: OrderCounts;
};

export type OrderInput = {
  roomId: string;
  guestName: string;
  guestPhone: string | null;
  /** ISO 8601 có múi giờ */
  checkinAt: string;
  checkoutAt: string;
  /** Tiền phòng; null = lấy giá phòng */
  amount: number | null;
  surcharge: number;
  note: string | null;
  guestCount: number;
  paymentStatus: OrderPatch["paymentStatus"];
  /** Bắt buộc khi đã thanh toán hoặc đặt cọc */
  paymentMethod: "cash" | "transfer" | null;
  stage: OrderPatch["stage"];
  /** Thành viên có sẵn (customers.id), null nếu khách vãng lai */
  customerId: string | null;
  /** Dịch vụ thêm (additional_services.id) và số lượng */
  services: { serviceId: number; quantity: number }[];
  /** Ảnh CCCD khách #1 đã tải lên (đường dẫn trả về từ POST /media/cccd) */
  cccdFront: string | null;
  cccdBack: string | null;
};

export type ServiceOption = { id: number; name: string; price: number; unit: string | null };

export type CustomerHit = { id: string; name: string; phone: string };

export type OrderDetail = {
  id: string;
  orderCode: string | null;
  guestName: string;
  guestPhone: string | null;
  note: string | null;
  guestCount: number | null;
  /** pending | deposit | paid | failed | cancelled_payment | refunded */
  paymentStatus: string | null;
  /** pending | checked_in | staying | checked_out */
  stage: string;
  cancelled: boolean;
  branch: { id: number; name: string } | null;
  customerName: string | null;
  room: { id: string; name: string } | null;
  checkinAt: string | null;
  checkoutAt: string | null;
  /** Tiền phòng (chưa gồm phụ thu) */
  amount: number;
  surcharge: number;
  total: number;
  createdAt: string | null;
  items: {
    id: string;
    name: string;
    price: number | null;
    checkinAt: string | null;
    checkoutAt: string | null;
  }[];
  payments: {
    kind: string;
    amount: number;
    status: string;
    method: string | null;
    paidAt: string | null;
  }[];
  timeline: { label: string; at: string; amount: number | null }[];
  services: { name: string; price: number; quantity: number; subtotal: number }[];
  /** Ảnh CCCD từng khách (đường dẫn riêng tư, xem qua GET /media/private?path=) */
  cccd: { guestIndex: number; front: string | null; back: string | null }[];
  accessCode: {
    code: string;
    status: string;
    validFrom: string | null;
    validUntil: string | null;
  } | null;
};

export type OrderPatch = {
  guestName: string;
  guestPhone: string | null;
  note: string | null;
  guestCount: number | null;
  paymentStatus: "pending" | "deposit" | "paid" | "failed" | "cancelled_payment" | "refunded";
  stage: "pending" | "checked_in" | "staying" | "checked_out";
  roomId: string;
  checkinAt: string;
  checkoutAt: string;
  amount: number;
  surcharge: number;
};

/** Danh sách đặt phòng cho admin: lọc theo trạng thái, tìm theo mã đơn / tên / số điện thoại khách */
@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly privateFiles: PrivateFilesService,
  ) {}

  /** Dịch vụ đang bật để thêm vào đơn; có `branchId` thì chỉ lấy dịch vụ áp dụng cho chi nhánh đó (hoặc chưa giới hạn chi nhánh) */
  async services(branchId?: number): Promise<ServiceOption[]> {
    const rows = await this.prisma.additional_services.findMany({
      where: {
        is_active: true,
        ...(branchId
          ? {
              OR: [
                { additional_service_branches: { none: {} } },
                { additional_service_branches: { some: { branch_id: BigInt(branchId) } } },
              ],
            }
          : {}),
      },
      orderBy: [{ sort_order: "asc" }, { id: "asc" }],
      select: { id: true, name: true, price: true, unit: true },
    });
    return rows.map((row) => ({
      id: Number(row.id),
      name: row.name,
      price: num(row.price) ?? 0,
      unit: row.unit,
    }));
  }

  /** Tìm thành viên theo tên hoặc số điện thoại để điền nhanh vào đơn */
  async findCustomers(q: string): Promise<CustomerHit[]> {
    const rows = await this.prisma.customers.findMany({
      where: {
        deleted_at: null,
        OR: [{ full_name: { contains: q, mode: "insensitive" } }, { phone: { contains: q } }],
      },
      orderBy: { created_at: "desc" },
      take: 8,
      select: { id: true, full_name: true, phone: true },
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.full_name?.trim() || row.phone,
      phone: row.phone,
    }));
  }

  /** Chi tiết một đơn để xem và sửa: khách, phòng, giờ ở, tiền, thanh toán, mã cổng, dòng thời gian */
  async get(id: number): Promise<OrderDetail> {
    const row = await this.prisma.orders.findUnique({
      where: { id: BigInt(id) },
      include: {
        branches: { select: { id: true, name: true } },
        customers: { select: { full_name: true } },
        order_items: {
          include: { rooms: { select: { id: true, name: true } } },
          orderBy: { id: "asc" },
        },
        order_payments: { orderBy: { id: "asc" } },
        order_services: { orderBy: { id: "asc" } },
        order_guest_cccds: { orderBy: { guest_index: "asc" } },
        access_code_orders: {
          include: { access_codes: true },
          orderBy: { assigned_at: "desc" },
          take: 1,
        },
      },
    });
    if (!row) throw apiError(404, "order_not_found", "Không tìm thấy đơn đặt phòng.");

    const first = row.order_items[0];
    const code = row.access_code_orders[0]?.access_codes;
    const amount = num(row.amount) ?? 0;
    const surcharge = num(row.surcharge) ?? 0;
    const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

    const timeline: OrderDetail["timeline"] = [];
    if (row.created_at)
      timeline.push({ label: "Khách tạo đơn", at: row.created_at.toISOString(), amount: null });
    for (const payment of row.order_payments) {
      if (payment.status === "paid" && payment.paid_at) {
        timeline.push({
          label: payment.kind === "deposit" ? "Khách đặt cọc" : "Khách thanh toán đầy đủ",
          at: payment.paid_at.toISOString(),
          amount: num(payment.amount),
        });
      }
    }
    if (row.checked_in_at)
      timeline.push({
        label: "Khách nhận phòng",
        at: row.checked_in_at.toISOString(),
        amount: null,
      });
    if (row.checked_out_at)
      timeline.push({
        label: "Khách trả phòng",
        at: row.checked_out_at.toISOString(),
        amount: null,
      });
    if (row.cancelled_at)
      timeline.push({ label: "Đơn bị huỷ", at: row.cancelled_at.toISOString(), amount: null });
    timeline.sort((a, b) => a.at.localeCompare(b.at));

    return {
      id: String(row.id),
      orderCode: row.order_code,
      guestName: row.buyer_name ?? "",
      guestPhone: row.buyer_phone,
      note: row.admin_note,
      guestCount: row.guest_count,
      paymentStatus: row.status,
      stage: row.order_status,
      cancelled: row.cancelled_at !== null,
      branch: row.branches ? { id: Number(row.branches.id), name: row.branches.name } : null,
      customerName: row.customers?.full_name ?? null,
      room: first?.rooms ? { id: first.rooms.id, name: first.rooms.name } : null,
      checkinAt: iso(first?.checkin_date),
      checkoutAt: iso(first?.checkout_date),
      amount,
      surcharge,
      total: num(row.full_amount) ?? amount + surcharge,
      createdAt: iso(row.created_at),
      items: row.order_items.map((item) => ({
        id: String(item.id),
        name: item.rooms?.name ?? item.name,
        price: num(item.price),
        checkinAt: iso(item.checkin_date),
        checkoutAt: iso(item.checkout_date),
      })),
      payments: row.order_payments.map((payment) => ({
        kind: payment.kind,
        amount: num(payment.amount) ?? 0,
        status: payment.status,
        method: payment.method,
        paidAt: iso(payment.paid_at),
      })),
      timeline,
      services: row.order_services.map((service) => ({
        name: service.service_name,
        price: num(service.price) ?? 0,
        quantity: service.quantity,
        subtotal: num(service.subtotal) ?? 0,
      })),
      cccd: row.order_guest_cccds.map((guest) => ({
        guestIndex: guest.guest_index,
        front: guest.cccd_front,
        back: guest.cccd_back,
      })),
      accessCode: code
        ? {
            code: code.code,
            status: code.status,
            validFrom: iso(code.valid_from),
            validUntil: iso(code.valid_until),
          }
        : null,
    };
  }

  /** Lưu chỉnh sửa đơn: thông tin khách, trạng thái, phòng và giờ ở của dòng đầu tiên, tiền phòng và phụ thu */
  async update(id: number, input: OrderPatch): Promise<OrderDetail> {
    const order = await this.prisma.orders.findUnique({
      where: { id: BigInt(id) },
      include: {
        order_items: { orderBy: { id: "asc" }, take: 1 },
        order_services: { select: { subtotal: true } },
      },
    });
    if (!order) throw apiError(404, "order_not_found", "Không tìm thấy đơn đặt phòng.");
    const servicesTotal = order.order_services.reduce(
      (sum, service) => sum + (num(service.subtotal) ?? 0),
      0,
    );

    const room = await this.prisma.rooms.findFirst({
      where: { id: input.roomId, deleted_at: null },
      select: { id: true, name: true, branch_id: true },
    });
    if (!room) throw apiError(404, "room_not_found", "Không tìm thấy phòng.");

    const checkin = new Date(input.checkinAt);
    const checkout = new Date(input.checkoutAt);
    if (!(checkout.getTime() > checkin.getTime())) {
      throw apiError(400, "invalid_stay", "Giờ trả phòng phải sau giờ nhận phòng.");
    }

    const now = new Date();
    const item = order.order_items[0];
    const stageChanged = input.stage !== order.order_status;

    await this.prisma.$transaction([
      this.prisma.orders.update({
        where: { id: order.id },
        data: {
          buyer_name: input.guestName,
          buyer_phone: input.guestPhone,
          admin_note: input.note,
          guest_count: input.guestCount,
          status: input.paymentStatus,
          order_status: input.stage,
          branch_id: room.branch_id,
          amount: BigInt(Math.round(input.amount)),
          surcharge: BigInt(Math.round(input.surcharge)),
          full_amount: BigInt(Math.round(input.amount + input.surcharge + servicesTotal)),
          ...(stageChanged && input.stage === "checked_in" && !order.checked_in_at
            ? { checked_in_at: now }
            : {}),
          ...(stageChanged && input.stage === "checked_out" && !order.checked_out_at
            ? { checked_out_at: now }
            : {}),
          updated_at: now,
        },
      }),
      ...(item
        ? [
            this.prisma.order_items.update({
              where: { id: item.id },
              data: {
                room_id: room.id,
                name: room.name,
                price: BigInt(Math.round(input.amount)),
                checkin_date: checkin,
                checkout_date: checkout,
                updated_at: now,
              },
            }),
          ]
        : []),
    ]);
    return this.get(id);
  }

  /** Huỷ đơn (giữ lại dữ liệu, chỉ đánh dấu đã huỷ) */
  async cancel(id: number): Promise<OrderDetail> {
    const order = await this.prisma.orders.findUnique({
      where: { id: BigInt(id) },
      select: { id: true, cancelled_at: true },
    });
    if (!order) throw apiError(404, "order_not_found", "Không tìm thấy đơn đặt phòng.");
    if (!order.cancelled_at) {
      await this.prisma.orders.update({
        where: { id: order.id },
        data: {
          cancelled_at: new Date(),
          cancel_source: "admin",
          cancel_reason: "other",
          updated_at: new Date(),
        },
      });
    }
    return this.get(id);
  }

  /** Tạo đặt phòng thủ công (khách gọi điện, đặt tại quầy): một đơn một phòng, chờ nhận phòng, chưa thanh toán */
  async create(input: OrderInput): Promise<{ id: string; orderCode: string }> {
    const room = await this.prisma.rooms.findFirst({
      where: { id: input.roomId, deleted_at: null },
      select: { id: true, name: true, branch_id: true, price: true },
    });
    if (!room) throw apiError(404, "room_not_found", "Không tìm thấy phòng.");

    const checkin = new Date(input.checkinAt);
    const checkout = new Date(input.checkoutAt);
    if (!(checkout.getTime() > checkin.getTime())) {
      throw apiError(400, "invalid_stay", "Giờ trả phòng phải sau giờ nhận phòng.");
    }

    const amount = input.amount ?? num(room.price) ?? 0;
    const wanted = new Map<number, number>();
    for (const item of input.services) {
      wanted.set(item.serviceId, (wanted.get(item.serviceId) ?? 0) + item.quantity);
    }
    const found = wanted.size
      ? await this.prisma.additional_services.findMany({
          where: { id: { in: [...wanted.keys()].map(BigInt) }, is_active: true },
          select: { id: true, name: true, price: true },
        })
      : [];
    if (found.length !== wanted.size) {
      throw apiError(400, "service_not_found", "Có dịch vụ không tồn tại hoặc đã tắt.");
    }
    const serviceRows = found.map((service) => {
      const quantity = wanted.get(Number(service.id)) ?? 1;
      const price = num(service.price) ?? 0;
      return { service, quantity, price, subtotal: price * quantity };
    });
    const servicesTotal = serviceRows.reduce((sum, row) => sum + row.subtotal, 0);
    const total = amount + input.surcharge + servicesTotal;
    for (const path of [input.cccdFront, input.cccdBack]) {
      if (path) await this.privateFiles.assertExists(path);
    }
    const paid = input.paymentStatus === "paid" || input.paymentStatus === "deposit";
    if (paid && !input.paymentMethod) {
      throw apiError(400, "payment_method_required", "Vui lòng chọn phương thức thanh toán.");
    }
    if (input.customerId) {
      const customer = await this.prisma.customers.findFirst({
        where: { id: input.customerId, deleted_at: null },
        select: { id: true },
      });
      if (!customer) throw apiError(404, "customer_not_found", "Không tìm thấy thành viên.");
    }

    const orderCode = `BK${Date.now().toString(36).toUpperCase()}${Math.random()
      .toString(36)
      .slice(2, 5)
      .toUpperCase()}`;
    const now = new Date();
    const order = await this.prisma.orders.create({
      data: {
        order_code: orderCode,
        amount: BigInt(Math.round(amount)),
        surcharge: BigInt(Math.round(input.surcharge)),
        full_amount: BigInt(Math.round(total)),
        buyer_name: input.guestName,
        buyer_phone: input.guestPhone,
        admin_note: input.note,
        guest_count: input.guestCount,
        customer_id: input.customerId,
        branch_id: room.branch_id,
        status: input.paymentStatus,
        order_status: input.stage,
        checked_in_at: input.stage === "pending" ? null : now,
        checked_out_at: input.stage === "checked_out" ? now : null,
        created_at: now,
        updated_at: now,
        order_items: {
          create: {
            room_id: room.id,
            name: room.name,
            price: BigInt(Math.round(amount)),
            quantity: 1,
            guest_count: input.guestCount,
            checkin_date: checkin,
            checkout_date: checkout,
            created_at: now,
            updated_at: now,
          },
        },
        order_services: {
          create: serviceRows.map((row) => ({
            additional_service_id: row.service.id,
            service_name: row.service.name,
            price: BigInt(row.price),
            quantity: row.quantity,
            subtotal: BigInt(row.subtotal),
            created_at: now,
            updated_at: now,
          })),
        },
        ...(input.cccdFront || input.cccdBack
          ? {
              order_guest_cccds: {
                create: {
                  guest_index: 1,
                  phone: input.guestPhone,
                  cccd_front: input.cccdFront,
                  cccd_back: input.cccdBack,
                  created_at: now,
                  updated_at: now,
                },
              },
            }
          : {}),
        ...(paid && {
          order_payments: {
            create: {
              kind: input.paymentStatus === "deposit" ? "deposit" : "full",
              amount: BigInt(Math.round(total)),
              method: input.paymentMethod,
              status: "paid",
              paid_at: now,
              created_at: now,
              updated_at: now,
            },
          },
        }),
      },
      select: { id: true },
    });
    return { id: String(order.id), orderCode };
  }

  async list(query: {
    page: number;
    limit: number;
    stage?: OrderStage;
    q?: string;
    branchId?: number;
    payment?: string;
  }): Promise<OrderList> {
    const { page, limit, stage, q, branchId, payment } = query;
    // Bộ lọc chi nhánh và thanh toán áp cho cả danh sách lẫn số đếm trên các thẻ trạng thái
    const shared: Prisma.ordersWhereInput = {
      ...(branchId && { branch_id: branchId }),
      ...(payment && { status: payment }),
    };
    const where: Prisma.ordersWhereInput = {
      exclude_from_stats: false,
      ...shared,
      ...(stage === "cancelled"
        ? { cancelled_at: { not: null } }
        : stage
          ? { order_status: stage, cancelled_at: null }
          : {}),
      ...(q && {
        OR: [
          { order_code: { contains: q, mode: "insensitive" } },
          { buyer_name: { contains: q, mode: "insensitive" } },
          { buyer_phone: { contains: q } },
        ],
      }),
    };

    const search: Prisma.ordersWhereInput = {
      exclude_from_stats: false,
      ...shared,
      ...(q && {
        OR: [
          { order_code: { contains: q, mode: "insensitive" } },
          { buyer_name: { contains: q, mode: "insensitive" } },
          { buyer_phone: { contains: q } },
        ],
      }),
    };

    const [rows, total, grouped, cancelledCount] = await Promise.all([
      this.prisma.orders.findMany({
        where,
        orderBy: { created_at: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          branches: { select: { name: true } },
          customers: { select: { full_name: true, phone: true } },
          order_items: {
            select: {
              name: true,
              checkin_date: true,
              checkout_date: true,
              rooms: { select: { name: true } },
            },
            orderBy: { checkin_date: "asc" },
          },
        },
      }),
      this.prisma.orders.count({ where }),
      this.prisma.orders.groupBy({
        by: ["order_status"],
        where: { ...search, cancelled_at: null },
        _count: { _all: true },
      }),
      this.prisma.orders.count({ where: { ...search, cancelled_at: { not: null } } }),
    ]);

    const counts: OrderCounts = {
      all: cancelledCount,
      pending: 0,
      checked_in: 0,
      staying: 0,
      checked_out: 0,
      cancelled: cancelledCount,
    };
    for (const row of grouped) {
      counts.all += row._count._all;
      if (row.order_status in counts) counts[row.order_status as OrderStage] = row._count._all;
    }

    return {
      items: rows.map((row) => ({
        id: String(row.id),
        orderCode: row.order_code,
        guest: row.buyer_name?.trim() || row.customers?.full_name?.trim() || "Khách",
        phone: row.buyer_phone || row.customers?.phone || null,
        rooms: row.order_items.map((item) => item.rooms?.name ?? item.name),
        branch: row.branches?.name ?? null,
        checkinAt: row.order_items[0]?.checkin_date?.toISOString() ?? null,
        checkoutAt:
          row.order_items
            .map((item) => item.checkout_date)
            .filter((d): d is Date => d !== null)
            .sort((a, b) => b.getTime() - a.getTime())[0]
            ?.toISOString() ?? null,
        amount: num(row.full_amount ?? row.amount),
        stage: row.order_status,
        cancelled: row.cancelled_at !== null,
        payment: row.status,
        createdAt: row.created_at?.toISOString() ?? null,
      })),
      total,
      page,
      limit,
      counts,
    };
  }
}
