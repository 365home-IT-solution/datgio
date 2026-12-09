/**
 * Quyền theo vai trò (như Filament Shield của 365sport): mỗi mô-đun có bốn quyền `view_any_`, `create_`, `update_`, `delete_`
 * cộng tên mô-đun. Quyền của một request admin suy ra từ đường dẫn (`/admin/<đoạn đầu>`) và phương thức HTTP, nên không phải
 * gắn từng controller.
 */
export const ACTIONS = [
  { key: "view_any", label: "Xem" },
  { key: "create", label: "Thêm" },
  { key: "update", label: "Sửa" },
  { key: "delete", label: "Xoá" },
] as const;
export type ActionKey = (typeof ACTIONS)[number]["key"];

export type PermissionModule = {
  key: string;
  label: string;
  /** Đoạn đầu của đường dẫn sau `/admin/` thuộc mô-đun này */
  segments: string[];
};

export const MODULES: PermissionModule[] = [
  {
    key: "court_booking",
    label: "Đơn đặt sân",
    segments: [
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
  },
  {
    key: "court",
    label: "Sân, bảng giá và danh mục",
    segments: [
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
  },
  {
    key: "court_marketing",
    label: "Mã giảm giá, khuyến mãi, gói nhiều buổi",
    segments: [
      "court-coupons",
      "court-promotions",
      "promotions",
      "court-packages",
      "court-package-orders",
    ],
  },
  { key: "court_report", label: "Báo cáo sân", segments: ["court-reports", "court-stats"] },
  {
    key: "warehouse",
    label: "Kho dụng cụ",
    segments: [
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
  },
  { key: "court_settlement", label: "Đối soát hoa hồng", segments: ["court-settlements"] },
  {
    key: "partner_subscription",
    label: "Đối tác và gói dịch vụ",
    segments: ["partner-signups", "subscription-plans"],
  },
  {
    key: "room",
    label: "Phòng, chi nhánh và đơn phòng",
    segments: [
      "rooms",
      "room-types",
      "amenities",
      "branches",
      "services",
      "orders",
      "revenue",
      "today",
    ],
  },
  {
    key: "customer",
    label: "Khách hàng",
    segments: [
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
  },
  {
    key: "camera",
    label: "Camera an ninh",
    segments: ["cameras", "camera-settings", "camera-alerts"],
  },
  {
    key: "partner",
    label: "Đối tác",
    segments: ["partners", "partner-profiles", "partner-escrow", "partner-refund-claims"],
  },
  {
    key: "cms",
    label: "Nội dung website",
    segments: [
      "cms-menus",
      "cms-pages",
      "cms-forms",
      "cms-form-submissions",
      "cms-faqs",
      "cms-companies",
      "cms-footers",
      "comments",
    ],
  },
  { key: "chat", label: "Tin nhắn khách hàng", segments: ["customer-chat"] },
  { key: "bank_account", label: "Tài khoản ngân hàng", segments: ["bank-accounts"] },
  { key: "media", label: "Thư viện ảnh", segments: ["media"] },
  { key: "audit_log", label: "Nhật ký thao tác", segments: ["audit-logs"] },
  { key: "role", label: "Vai trò và nhân viên", segments: ["roles", "staff-users"] },
];

export const permissionName = (action: ActionKey, module: string) => `${action}_${module}`;

export const ALL_PERMISSIONS = MODULES.flatMap((module) =>
  ACTIONS.map((action) => permissionName(action.key, module.key)),
);

const ACTION_BY_METHOD: Record<string, ActionKey> = {
  GET: "view_any",
  HEAD: "view_any",
  POST: "create",
  PUT: "update",
  PATCH: "update",
  DELETE: "delete",
};

/** Quyền cần có cho request `/admin/...`: `null` nếu đường dẫn không thuộc mô-đun nào (chỉ vai trò toàn quyền được vào) */
export function requiredPermission(path: string, method: string): string | null {
  const segment = path.split("/")[2];
  const action = ACTION_BY_METHOD[method.toUpperCase()];
  const module = MODULES.find((item) => item.segments.includes(segment ?? ""));
  return module && action ? permissionName(action, module.key) : null;
}
