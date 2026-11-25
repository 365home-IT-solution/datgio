import {
  BedDouble,
  CalendarCheck,
  CalendarDays,
  Building2,
  House,
  Images,
  LayoutDashboard,
  SearchCheck,
  Shapes,
  Tags,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { routes } from "@/constants/routes";

export type AdminNavItem = { href: string; title: string; icon: LucideIcon; external?: boolean };

/** Menu chính của admin: sidebar (máy tính) và thanh dưới cùng (điện thoại). */
export const adminNav: AdminNavItem[] = [
  { href: routes.admin, title: "Tổng quan", icon: LayoutDashboard },
  { href: routes.adminCourtBookings, title: "Đặt sân", icon: CalendarDays },
  { href: routes.adminCourts, title: "Sân thể thao", icon: Trophy },
  { href: routes.adminCourtCatalog, title: "Danh mục sân", icon: Tags },
  { href: routes.adminBookings, title: "Đặt phòng", icon: CalendarCheck },
  { href: routes.adminRooms, title: "Phòng", icon: BedDouble },
  { href: routes.adminBranches, title: "Chi nhánh", icon: Building2 },
  { href: routes.adminCatalog, title: "Danh mục", icon: Shapes },
];

/** Mục phụ ở sidebar (không có trên thanh dưới cùng của điện thoại) */
export const adminNavTools: AdminNavItem[] = [
  { href: routes.adminMedia, title: "Thư viện ảnh", icon: Images },
  { href: routes.adminSeo, title: "Kiểm tra SEO", icon: SearchCheck },
  { href: routes.home, title: "Xem website", icon: House, external: true },
];

/** Trang đang mở có thuộc mục này không (Tổng quan chỉ khớp đúng `/admin/`) */
export function isAdminNavActive(href: string, pathname: string): boolean {
  const path = pathname.endsWith("/") ? pathname : `${pathname}/`;
  return href === routes.admin ? path === routes.admin : path.startsWith(href);
}
