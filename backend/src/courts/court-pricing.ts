import { z } from "zod";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { zId, zText } from "../rooms/values.js";

/** Số cột giá tối đa của một bảng (kể cả cột "Cố định") */
export const MAX_PRICE_COLUMNS = 8;
/** Số hàng (khung giờ) tối đa của một bảng */
export const MAX_PRICE_ROWS = 40;
/** Số sân chơi tối đa của một sân thể thao */
export const MAX_UNITS = 50;

const zPrice = z.number().min(0, "Giá không được âm.").max(1e12, "Số tiền quá lớn.");

/** Hàng bảng giá: thứ áp dụng (1 = Thứ 2 … 7 = Chủ nhật), khung giờ tính bằng phút từ 0 giờ, giá theo từng cột */
const priceRow = z
  .object({
    weekdays: z
      .array(z.number().int().min(1).max(7))
      .min(1, "Chọn ít nhất một thứ cho mỗi khung giờ.")
      .max(7),
    startMinute: z.number().int().min(0).max(1439),
    endMinute: z.number().int().min(1).max(2880),
    /** Nhãn khung giờ (vd "Ca sáng"), tuỳ chọn; để trống thì lưu null */
    label: zText(100, "Nhãn tối đa 100 ký tự.").optional(),
    /** Cùng thứ tự với `columns`; ô trống là null (riêng cột đầu bắt buộc có giá) */
    prices: z.array(zPrice.nullable()).min(1).max(MAX_PRICE_COLUMNS),
  })
  .refine((row) => row.startMinute < row.endMinute, {
    message: "Giờ kết thúc phải sau giờ bắt đầu.",
    path: ["endMinute"],
  })
  .refine((row) => row.endMinute - row.startMinute <= 1440, {
    message: "Một khung giờ tối đa 24 giờ.",
    path: ["endMinute"],
  });

/**
 * Bảng giá: cột đầu (`columns[0]`) là cột giá gốc "Cố định", luôn có và luôn đứng đầu; các cột sau do người dùng thêm
 * (vd "Vãng lai"). Hai khung giờ không được chồng lên nhau ở cùng một thứ.
 */
export const priceTableSchema = z
  .object({
    columns: z
      .array(
        z.string().trim().min(1, "Tên cột giá không được trống.").max(100, "Tối đa 100 ký tự."),
      )
      .min(1)
      .max(MAX_PRICE_COLUMNS, `Tối đa ${MAX_PRICE_COLUMNS} cột giá.`),
    rows: z
      .array(priceRow)
      .min(1, "Bảng giá cần ít nhất một khung giờ.")
      .max(MAX_PRICE_ROWS, `Tối đa ${MAX_PRICE_ROWS} khung giờ.`),
  })
  .superRefine((table, ctx) => {
    const names = table.columns.map((name) => name.toLowerCase());
    if (new Set(names).size !== names.length) {
      ctx.addIssue({ code: "custom", path: ["columns"], message: "Tên cột giá bị trùng." });
    }
    table.rows.forEach((row, index) => {
      if (row.prices.length !== table.columns.length) {
        ctx.addIssue({
          code: "custom",
          path: ["rows", index, "prices"],
          message: "Số ô giá phải bằng số cột giá.",
        });
      } else if (row.prices[0] === null) {
        ctx.addIssue({
          code: "custom",
          path: ["rows", index, "prices", 0],
          message: `Nhập giá ở cột "${table.columns[0]}".`,
        });
      }
    });
    // Trùng khung giờ: với mỗi thứ, các khoảng [start, end) không được giao nhau. Hàng qua đêm (end > 1440) còn chiếm
    // phần đầu ngày hôm sau, nên được quy về hai đoạn: [start, 1440) hôm đó và [0, end - 1440) của thứ kế tiếp.
    for (let day = 1; day <= 7; day++) {
      const previous = day === 1 ? 7 : day - 1;
      const spans: { start: number; end: number; index: number }[] = [];
      table.rows.forEach((row, index) => {
        if (row.weekdays.includes(day)) {
          spans.push({ start: row.startMinute, end: Math.min(row.endMinute, 1440), index });
        }
        if (row.weekdays.includes(previous) && row.endMinute > 1440) {
          spans.push({ start: 0, end: row.endMinute - 1440, index });
        }
      });
      spans.sort((a, b) => a.start - b.start);
      for (let i = 1; i < spans.length; i++) {
        if (spans[i].start < spans[i - 1].end) {
          ctx.addIssue({
            code: "custom",
            path: ["rows", spans[i].index, "startMinute"],
            message: "Khung giờ bị chồng lên một khung giờ khác ở cùng thứ.",
          });
          break;
        }
      }
    }
  });

/** Sân chơi: có `id` là sân chơi đã lưu (giữ id để đặt giờ về sau không mất liên kết), không có là sân chơi mới */
export const unitSchema = z.object({
  id: zId.optional(),
  name: z.string().trim().min(1, "Nhập tên sân chơi.").max(255, "Tối đa 255 ký tự."),
  priceMode: z.enum(["shared", "own"], "Chọn bảng giá chung hoặc riêng."),
  /** Chỉ dùng khi `priceMode = "own"` */
  priceTable: priceTableSchema.nullable().optional(),
});

export type PriceTableInput = z.infer<typeof priceTableSchema>;
export type UnitInput = z.infer<typeof unitSchema>;

/** Thứ (1..7) ↔ mặt nạ bit lưu ở DB (bit 0 = Thứ 2 … bit 6 = Chủ nhật) */
export const weekdaysToMask = (days: number[]): number =>
  [...new Set(days)].reduce((mask, day) => mask | (1 << (day - 1)), 0);

export const maskToWeekdays = (mask: number): number[] =>
  [1, 2, 3, 4, 5, 6, 7].filter((day) => mask & (1 << (day - 1)));

/** Kiểm tra các sân chơi và bảng giá cùng nhau (những điều zod từng trường không kiểm được) */
export function assertPricing(units: UnitInput[], common: PriceTableInput | null | undefined) {
  const names = units.map((unit) => unit.name.toLowerCase());
  if (new Set(names).size !== names.length) {
    throw apiError(400, "duplicate_unit_name", "Tên sân chơi bị trùng.");
  }
  const ids = units.flatMap((unit) => (unit.id ? [unit.id] : []));
  if (new Set(ids).size !== ids.length) {
    throw apiError(400, "duplicate_unit", "Có sân chơi bị trùng.");
  }
  if (units.some((unit) => unit.priceMode === "shared") && !common) {
    throw apiError(400, "price_table_required", "Thiết lập bảng giá chung cho sân thể thao.");
  }
  for (const unit of units) {
    if (unit.priceMode === "own" && !unit.priceTable) {
      throw apiError(400, "price_table_required", `Thiết lập bảng giá riêng cho "${unit.name}".`);
    }
  }
}

/** Ghi một bảng giá mới (cột, hàng, ô) cho sân thể thao (`unitId = null`: bảng chung) hoặc một sân chơi */
export async function createPriceTable(
  tx: Prisma.TransactionClient,
  courtId: bigint,
  unitId: bigint | null,
  table: PriceTableInput,
  now: Date,
) {
  const created = await tx.court_price_tables.create({
    data: { court_id: courtId, unit_id: unitId, created_at: now, updated_at: now },
    select: { id: true },
  });
  const columnIds: bigint[] = [];
  for (const [index, name] of table.columns.entries()) {
    const column = await tx.court_price_columns.create({
      data: { table_id: created.id, name, is_base: index === 0, sort_order: index },
      select: { id: true },
    });
    columnIds.push(column.id);
  }
  for (const [index, row] of table.rows.entries()) {
    const created_row = await tx.court_price_rows.create({
      data: {
        table_id: created.id,
        weekdays: weekdaysToMask(row.weekdays),
        start_minute: row.startMinute,
        end_minute: row.endMinute,
        sort_order: index,
        label: row.label ?? null,
      },
      select: { id: true },
    });
    const cells = row.prices.flatMap((price, column) =>
      price === null ? [] : [{ row_id: created_row.id, column_id: columnIds[column], price }],
    );
    await tx.court_price_cells.createMany({ data: cells });
  }
}

export const PRICE_TABLE_INCLUDE = {
  court_price_columns: { orderBy: { sort_order: "asc" } },
  court_price_rows: {
    orderBy: { sort_order: "asc" },
    include: { court_price_cells: true },
  },
} satisfies Prisma.court_price_tablesInclude;

type TableRow = Prisma.court_price_tablesGetPayload<{ include: typeof PRICE_TABLE_INCLUDE }>;

/** Bảng giá đọc từ DB về đúng dạng của input (cột đầu là cột gốc) */
export function toPriceTable(row: TableRow): PriceTableInput {
  const columns = [...row.court_price_columns].sort(
    (a, b) => Number(b.is_base) - Number(a.is_base) || a.sort_order - b.sort_order,
  );
  return {
    columns: columns.map((column) => column.name),
    rows: row.court_price_rows.map((r) => ({
      weekdays: maskToWeekdays(r.weekdays),
      startMinute: r.start_minute,
      endMinute: r.end_minute,
      label: r.label,
      prices: columns.map((column) => {
        const cell = r.court_price_cells.find((c) => c.column_id === column.id);
        return cell ? Number(cell.price) : null;
      }),
    })),
  };
}
