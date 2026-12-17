import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { apiError } from "../common/errors.js";
import { PrismaService } from "../prisma/prisma.service.js";

type SectionInfo = { key: string; label: string; description: string; canHide: boolean };

const item = (key: string, label: string, description: string, canHide = true): SectionInfo => ({
  key,
  label,
  description,
  canHide,
});

/**
 * Các trang của website có bố cục kéo thả, khối liệt kê theo thứ tự mặc định (đúng giao diện trước khi có cấu hình).
 * `canHide: false` là khối bắt buộc (tiêu đề chính hoặc chức năng chính của trang): chỉ đổi chỗ được, không ẩn được.
 */
type PageInfo = {
  label: string;
  sections: SectionInfo[];
  /** `false`: các thành phần nằm cố định trên giao diện (vd nút đè lên bản đồ), chỉ bật hoặc tắt */
  sortable?: boolean;
};

export const LAYOUT_PAGES: Record<string, PageInfo> = {
  home: {
    label: "Trang chủ",
    sections: [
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
    ],
  },
  court_detail: {
    label: "Chi tiết sân",
    sections: [
      item("gallery", "Ảnh sân", "Ảnh lớn và các ảnh nhỏ của sân."),
      item("booking", "Giá và lịch đặt sân", "Bảng chọn ngày, giờ để đặt sân.", false),
      item("description", "Giới thiệu", "Mô tả sân."),
      item("contact_info", "Thông tin liên hệ", "Hotline, wifi, bản đồ, video."),
      item("price_table", "Khung giờ và giá", "Bảng giá từng sân chơi."),
      item("units", "Sân chơi", "Danh sách sân chơi."),
      item("amenities", "Tiện ích", "Tiện ích của sân."),
      item("services", "Dịch vụ thêm", "Dịch vụ kèm theo và giá."),
      item("ratings", "Đánh giá", "Điểm và nhận xét của khách."),
      item("cancellation", "Chính sách huỷ", "Các mốc hoàn tiền khi huỷ."),
    ],
  },
  partner_signup: {
    label: "Đăng ký đối tác",
    sections: [
      item("hero", "Banner mở đầu", "Tiêu đề chính và hai nút đăng ký, đăng nhập.", false),
      item("features", "Sân của bạn được gì", "Sáu lợi ích khi hợp tác."),
      item("steps", "Quy trình hợp tác", "Ba bước để trở thành đối tác."),
      item("plans", "Gói dịch vụ", "Các gói đang bán (cấu hình ở mục Gói dịch vụ)."),
      item("signup_form", "Biểu mẫu đăng ký", "Nơi chủ sân gửi thông tin đăng ký.", false),
    ],
  },
  how_to_book: {
    label: "Hướng dẫn đặt sân",
    sections: [
      item("steps", "Các bước đặt sân", "Nội dung chính của trang.", false),
      item("faq", "Câu hỏi thường gặp", "Câu hỏi và trả lời."),
      item("cta", "Nút chọn sân ngay", "Nút dẫn tới danh sách sân."),
    ],
  },
  about: {
    label: "Về chúng tôi",
    sections: [
      item("points", "Điểm nổi bật", "Ba thẻ giới thiệu nền tảng.", false),
      item("owners", "Dành cho chủ sân", "Đoạn mời chủ sân đưa sân lên hệ thống."),
      item("actions", "Nút Tìm sân và Liên hệ", "Hai nút dẫn tới danh sách sân và trang liên hệ."),
    ],
  },
  contact: {
    label: "Liên hệ",
    sections: [
      item("channels", "Kênh liên hệ", "Điện thoại, Zalo, Messenger.", false),
      item("form", "Biểu mẫu liên hệ", "Biểu mẫu chọn trong cấu hình liên hệ (nếu có)."),
    ],
  },
  map: {
    label: "Bản đồ",
    sortable: false,
    sections: [
      item("list", "Danh sách sân", "Ngăn tìm kiếm, danh sách và chi tiết sân.", false),
      item("branch_chips", "Hàng tên sân", "Các nút tên sân nằm ngang phía trên bản đồ."),
      item("near_me", "Tìm sân gần đây", "Nút lấy vị trí và thanh chọn khoảng cách."),
      item("satellite", "Nút ảnh vệ tinh", "Đổi giữa bản đồ đường phố và ảnh vệ tinh."),
      item("overview", "Nút xem toàn Việt Nam", "Thu bản đồ về toàn quốc."),
    ],
  },
  areas: {
    label: "Khu vực",
    sections: [
      item("provinces", "Tỉnh, thành phố", "Danh sách tỉnh, thành phố đang có sân.", false),
      item("wards", "Phường, xã", "Danh sách phường, xã đang có sân."),
    ],
  },
};

export const layoutBody = z.object({
  /** Mỗi khối đúng một lần, thứ tự trong mảng là thứ tự hiển thị */
  sections: z.array(z.object({ key: z.string().min(1).max(50), enabled: z.boolean() })).max(50),
});

export type LayoutSection = { key: string; enabled: boolean };

const pageOf = (page: string) => {
  const found = Object.hasOwn(LAYOUT_PAGES, page) ? LAYOUT_PAGES[page] : undefined;
  if (!found) throw apiError(404, "layout_page_not_found", "Trang này không có bố cục kéo thả.");
  return found;
};

const defaultsOf = (sections: SectionInfo[]): LayoutSection[] =>
  sections.map((section) => ({ key: section.key, enabled: true }));

/**
 * Bố cục các trang do admin kéo thả: danh sách khối theo thứ tự cùng cờ bật hoặc tắt, mỗi trang một dòng ở bảng
 * `site_layouts`. Chưa có cấu hình thì dùng thứ tự mặc định; khối mới thêm vào mã sau này (chưa có trong cấu hình đã lưu)
 * tự nối cuối và đang bật, khối đã bị gỡ khỏi mã thì bị bỏ qua, nên cấu hình cũ không bao giờ làm trang mất khối hay lỗi.
 */
@Injectable()
export class SiteLayoutService {
  constructor(private readonly prisma: PrismaService) {}

  /** Đọc cấu hình đã lưu, chuẩn hoá về đúng danh sách khối hiện có và ép khối không ẩn được luôn bật */
  private normalize(catalog: SectionInfo[], raw: unknown): LayoutSection[] {
    const saved = Array.isArray(raw) ? raw : [];
    const seen = new Set<string>();
    const result: LayoutSection[] = [];
    for (const entry of saved) {
      const key = (entry as { key?: unknown })?.key;
      const known = catalog.find((section) => section.key === key);
      if (!known || seen.has(known.key)) continue;
      seen.add(known.key);
      const enabled = (entry as { enabled?: unknown }).enabled !== false;
      result.push({ key: known.key, enabled: known.canHide ? enabled : true });
    }
    for (const section of catalog) {
      if (!seen.has(section.key)) result.push({ key: section.key, enabled: true });
    }
    return result;
  }

  async sections(page: string): Promise<LayoutSection[]> {
    const { sections } = pageOf(page);
    const row = await this.prisma.site_layouts.findUnique({ where: { page } });
    return row ? this.normalize(sections, row.sections) : defaultsOf(sections);
  }

  /** Cho trang admin: danh sách trang, danh mục khối của trang đang chọn, cấu hình hiện tại và mốc cập nhật */
  async admin(page: string) {
    const { label, sections, sortable = true } = pageOf(page);
    const row = await this.prisma.site_layouts.findUnique({ where: { page } });
    return {
      page,
      label,
      sortable,
      pages: Object.entries(LAYOUT_PAGES).map(([key, value]) => ({ key, label: value.label })),
      catalog: sections,
      sections: row ? this.normalize(sections, row.sections) : defaultsOf(sections),
      customized: row !== null,
      updatedAt: row?.updated_at.toISOString() ?? null,
    };
  }

  async save(page: string, userId: string, body: z.infer<typeof layoutBody>) {
    const { sections: catalog } = pageOf(page);
    const keys = new Set(body.sections.map((section) => section.key));
    if (
      body.sections.length !== catalog.length ||
      keys.size !== catalog.length ||
      !catalog.every((section) => keys.has(section.key))
    ) {
      throw apiError(400, "invalid_sections", "Danh sách khối không khớp với các khối của trang.");
    }
    for (const section of body.sections) {
      const known = catalog.find((entry) => entry.key === section.key);
      if (known && !known.canHide && !section.enabled) {
        throw apiError(422, "section_locked", `Khối "${known.label}" là khối bắt buộc của trang.`);
      }
    }
    const now = new Date();
    await this.prisma.site_layouts.upsert({
      where: { page },
      create: { page, sections: body.sections, updated_by: userId, updated_at: now },
      update: { sections: body.sections, updated_by: userId, updated_at: now },
    });
    return this.admin(page);
  }

  /** Bỏ cấu hình, trở lại thứ tự mặc định */
  async reset(page: string) {
    pageOf(page);
    await this.prisma.site_layouts.deleteMany({ where: { page } });
    return this.admin(page);
  }
}
