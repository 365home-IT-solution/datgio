import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { apiError } from "../common/errors.js";
import { PrismaService } from "../prisma/prisma.service.js";

/**
 * Các khối của trang chủ website, theo thứ tự mặc định (đúng thứ tự trước khi có cấu hình). `canHide: false` là khối
 * chứa tiêu đề H1 của trang nên chỉ đổi chỗ được, không ẩn được (tránh trang không còn tiêu đề chính cho SEO).
 */
export const HOME_SECTIONS = [
  {
    key: "deals",
    label: "Ưu đãi dành cho bạn",
    description: "Hai banner lớn đầu trang (cấu hình ở mục Banner).",
    canHide: true,
  },
  {
    key: "sports",
    label: "Chọn môn thể thao",
    description:
      "Tiêu đề chính của trang và các tab môn thể thao. Chỉ đổi chỗ được, không ẩn được.",
    canHide: false,
  },
  {
    key: "booking_board",
    label: "Lịch đặt sân trực tuyến",
    description: "Bảng chọn sân, ngày và khung giờ để đặt nhanh ngay trên trang chủ.",
    canHide: true,
  },
  {
    key: "venue_grid",
    label: "Sân nổi bật",
    description: "Lưới các sân đang hiển thị của mọi môn.",
    canHide: true,
  },
  {
    key: "vouchers",
    label: "Voucher và ưu đãi",
    description: "Các khuyến mãi đang chạy kèm nút chép mã.",
    canHide: true,
  },
  {
    key: "areas",
    label: "Đặt sân theo khu vực",
    description: "Liên kết tới trang từng tỉnh thành đang có sân.",
    canHide: true,
  },
  {
    key: "how_to_book",
    label: "Cách đặt sân",
    description: "Hướng dẫn đặt sân trong 3 bước.",
    canHide: true,
  },
  {
    key: "faq",
    label: "Câu hỏi thường gặp",
    description: "Các câu hỏi thường gặp (kèm dữ liệu cấu trúc cho công cụ tìm kiếm).",
    canHide: true,
  },
] as const;

type SectionKey = (typeof HOME_SECTIONS)[number]["key"];
const KEYS = HOME_SECTIONS.map((section) => section.key) as [SectionKey, ...SectionKey[]];

export const layoutBody = z.object({
  /** Mỗi khối đúng một lần, thứ tự trong mảng là thứ tự hiển thị */
  sections: z
    .array(z.object({ key: z.enum(KEYS), enabled: z.boolean() }))
    .length(HOME_SECTIONS.length, "Thiếu hoặc thừa khối so với danh sách của trang chủ."),
});

export type LayoutSection = { key: SectionKey; enabled: boolean };

const DEFAULT_LAYOUT: LayoutSection[] = HOME_SECTIONS.map((section) => ({
  key: section.key,
  enabled: true,
}));

/**
 * Bố cục trang chủ do admin kéo thả: danh sách khối theo thứ tự cùng cờ bật hoặc tắt, lưu ở bảng `site_layouts`. Chưa có
 * cấu hình thì dùng thứ tự mặc định; khối mới thêm vào mã sau này (chưa có trong cấu hình đã lưu) tự nối cuối và đang bật,
 * khối đã bị gỡ khỏi mã thì bị bỏ qua, nên cấu hình cũ không bao giờ làm trang chủ mất khối hay lỗi.
 */
@Injectable()
export class SiteLayoutService {
  constructor(private readonly prisma: PrismaService) {}

  /** Đọc cấu hình đã lưu, chuẩn hoá về đúng danh sách khối hiện có và ép khối không ẩn được luôn bật */
  private normalize(raw: unknown): LayoutSection[] {
    const saved = Array.isArray(raw) ? raw : [];
    const seen = new Set<string>();
    const result: LayoutSection[] = [];
    for (const item of saved) {
      const key = (item as { key?: unknown })?.key;
      const known = HOME_SECTIONS.find((section) => section.key === key);
      if (!known || seen.has(known.key)) continue;
      seen.add(known.key);
      const enabled = (item as { enabled?: unknown }).enabled !== false;
      result.push({ key: known.key, enabled: known.canHide ? enabled : true });
    }
    for (const section of HOME_SECTIONS) {
      if (!seen.has(section.key)) result.push({ key: section.key, enabled: true });
    }
    return result;
  }

  async home(): Promise<LayoutSection[]> {
    const row = await this.prisma.site_layouts.findUnique({ where: { page: "home" } });
    return row ? this.normalize(row.sections) : DEFAULT_LAYOUT;
  }

  /** Cho trang admin: danh mục khối kèm cấu hình hiện tại và mốc cập nhật */
  async adminHome() {
    const row = await this.prisma.site_layouts.findUnique({ where: { page: "home" } });
    return {
      catalog: HOME_SECTIONS.map((section) => ({ ...section })),
      sections: row ? this.normalize(row.sections) : DEFAULT_LAYOUT,
      customized: row !== null,
      updatedAt: row?.updated_at.toISOString() ?? null,
    };
  }

  async saveHome(userId: string, body: z.infer<typeof layoutBody>) {
    const keys = new Set(body.sections.map((section) => section.key));
    if (keys.size !== HOME_SECTIONS.length) {
      throw apiError(400, "duplicate_section", "Mỗi khối chỉ xuất hiện một lần.");
    }
    for (const section of body.sections) {
      const known = HOME_SECTIONS.find((item) => item.key === section.key);
      if (known && !known.canHide && !section.enabled) {
        throw apiError(
          422,
          "section_locked",
          `Khối "${known.label}" chứa tiêu đề chính của trang nên không ẩn được.`,
        );
      }
    }
    const now = new Date();
    await this.prisma.site_layouts.upsert({
      where: { page: "home" },
      create: { page: "home", sections: body.sections, updated_by: userId, updated_at: now },
      update: { sections: body.sections, updated_by: userId, updated_at: now },
    });
    return this.adminHome();
  }

  /** Bỏ cấu hình, trở lại thứ tự mặc định */
  async resetHome() {
    await this.prisma.site_layouts.deleteMany({ where: { page: "home" } });
    return this.adminHome();
  }
}
