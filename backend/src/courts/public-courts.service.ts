import { Injectable } from "@nestjs/common";
import { apiError } from "../common/errors.js";
import { IntegrationSettingsService } from "../integrations/integration-settings.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { num, slugify } from "../common/values.js";
import { CourtsService } from "./courts.service.js";

/** Khu vực = tỉnh/thành hoặc phường/xã có sân đang hiển thị; slug sinh từ tên (vd "Cần Thơ" → can-tho) */
export type PublicAreaDto = {
  slug: string;
  name: string;
  kind: "province" | "ward";
  /** Tỉnh/thành chứa phường/xã; null với tỉnh/thành */
  provinceName: string | null;
  courtCount: number;
};

/**
 * Dữ liệu công khai cho các trang của cây trang website: khu vực, chi tiết sân theo slug, khuyến mãi.
 * Chỉ trả sân đang bật và chưa xoá; không lộ đối tác sở hữu hay thông tin nội bộ.
 */
@Injectable()
export class PublicCourtsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly courts: CourtsService,
    private readonly settings: IntegrationSettingsService,
  ) {}

  private async areaRows() {
    return this.prisma.courts.findMany({
      where: { deleted_at: null, is_active: true },
      select: { province_name: true, ward_name: true },
    });
  }

  /** Tỉnh/thành và phường/xã có sân, nhiều sân đứng trước */
  async areas(): Promise<PublicAreaDto[]> {
    const map = new Map<string, PublicAreaDto>();
    const bump = (name: string, kind: PublicAreaDto["kind"], provinceName: string | null) => {
      const slug = slugify(name);
      if (!slug) return;
      const key = `${kind}:${slug}`;
      const found = map.get(key);
      if (found) found.courtCount += 1;
      else map.set(key, { slug, name, kind, provinceName, courtCount: 1 });
    };
    for (const row of await this.areaRows()) {
      if (row.province_name) bump(row.province_name, "province", null);
      if (row.ward_name) bump(row.ward_name, "ward", row.province_name);
    }
    return [...map.values()].sort(
      (a, b) =>
        Number(a.kind === "ward") - Number(b.kind === "ward") ||
        b.courtCount - a.courtCount ||
        a.name.localeCompare(b.name, "vi"),
    );
  }

  /** Một khu vực theo slug kèm các sân của khu vực (tỉnh/thành thắng khi trùng slug với phường/xã) */
  async area(slug: string) {
    const areas = await this.areas();
    const area = areas.find((item) => item.slug === slug);
    if (!area) throw apiError(404, "area_not_found", "Không tìm thấy khu vực.");
    const rows = await this.areaRows();
    const names = new Set(
      rows.flatMap((row) => {
        const name = area.kind === "province" ? row.province_name : row.ward_name;
        return name && slugify(name) === slug ? [name] : [];
      }),
    );
    const field = area.kind === "province" ? "province_name" : "ward_name";
    const courts = await this.courts.publicList({ [field]: { in: [...names] } });
    return { ...area, courts };
  }

  /** Chi tiết sân cho khách theo slug: mô tả, ảnh, bảng giá, tiện ích, dịch vụ, chính sách huỷ */
  async court(slug: string) {
    const row = await this.prisma.courts.findFirst({
      where: { slug, deleted_at: null, is_active: true },
      select: { id: true },
    });
    if (!row) throw apiError(404, "court_not_found", "Không tìm thấy sân.");
    const court = await this.courts.get(Number(row.id));
    const [amenities, services] = await Promise.all([
      this.prisma.court_amenities.findMany({
        where: { id: { in: court.amenityIds.map(BigInt) }, is_active: true },
        orderBy: [{ sort_order: "asc" }, { name: "asc" }],
        select: { id: true, name: true },
      }),
      this.prisma.court_services.findMany({
        where: {
          id: { in: court.services.map((item) => BigInt(item.serviceId)) },
          is_active: true,
        },
        orderBy: [{ sort_order: "asc" }, { name: "asc" }],
        select: { id: true, name: true, price: true, unit: true, warehouse_item_id: true },
      }),
    ]);
    // Dịch vụ cho thuê vật tư (gắn kho): trả số còn cho thuê để khách không chọn vượt tồn
    const itemIds = services.flatMap((item) =>
      item.warehouse_item_id ? [item.warehouse_item_id] : [],
    );
    const items =
      itemIds.length > 0
        ? await this.prisma.warehouse_items.findMany({
            where: { id: { in: itemIds } },
            select: { id: true, quantity: true, quantity_in_use: true, is_active: true },
          })
        : [];
    const stock = new Map(
      items.map((item) => [
        item.id,
        item.is_active
          ? Math.max(0, Math.floor(Number(item.quantity) - Number(item.quantity_in_use)))
          : 0,
      ]),
    );
    const override = new Map(court.services.map((item) => [item.serviceId, item.priceOverride]));
    return {
      id: court.id,
      name: court.name,
      slug: court.slug,
      category: court.category,
      shortDescription: court.shortDescription,
      description: court.description,
      provinceName: court.provinceName,
      wardName: court.wardName,
      address: court.address,
      wifi: court.wifi,
      hotline: court.hotline,
      mapUrl: court.mapUrl,
      video: court.videoUrl
        ? { url: court.videoUrl, ratio: court.videoRatio, title: court.videoTitle }
        : null,
      latitude: court.latitude,
      longitude: court.longitude,
      priceFrom: court.priceFrom,
      units: court.units.map((unit) => ({
        id: unit.id,
        name: unit.name,
        slots: unit.slots.map((slot) => ({
          id: slot.id,
          startMinute: slot.startMinute,
          endMinute: slot.endMinute,
          label: slot.label,
          price: slot.price,
        })),
      })),
      cancellationTiers: court.cancellationTiers,
      photos: court.photos.map((photo) => ({
        id: photo.id,
        urls: photo.urls,
        altText: photo.altText,
      })),
      amenities: amenities.map((item) => ({ id: Number(item.id), name: item.name })),
      services: services.map((item) => ({
        id: Number(item.id),
        name: item.name,
        unit: item.unit,
        price: override.get(Number(item.id)) ?? num(item.price) ?? 0,
        /** Cho thuê vật tư trong kho (thuê vợt, giày...): hiện ở mục "Thuê vật tư" kèm số còn */
        rental: item.warehouse_item_id !== null,
        stock: item.warehouse_item_id !== null ? (stock.get(item.warehouse_item_id) ?? 0) : null,
      })),
      updatedAt: court.updatedAt,
    };
  }

  /** Khung giờ và giá của mọi sân đang hiển thị (trang /bang-gia/): mỗi sân chơi có khung giờ riêng */
  async pricing() {
    const rows = await this.prisma.courts.findMany({
      where: { deleted_at: null, is_active: true },
      select: { id: true },
      orderBy: [{ sort_order: "asc" }, { name: "asc" }],
      take: 200,
    });
    const courts = await Promise.all(rows.map((row) => this.courts.get(Number(row.id))));
    return courts
      .filter((court) => court.units.some((unit) => unit.slots.length > 0))
      .map((court) => ({
        id: court.id,
        name: court.name,
        slug: court.slug,
        category: court.category,
        provinceName: court.provinceName,
        units: court.units
          .filter((unit) => unit.slots.length > 0)
          .map((unit) => ({
            id: unit.id,
            name: unit.name,
            slots: unit.slots.map((slot) => ({
              id: slot.id,
              startMinute: slot.startMinute,
              endMinute: slot.endMinute,
              label: slot.label,
              price: slot.price,
            })),
          })),
      }));
  }

  /**
   * Mã khuyến mãi công khai đang chạy (bảng `court_coupons`): bỏ mã riêng cho khách hoặc nhóm khách, mã đã tắt, hết hạn,
   * chưa đến ngày hoặc hết lượt. Mã áp cho một sân kèm tên sân để khách biết dùng ở đâu.
   */
  async promotions() {
    const now = new Date();
    const rows = await this.prisma.court_coupons.findMany({
      where: {
        is_active: true,
        customer_id: null,
        court_coupon_customers: { none: {} },
        AND: [
          { OR: [{ start_at: null }, { start_at: { lte: now } }] },
          { OR: [{ end_at: null }, { end_at: { gte: now } }] },
        ],
      },
      include: { courts: { select: { name: true } } },
      orderBy: [{ end_at: { sort: "asc", nulls: "last" } }, { id: "desc" }],
      take: 100,
    });
    return rows
      .filter((row) => row.usage_limit === null || row.used_count < row.usage_limit)
      .map((row) => ({
        id: Number(row.id),
        code: row.code,
        name: row.name,
        description: row.description,
        type: row.type === "fixed" ? ("fixed" as const) : ("percentage" as const),
        value: num(row.value) ?? 0,
        minOrderValue: num(row.min_order_value),
        maxDiscount: num(row.max_discount),
        startAt: (row.start_at ?? row.created_at ?? now).toISOString(),
        endAt: row.end_at?.toISOString() ?? null,
        courtName: row.courts?.name ?? null,
        courtId: row.court_id === null ? null : Number(row.court_id),
      }));
  }

  /** Kênh liên hệ công khai (bảng `contact_links` do vận hành cấu hình); chưa cấu hình thì trả rỗng */
  async contact() {
    const row = await this.prisma.contact_links.findFirst({ orderBy: { id: "desc" } });
    const clean = (value: string | null | undefined) => value?.trim() || null;
    return {
      phone: clean(row?.phone),
      zaloLink: clean(row?.zalo_link),
      messengerLink: clean(row?.facebook_messenger_link),
      /** Biểu mẫu liên hệ đặt ở Cài đặt (mã biểu mẫu); null là không hiện */
      formId: Number(this.settings.get("CONTACT_FORM_ID")) || null,
    };
  }

  /** Mọi mã giảm giá (bảng `court_coupons`) cho admin xem, kèm trạng thái hiển thị với khách */
  async adminPromotions() {
    const now = new Date();
    const rows = await this.prisma.court_coupons.findMany({
      include: {
        courts: { select: { name: true } },
        _count: { select: { court_coupon_customers: true } },
      },
      orderBy: [{ id: "desc" }],
      take: 200,
    });
    return rows.map((row) => {
      const starts = row.start_at ?? row.created_at ?? now;
      const expired = row.end_at !== null && row.end_at < now;
      const exhausted = row.usage_limit !== null && row.used_count >= row.usage_limit;
      const publicly = row.customer_id === null && row._count.court_coupon_customers === 0;
      return {
        id: Number(row.id),
        code: row.code,
        name: row.name,
        type: row.type === "fixed" ? ("fixed" as const) : ("percentage" as const),
        value: num(row.value) ?? 0,
        usageLimit: row.usage_limit,
        usedCount: row.used_count,
        startAt: starts.toISOString(),
        endAt: row.end_at?.toISOString() ?? null,
        isActive: row.is_active,
        courtName: row.courts?.name ?? null,
        status: !row.is_active
          ? ("inactive" as const)
          : expired
            ? ("expired" as const)
            : exhausted
              ? ("exhausted" as const)
              : starts > now
                ? ("upcoming" as const)
                : ("running" as const),
        /** Có hiện ở trang /khuyen-mai/ của khách không */
        listed: publicly && row.is_active && !expired && !exhausted && starts <= now,
      };
    });
  }
}
