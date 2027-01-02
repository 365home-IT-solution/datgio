import type { MyPermissions } from "@/types/admin";

/**
 * Mô-đun quyền của từng mục menu, theo đoạn đầu của đường dẫn trang (`/admin/<đoạn đầu>/`). Mã là mã màn hình ở `MODULES` ở
 * `backend/src/access/permissions.ts`: backend mới là nơi chặn thật, phần này chỉ để ẩn mục menu không dùng được.
 */
const PAGE_MODULES: Record<string, string> = {
  "court-bookings": "court_bookings",
  "court-corporate": "court_corporate",
  "open-matches": "open_matches",
  coaches: "coaches",
  "player-skills": "player_skills",
  teams: "teams",
  funds: "funds",
  broadcasts: "broadcasts",
  "app-notices": "app_notices",
  banners: "banners",
  "site-layouts": "site_layouts",
  "app-pages": "app_pages",
  popups: "popups",
  cameras: "cameras",
  "camera-alerts": "camera_alerts",
  "camera-monitor": "cameras",
  "camera-settings": "camera_settings",
  tournaments: "tournaments",
  "court-refunds": "court_refunds",
  "court-series": "court_series",
  "court-payments": "court_payments",
  "court-invoices": "court_invoices",
  "court-ratings": "court_ratings",
  courts: "courts",
  "court-catalog": "court_catalog",
  "court-price-boards": "court_price_boards",
  "court-price-templates": "court_price_templates",
  "court-price-logs": "court_price_logs",
  "court-promotions": "court_promotions",
  "court-coupons": "court_coupons",
  "court-packages": "court_packages",
  "court-package-orders": "court_package_orders",
  promotions: "court_promotions",
  "court-reports": "court_reports",
  "warehouse-items": "warehouse_items",
  "warehouse-rentals": "warehouse_rentals",
  "warehouse-catalog": "warehouse_catalog",
  "warehouse-stock-ins": "warehouse_stock_ins",
  "warehouse-stock-outs": "warehouse_stock_outs",
  "warehouse-stock-checks": "warehouse_stock_checks",
  customers: "customers",
  "court-settlements": "court_settlements",
  "partner-escrow": "partner_escrow",
  "partner-refund-claims": "partner_refund_claims",
  "membership-tiers": "membership_tiers",
  referrals: "referrals",
  partners: "partners",
  "partner-signups": "partner_signups",
  "subscription-plans": "subscription_plans",
  "plan-matrix": "subscription_plans",
  "bank-accounts": "bank_accounts",
  media: "media",
  "cms-menus": "cms_menus",
  "cms-pages": "cms_pages",
  "cms-forms": "cms_forms",
  "cms-form-submissions": "cms_form_submissions",
  "cms-faqs": "cms_faqs",
  "cms-companies": "cms_companies",
  "cms-footers": "cms_footers",
  comments: "comments",
  provinces: "provinces",
  waitlists: "waitlists",
  wishlists: "wishlists",
  "guest-customers": "guest_customers",
  "booking-notifications": "booking_notifications",
  "customer-chat": "customer_chat",
  "audit-logs": "audit_logs",
  roles: "roles",
  "staff-users": "staff_users",
};

/**
 * Trang thuộc mô-đun đối tác có quyền nhưng API backend chỉ cho admin (`@Kinds("admin")`): ẩn với đối tác.
 * `promotions`: danh sách khuyến mãi toàn site gồm cả mã của đối tác khác.
 */
const ADMIN_ONLY_PAGES = new Set(["promotions"]);

/**
 * Mục menu `href` (vd `/admin/courts/`) có hiện cho tài khoản này không; trang không thuộc mô-đun nào chỉ người toàn quyền
 * thấy. `partner`: tài khoản đối tác (chủ sân hoặc nhân viên).
 */
export function canViewPage(grants: MyPermissions, href: string, partner = false): boolean {
  if (grants.full) return true;
  if (href === "/admin/") return true;
  const segment = href.split("/")[2] ?? "";
  if (partner && ADMIN_ONLY_PAGES.has(segment)) return false;
  const permissionModule = PAGE_MODULES[segment];
  return (
    permissionModule !== undefined && grants.permissions.includes(`view_any_${permissionModule}`)
  );
}
