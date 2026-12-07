import type { MyPermissions } from "@/types/admin";

/**
 * Mô-đun quyền của từng mục menu, theo đoạn đầu của đường dẫn trang (`/admin/<đoạn đầu>/`). Phải khớp với `MODULES` ở
 * `backend/src/access/permissions.ts`: backend mới là nơi chặn thật, phần này chỉ để ẩn mục menu không dùng được.
 */
const PAGE_MODULES: Record<string, string> = {
  "court-bookings": "court_booking",
  "court-corporate": "court_booking",
  "open-matches": "court_booking",
  coaches: "court_booking",
  "player-skills": "customer",
  teams: "customer",
  funds: "customer",
  broadcasts: "customer",
  "app-notices": "customer",
  banners: "customer",
  "app-pages": "customer",
  popups: "customer",
  cameras: "camera",
  "camera-alerts": "camera",
  "camera-monitor": "camera",
  "camera-settings": "camera",
  tournaments: "court_booking",
  "court-refunds": "court_booking",
  "court-series": "court_booking",
  "court-payments": "court_booking",
  "court-invoices": "court_booking",
  "court-ratings": "court_booking",
  courts: "court",
  "court-catalog": "court",
  "court-price-boards": "court",
  "court-price-templates": "court",
  "court-price-logs": "court",
  "court-promotions": "court_marketing",
  "court-coupons": "court_marketing",
  "court-packages": "court_marketing",
  "court-package-orders": "court_marketing",
  promotions: "court_marketing",
  "court-reports": "court_report",
  "warehouse-items": "warehouse",
  "warehouse-rentals": "warehouse",
  "warehouse-catalog": "warehouse",
  "warehouse-stock-ins": "warehouse",
  "warehouse-stock-outs": "warehouse",
  "warehouse-stock-checks": "warehouse",
  bookings: "room",
  rooms: "room",
  branches: "room",
  catalog: "room",
  customers: "customer",
  "court-settlements": "court_settlement",
  "partner-escrow": "partner",
  "partner-refund-claims": "partner",
  "membership-tiers": "customer",
  referrals: "customer",
  partners: "partner",
  "partner-signups": "partner_subscription",
  "subscription-plans": "partner_subscription",
  "plan-matrix": "partner_subscription",
  "bank-accounts": "bank_account",
  media: "media",
  "cms-menus": "cms",
  "cms-pages": "cms",
  "cms-forms": "cms",
  "cms-form-submissions": "cms",
  "cms-faqs": "cms",
  "cms-companies": "cms",
  "cms-footers": "cms",
  comments: "cms",
  provinces: "court",
  waitlists: "customer",
  wishlists: "customer",
  "guest-customers": "customer",
  "booking-notifications": "customer",
  "customer-chat": "chat",
  "audit-logs": "audit_log",
  roles: "role",
  "staff-users": "role",
};

/** Mục menu `href` (vd `/admin/courts/`) có hiện cho tài khoản này không; trang không thuộc mô-đun nào chỉ người toàn quyền thấy */
export function canViewPage(grants: MyPermissions, href: string): boolean {
  if (grants.full) return true;
  if (href === "/admin/") return true;
  const permissionModule = PAGE_MODULES[href.split("/")[2] ?? ""];
  return (
    permissionModule !== undefined && grants.permissions.includes(`view_any_${permissionModule}`)
  );
}
