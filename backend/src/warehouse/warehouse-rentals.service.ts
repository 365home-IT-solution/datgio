import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { apiError } from "../common/errors.js";
import { toXlsx } from "../common/excel.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";

type Tx = Prisma.TransactionClient;

export const rentalsQuery = z.object({
  status: z.enum(["rented", "returned", "lost"]).optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const STATUS_LABEL: Record<string, string> = {
  rented: "Đang mượn",
  returned: "Đã trả",
  lost: "Báo mất",
};
const EXPORT_LIMIT = 5000;

/**
 * Cho thuê dụng cụ thể thao (như WarehouseRentalService của 365sport): dịch vụ của sân gắn với một vật tư trong kho; khi
 * đơn có dịch vụ đó thì "Đang sử dụng" của vật tư tăng, trả thì giảm lại. Khác xuất kho tiêu hao: không trừ tồn thật.
 * Báo mất không trả lại số đang sử dụng, chờ điều chỉnh tồn ở trang Vật tư.
 */
@Injectable()
export class WarehouseRentalsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Gọi trong transaction ngay sau khi tạo dịch vụ của đơn: dịch vụ có gắn vật tư thì khoá dòng vật tư, kiểm tồn rồi ghi lượt mượn */
  async rent(
    tx: Tx,
    extra: { id: bigint; serviceId: bigint | null; quantity: number },
    userId: string | null,
  ) {
    if (extra.serviceId === null) return;
    const service = await tx.court_services.findUnique({
      where: { id: extra.serviceId },
      select: { warehouse_item_id: true },
    });
    if (!service?.warehouse_item_id) return;
    // Khoá dòng vật tư để hai khách cùng lúc không thuê vượt tồn khả dụng
    const [item] = await tx.$queryRaw<
      { name: string; quantity: string; quantity_in_use: string }[]
    >`
      SELECT name, quantity::text, quantity_in_use::text
      FROM warehouse_items WHERE id = ${service.warehouse_item_id} FOR UPDATE`;
    if (!item) return;
    const available = Number(item.quantity) - Number(item.quantity_in_use);
    if (extra.quantity > available) {
      throw apiError(
        409,
        "rental_stock",
        `Dụng cụ "${item.name}" chỉ còn ${available} (cần ${extra.quantity}).`,
      );
    }
    const now = new Date();
    await tx.warehouse_items.update({
      where: { id: service.warehouse_item_id },
      data: { quantity_in_use: { increment: extra.quantity }, updated_at: now },
    });
    await tx.warehouse_item_rentals.create({
      data: {
        booking_extra_id: extra.id,
        warehouse_item_id: service.warehouse_item_id,
        quantity: extra.quantity,
        rented_at: now,
        status: "rented",
        created_by: userId,
        created_at: now,
        updated_at: now,
      },
    });
  }

  /** Chốt một lượt mượn đang mở: chặn hai lệnh trả cùng lúc bằng cập nhật có điều kiện */
  private async settle(tx: Tx, id: bigint, status: "returned" | "lost") {
    const now = new Date();
    const closed = await tx.warehouse_item_rentals.updateMany({
      where: { id, status: "rented" },
      data: { status, returned_at: now, updated_at: now },
    });
    if (closed.count === 0) return false;
    if (status === "returned") {
      const rental = await tx.warehouse_item_rentals.findUniqueOrThrow({ where: { id } });
      await tx.$executeRaw`
        UPDATE warehouse_items
        SET quantity_in_use = GREATEST(quantity_in_use - ${Number(rental.quantity)}, 0), updated_at = now()
        WHERE id = ${rental.warehouse_item_id}`;
    }
    return true;
  }

  /** Trả các lượt mượn của những dịch vụ này (gỡ dịch vụ khỏi đơn) */
  async releaseExtras(tx: Tx, extraIds: bigint[]) {
    if (extraIds.length === 0) return;
    const rows = await tx.warehouse_item_rentals.findMany({
      where: { booking_extra_id: { in: extraIds }, status: "rented" },
      select: { id: true },
    });
    for (const row of rows) await this.settle(tx, row.id, "returned");
  }

  /** Trả mọi dụng cụ đang mượn của các đơn (đơn huỷ, hoàn thành, xoá) */
  async releaseBookings(tx: Tx, bookingIds: bigint[]) {
    if (bookingIds.length === 0) return;
    const extras = await tx.court_booking_extras.findMany({
      where: { booking_id: { in: bookingIds } },
      select: { id: true },
    });
    await this.releaseExtras(
      tx,
      extras.map((extra) => extra.id),
    );
  }

  /* ---------------- Quản trị ---------------- */

  private async rows(
    query: Pick<z.infer<typeof rentalsQuery>, "status" | "q">,
    skip: number,
    take: number,
  ) {
    const extraFilter: Prisma.court_booking_extrasWhereInput | undefined = query.q
      ? {
          OR: [
            { court_bookings: { code: { contains: query.q.toUpperCase() } } },
            { court_bookings: { buyer_name: { contains: query.q, mode: "insensitive" } } },
          ],
        }
      : undefined;
    const where: Prisma.warehouse_item_rentalsWhereInput = {
      ...(query.status && { status: query.status }),
    };
    if (query.q) {
      const items = await this.prisma.warehouse_items.findMany({
        where: { name: { contains: query.q, mode: "insensitive" } },
        select: { id: true },
        take: 200,
      });
      const extras = await this.prisma.court_booking_extras.findMany({
        where: extraFilter,
        select: { id: true },
        take: 500,
      });
      where.OR = [
        { warehouse_item_id: { in: items.map((item) => item.id) } },
        { booking_extra_id: { in: extras.map((extra) => extra.id) } },
      ];
    }
    const [total, rows] = await Promise.all([
      this.prisma.warehouse_item_rentals.count({ where }),
      this.prisma.warehouse_item_rentals.findMany({
        where,
        orderBy: { rented_at: "desc" },
        skip,
        take,
      }),
    ]);
    const [items, extras] = await Promise.all([
      this.prisma.warehouse_items.findMany({
        where: { id: { in: [...new Set(rows.map((row) => row.warehouse_item_id))] } },
        select: { id: true, name: true, warehouse_units: { select: { name: true } } },
      }),
      this.prisma.court_booking_extras.findMany({
        where: { id: { in: rows.map((row) => row.booking_extra_id) } },
        select: {
          id: true,
          court_bookings: {
            select: { id: true, code: true, buyer_name: true, courts: { select: { name: true } } },
          },
        },
      }),
    ]);
    return {
      total,
      items: rows.map((row) => {
        const item = items.find((entry) => entry.id === row.warehouse_item_id);
        const booking = extras.find((entry) => entry.id === row.booking_extra_id)?.court_bookings;
        return {
          id: Number(row.id),
          itemName: item?.name ?? "—",
          unit: item?.warehouse_units?.name ?? null,
          bookingId: booking ? Number(booking.id) : null,
          bookingCode: booking?.code ?? null,
          buyerName: booking?.buyer_name ?? null,
          courtName: booking?.courts.name ?? null,
          quantity: Number(row.quantity),
          rentedAt: row.rented_at.toISOString(),
          returnedAt: row.returned_at?.toISOString() ?? null,
          status: row.status,
        };
      }),
    };
  }

  async list(query: z.infer<typeof rentalsQuery>) {
    const [result, open] = await Promise.all([
      this.rows(query, (query.page - 1) * query.limit, query.limit),
      this.prisma.warehouse_item_rentals.count({ where: { status: "rented" } }),
    ]);
    return { ...result, open, page: query.page, limit: query.limit };
  }

  async close(id: number, status: "returned" | "lost") {
    const found = await this.prisma.warehouse_item_rentals.findUnique({
      where: { id: BigInt(id) },
      select: { id: true, status: true },
    });
    if (!found) throw apiError(404, "rental_not_found", "Không tìm thấy lượt thuê.");
    if (found.status !== "rented") {
      throw apiError(409, "rental_closed", "Lượt thuê này đã được xử lý.");
    }
    await this.prisma.$transaction((tx) => this.settle(tx, found.id, status));
    return { id, status };
  }

  /** Xuất nhật ký thuê dụng cụ theo bộ lọc ra Excel (tối đa 5.000 dòng mới nhất) */
  async exportXlsx(query: Pick<z.infer<typeof rentalsQuery>, "status" | "q">) {
    const { items, total } = await this.rows(query, 0, EXPORT_LIMIT);
    const fmt = (iso: string | null) => {
      if (!iso) return "";
      const local = new Date(new Date(iso).getTime() + 7 * 3600_000).toISOString();
      return `${local.slice(8, 10)}/${local.slice(5, 7)}/${local.slice(0, 4)} ${local.slice(11, 16)}`;
    };
    const buffer = await toXlsx(
      "Thuê dụng cụ",
      [
        { header: "Dụng cụ", width: 28 },
        { header: "Đơn vị", width: 12 },
        { header: "Mã đơn", width: 16 },
        { header: "Khách", width: 24 },
        { header: "Sân thể thao", width: 30 },
        { header: "Số lượng", width: 10, numFmt: "#,##0.##" },
        { header: "Mượn lúc", width: 18 },
        { header: "Trả lúc", width: 18 },
        { header: "Trạng thái", width: 14 },
      ],
      items.map((item) => [
        item.itemName,
        item.unit,
        item.bookingCode,
        item.buyerName,
        item.courtName,
        item.quantity,
        fmt(item.rentedAt),
        fmt(item.returnedAt),
        STATUS_LABEL[item.status] ?? item.status,
      ]),
    );
    const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    return {
      filename: `thue-dung-cu-${today}.xlsx`,
      count: items.length,
      truncated: total > items.length,
      xlsx: buffer.toString("base64"),
    };
  }
}
