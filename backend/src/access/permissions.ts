/**
 * Quyền theo vai trò (như Filament Shield của 365sport): mỗi màn hình có sáu quyền `view_any_` (xem danh sách), `view_`
 * (mở một bản ghi), `create_`, `update_`, `delete_` (xoá một bản ghi), `delete_any_` (xoá hàng loạt) cộng tên màn hình.
 * Quyền của một request admin suy ra từ đường dẫn (`/admin/<đoạn đầu>`) và phương thức HTTP, nên không phải gắn từng controller.
 */
export const ACTIONS = [
  { key: "view_any", label: "Xem danh sách" },
  { key: "view", label: "Xem chi tiết" },
  { key: "create", label: "Thêm" },
  { key: "update", label: "Sửa" },
  { key: "delete", label: "Xoá" },
  { key: "delete_any", label: "Xoá hàng loạt" },
] as const;
export type ActionKey = (typeof ACTIONS)[number]["key"];

export type PermissionModule = {
  key: string;
  label: string;
  /** Đoạn đầu của đường dẫn sau `/admin/` thuộc màn hình này */
  segments: string[];
};

/** Mỗi dòng là một màn hình: nhãn và các đoạn đường dẫn API của nó (mã quyền lấy từ đoạn đầu, `-` đổi thành `_`) */
const SCREENS: { label: string; segments: string[]; key?: string }[] = [
  { label: "Đơn đặt sân", segments: ["court-bookings", "court-blocks", "court-dashboard"] },
  { label: "Đặt sân định kỳ", segments: ["court-series"] },
  { label: "Thanh toán đặt sân", segments: ["court-payments"] },
  { label: "Hoàn tiền", segments: ["court-refunds"] },
  { label: "Hoá đơn", segments: ["court-invoices"] },
  { label: "Khách doanh nghiệp", segments: ["court-corporate"] },
  { label: "Kèo tìm bạn chơi", segments: ["open-matches"] },
  { label: "Giải đấu", segments: ["tournaments"] },
  { label: "Huấn luyện viên", segments: ["coaches"] },
  { label: "Đánh giá sân", segments: ["court-ratings"] },
  { label: "Sân", segments: ["courts"] },
  {
    label: "Danh mục sân (tiện ích, dịch vụ, môn, khung giờ)",
    key: "court_catalog",
    segments: ["court-amenities", "court-services", "sport-categories", "court-time-slots"],
  },
  { label: "Bảng giá nâng cao", segments: ["court-price-boards", "court-pricing"] },
  { label: "Mẫu bảng giá", segments: ["court-price-templates"] },
  { label: "Lịch sử giá", segments: ["court-price-logs"] },
  { label: "Tỉnh thành", segments: ["provinces"] },
  { label: "Mã giảm giá", segments: ["court-coupons"] },
  { label: "Khuyến mãi", segments: ["court-promotions", "promotions"] },
  { label: "Gói nhiều buổi", segments: ["court-packages"] },
  { label: "Đơn mua gói", segments: ["court-package-orders"] },
  {
    label: "Báo cáo và tổng quan",
    segments: ["court-reports", "court-stats", "revenue", "today"],
  },
  {
    label: "Kho: dụng cụ",
    segments: ["warehouse-items", "warehouse-options", "warehouse-summary"],
  },
  {
    label: "Kho: đơn vị và nhóm",
    key: "warehouse_catalog",
    segments: ["warehouse-units", "warehouse-categories"],
  },
  { label: "Kho: cho thuê", segments: ["warehouse-rentals"] },
  { label: "Kho: nhập", segments: ["warehouse-stock-ins"] },
  { label: "Kho: xuất", segments: ["warehouse-stock-outs"] },
  { label: "Kho: kiểm kê", segments: ["warehouse-stock-checks"] },
  { label: "Đối soát hoa hồng", segments: ["court-settlements"] },
  { label: "Đăng ký đối tác", segments: ["partner-signups"] },
  { label: "Gói dịch vụ", segments: ["subscription-plans"] },
  { label: "Khách hàng", segments: ["customers", "customer-accounts"] },
  { label: "Khách vãng lai", segments: ["guest-customers"] },
  { label: "Hạng thành viên", segments: ["membership-tiers"] },
  { label: "Giới thiệu bạn bè", segments: ["referrals"] },
  { label: "Danh sách chờ", segments: ["waitlists"] },
  { label: "Yêu thích", segments: ["wishlists"] },
  { label: "Thông báo đặt sân", segments: ["booking-notifications"] },
  { label: "Trình độ người chơi", segments: ["player-skills"] },
  { label: "Đội nhóm", segments: ["teams"] },
  { label: "Quỹ đặt sân", segments: ["funds"] },
  { label: "Thông báo hàng loạt", segments: ["broadcasts"] },
  { label: "Thông báo ứng dụng", segments: ["app-notices"] },
  { label: "Banner", segments: ["banners"] },
  { label: "Trang ứng dụng", segments: ["app-pages"] },
  { label: "Popup", segments: ["popups"] },
  { label: "Camera", segments: ["cameras"] },
  {
    label: "Cổng đặt sân của đối tác (đơn, lịch, nhận và trả sân)",
    key: "partner_portal",
    segments: ["partner-portal"],
  },
  { label: "Cảnh báo camera", segments: ["camera-alerts"] },
  { label: "Cài đặt camera", segments: ["camera-settings"] },
  { label: "Đối tác", segments: ["partners"] },
  { label: "Ký quỹ đối tác", segments: ["partner-escrow"] },
  { label: "Yêu cầu hoàn tiền đối tác", segments: ["partner-refund-claims"] },
  { label: "Bố cục trang website", segments: ["site-layouts"] },
  { label: "Website: menu", segments: ["cms-menus"] },
  { label: "Website: trang", segments: ["cms-pages"] },
  { label: "Website: biểu mẫu", segments: ["cms-forms"] },
  { label: "Website: dữ liệu biểu mẫu", segments: ["cms-form-submissions"] },
  { label: "Website: câu hỏi thường gặp", segments: ["cms-faqs"] },
  { label: "Website: công ty", segments: ["cms-companies"] },
  { label: "Website: chân trang", segments: ["cms-footers"] },
  { label: "Bình luận", segments: ["comments"] },
  { label: "Tin nhắn khách hàng", segments: ["customer-chat"] },
  { label: "Tài khoản ngân hàng", segments: ["bank-accounts"] },
  { label: "Thư viện ảnh", segments: ["media"] },
  { label: "Nhật ký thao tác", segments: ["audit-logs"] },
  { label: "Vai trò", segments: ["roles"] },
  { label: "Nhân viên", segments: ["staff-users"] },
];

export const MODULES: PermissionModule[] = SCREENS.map((screen) => ({
  key: screen.key ?? screen.segments[0].replaceAll("-", "_"),
  label: screen.label,
  segments: screen.segments,
}));

/** Màn hình đối tác chủ sân tự quản trong khu admin (thêm mô-đun mới thì thêm vào đây và `@Kinds("admin", "partner")` ở controller) */
export const PARTNER_MODULES = [
  "partner_portal",
  "court_bookings",
  "court_refunds",
  "court_payments",
  "court_coupons",
  "court_promotions",
  "cameras",
  "court_price_boards",
  "audit_logs",
  "warehouse_items",
  "warehouse_stock_ins",
  "warehouse_stock_outs",
  "warehouse_stock_checks",
];

/** Mô-đun chỉ chủ đối tác có (nhân viên không được gán, tránh tự nâng quyền) */
export const PARTNER_OWNER_MODULES = ["roles", "staff_users"];

/**
 * Vai trò của đối tác lưu chung bảng `roles` với tên có tiền tố `p:<mã đối tác>:` (admin không đặt được tên có dấu `:`),
 * nên không cần thêm cột hay migration. Tài khoản đối tác chưa có vai trò nào là chủ đối tác (toàn quyền trong các
 * mô-đun đối tác); có vai trò là nhân viên, chỉ dùng được các mô-đun vai trò đó cho phép.
 */
export const partnerRolePrefix = (partnerId: string) => `p:${partnerId}:`;
export const isPartnerRole = (name: string) => name.startsWith("p:");
export const stripPartnerRole = (name: string) =>
  isPartnerRole(name) ? name.split(":").slice(2).join(":") : name;

/** Mô-đun được tick cho vai trò của nhân viên đối tác */
export const partnerAssignableModules = () => PARTNER_MODULES;

/** Mô-đun của một đoạn đường dẫn API */
export const moduleOfSegment = (segment: string) =>
  MODULES.find((item) => item.segments.includes(segment))?.key ?? null;

/**
 * Nhóm quyền cũ (bốn quyền gộp nhiều màn hình) và các đoạn đường dẫn của chúng. Vai trò đã lưu theo nhóm cũ được quy đổi
 * sang quyền từng màn hình khi chạy, nên không cần migration; lưu lại vai trò sẽ ghi quyền mới.
 */
const LEGACY_GROUPS: Record<string, string[]> = {
  court_booking: [
    "court-bookings",
    "court-blocks",
    "court-dashboard",
    "court-series",
    "court-payments",
    "court-refunds",
    "court-invoices",
    "court-corporate",
    "open-matches",
    "tournaments",
    "coaches",
    "court-ratings",
  ],
  court: [
    "courts",
    "court-amenities",
    "court-services",
    "sport-categories",
    "court-time-slots",
    "court-pricing",
    "court-price-logs",
    "court-price-templates",
    "court-price-boards",
    "provinces",
  ],
  court_marketing: [
    "court-coupons",
    "court-promotions",
    "promotions",
    "court-packages",
    "court-package-orders",
  ],
  court_report: ["court-reports", "court-stats", "revenue", "today"],
  warehouse: [
    "warehouse-options",
    "warehouse-summary",
    "warehouse-units",
    "warehouse-categories",
    "warehouse-items",
    "warehouse-rentals",
    "warehouse-stock-ins",
    "warehouse-stock-outs",
    "warehouse-stock-checks",
  ],
  court_settlement: ["court-settlements"],
  partner_subscription: ["partner-signups", "subscription-plans"],
  customer: [
    "customers",
    "customer-accounts",
    "membership-tiers",
    "referrals",
    "waitlists",
    "wishlists",
    "guest-customers",
    "booking-notifications",
    "player-skills",
    "teams",
    "funds",
    "broadcasts",
    "app-notices",
    "banners",
    "app-pages",
    "popups",
  ],
  camera: ["cameras", "camera-settings", "camera-alerts"],
  partner: ["partners", "partner-escrow", "partner-refund-claims"],
  cms: [
    "cms-menus",
    "cms-pages",
    "cms-forms",
    "cms-form-submissions",
    "cms-faqs",
    "cms-companies",
    "cms-footers",
    "comments",
  ],
  chat: ["customer-chat"],
  bank_account: ["bank-accounts"],
  media: ["media"],
  audit_log: ["audit-logs"],
  role: ["roles", "staff-users"],
};

const LEGACY_ACTIONS: Record<string, ActionKey[]> = {
  view_any: ["view_any", "view"],
  create: ["create"],
  update: ["update"],
  delete: ["delete", "delete_any"],
};

/** Quyền cũ (vd `view_any_court_marketing`) → các quyền mới tương ứng; quyền không phải dạng cũ trả về chính nó */
export function expandLegacyPermission(name: string): string[] {
  for (const [action, targets] of Object.entries(LEGACY_ACTIONS)) {
    const prefix = `${action}_`;
    if (!name.startsWith(prefix)) continue;
    const group = LEGACY_GROUPS[name.slice(prefix.length)];
    if (!group) continue;
    const keys = [...new Set(group.map((segment) => moduleOfSegment(segment)))].filter(
      (key): key is string => key !== null,
    );
    return keys.flatMap((key) => targets.map((target) => permissionName(target, key)));
  }
  return [name];
}

export const permissionName = (action: ActionKey, module: string) => `${action}_${module}`;

export const ALL_PERMISSIONS = MODULES.flatMap((module) =>
  ACTIONS.map((action) => permissionName(action.key, module.key)),
);

const ID_LIKE = /^(\d+|[0-9a-f]{8}-[0-9a-f-]{27}|[0-9A-HJKMNP-TV-Z]{26})$/i;

/** Quyền cần có cho request `/admin/...`: `null` nếu đường dẫn không thuộc màn hình nào (chỉ vai trò toàn quyền được vào) */
export function requiredPermission(path: string, method: string): string | null {
  const parts = path.split("/");
  const module = moduleOfSegment(parts[2] ?? "");
  if (!module) return null;
  const rest = parts.slice(3).filter(Boolean);
  const verb = method.toUpperCase();
  let action: ActionKey | null;
  if (verb === "GET" || verb === "HEAD") {
    action = rest[0] && ID_LIKE.test(rest[0]) ? "view" : "view_any";
  } else if (verb === "POST") action = "create";
  else if (verb === "PUT" || verb === "PATCH") action = "update";
  else if (verb === "DELETE") action = rest.length === 0 ? "delete_any" : "delete";
  else action = null;
  return action ? permissionName(action, module) : null;
}
