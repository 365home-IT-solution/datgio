import {
  ClipboardCheck,
  Gauge,
  GraduationCap,
  PiggyBank,
  Megaphone,
  Newspaper,
  ShieldAlert,
  Video,
  UsersRound,
  Gift,
  PackageMinus,
  PackagePlus,
  Boxes,
  Ruler,
  Star,
  Medal,
  Scale,
  BadgePercent,
  History,
  LayoutTemplate,
  BedDouble,
  Building2,
  Store,
  CalendarCheck,
  CalendarDays,
  HandCoins,
  House,
  Images,
  LayoutDashboard,
  MapPinned,
  ChartColumn,
  Network,
  Percent,
  ListChecks,
  SearchCheck,
  Shapes,
  Tags,
  Ticket,
  Undo2,
  Trophy,
  Landmark,
  BadgeCheck,
  FileText,
  Handshake,
  Receipt,
  Layers,
  Repeat,
  GalleryHorizontal,
  LayoutPanelTop,
  PanelTop,
  Plug,
  ScrollText,
  ShieldCheck,
  UserCog,
  UserPlus,
  Users,
  Menu,
  FileStack,
  ClipboardList,
  Inbox,
  CircleHelp,
  MessagesSquare,
  type LucideIcon,
} from "lucide-react";
import { routes } from "@/constants/routes";
import { canViewPage } from "@/features/admin/permissions";
import type { MyPermissions } from "@/types/admin";

/** Một liên kết trong menu admin */
export type AdminNavLeaf = {
  href: string;
  title: string;
  icon?: LucideIcon;
  external?: boolean;
  /** Tên ngắn khi hiện ở thanh dưới cùng của điện thoại; có tên này thì mục được đưa lên thanh dưới */
  mobileTitle?: string;
};

/** Nhóm thu gọn được; `items` có thể chứa nhóm con (nhiều tầng) */
export type AdminNavGroup = {
  title: string;
  icon?: LucideIcon;
  items: AdminNavNode[];
  /** Mở sẵn khi chưa có mục nào đang được chọn trong nhóm */
  defaultOpen?: boolean;
  /** Tiêu đề nhóm nhỏ, các mục luôn hiện (không thu gọn) */
  heading?: boolean;
};

export type AdminNavNode = AdminNavLeaf | AdminNavGroup;

export const isNavGroup = (node: AdminNavNode): node is AdminNavGroup => "items" in node;

/**
 * Menu chính của admin (sidebar máy tính). Gom theo nghiệp vụ và thu gọn được để không quá nhiều mục:
 * mục đang mở tự bung nhóm chứa nó, các nhóm còn lại thu gọn.
 */
export const adminNavTree: AdminNavNode[] = [
  { href: routes.admin, title: "Tổng quan", icon: LayoutDashboard, mobileTitle: "Tổng quan" },
  {
    title: "Đặt sân",
    heading: true,
    items: [
      {
        href: routes.adminCourtBookings,
        title: "Đơn đặt sân",
        icon: ListChecks,
        mobileTitle: "Đặt sân",
      },
      {
        href: routes.adminCourtBookingCalendar,
        title: "Lịch sân",
        icon: CalendarDays,
        mobileTitle: "Lịch sân",
      },
      {
        href: routes.adminCourtRefunds,
        title: "Hoàn tiền",
        icon: HandCoins,
        mobileTitle: "Hoàn tiền",
      },
      { href: routes.adminCourtSeries, title: "Đặt định kỳ", icon: Repeat },
      { href: routes.adminCustomers, title: "Khách hàng", icon: Users },
      { href: routes.adminCustomerChat, title: "Tin nhắn khách", icon: MessagesSquare },
      { href: routes.adminCourtCorporates, title: "Khách doanh nghiệp", icon: Building2 },
      { href: routes.adminCoaches, title: "Huấn luyện viên", icon: GraduationCap },
      { href: routes.adminOpenMatches, title: "Tìm bạn chơi", icon: UserPlus },
      { href: routes.adminTeams, title: "Đội nhóm", icon: UsersRound },
      { href: routes.adminFunds, title: "Quỹ nhóm", icon: PiggyBank },
      { href: routes.adminBroadcasts, title: "Thông báo hàng loạt", icon: Megaphone },
      { href: routes.adminAppNotices, title: "Thông báo vào app", icon: Newspaper },
      { href: routes.adminAppPages, title: "Trang app", icon: LayoutPanelTop },
      { href: routes.adminBanners, title: "Banner", icon: GalleryHorizontal },
      { href: routes.adminPopups, title: "Popup chào", icon: PanelTop },
      { href: routes.adminCameras, title: "Camera an ninh", icon: Video },
      { href: routes.adminCameraAlerts, title: "Cảnh báo camera", icon: ShieldAlert },
      { href: routes.adminTournaments, title: "Giải đấu", icon: Trophy },
      { href: routes.adminPlayerSkills, title: "Trình độ người chơi", icon: Gauge },
      { href: routes.adminMembershipTiers, title: "Hạng thành viên", icon: Medal },
      { href: routes.adminReferrals, title: "Giới thiệu bạn bè", icon: Gift },
      { href: routes.adminCourtPayments, title: "Giao dịch", icon: Receipt },
      { href: routes.adminCourtPackages, title: "Gói nhiều buổi", icon: Layers },
      { href: routes.adminCourtPackageOrders, title: "Đơn mua gói", icon: Receipt },
      { href: routes.adminCourtInvoices, title: "Hoá đơn VAT", icon: FileText },
      { href: routes.adminCourtRatings, title: "Đánh giá", icon: Star },
      { href: routes.adminCourtReports, title: "Báo cáo", icon: ChartColumn },
      { href: routes.adminCourtSettlements, title: "Đối soát hoa hồng", icon: Scale },
      { href: routes.adminPartners, title: "Hồ sơ đối tác", icon: Store },
      { href: routes.adminPartnerEscrow, title: "Ký quỹ đối tác", icon: Landmark },
      { href: routes.adminPartnerRefundClaims, title: "Yêu cầu hoàn", icon: Undo2 },
      { href: routes.adminPartnerSignups, title: "Đăng ký đối tác", icon: Handshake },
      { href: routes.adminSubscriptionPlans, title: "Gói dịch vụ", icon: BadgeCheck },
      { href: routes.adminAuditLogs, title: "Nhật ký thao tác", icon: ScrollText },
      { href: routes.adminIntegrations, title: "Cài đặt tích hợp", icon: Plug },
    ],
  },
  {
    title: "Sân và danh mục",
    heading: true,
    items: [
      { href: routes.adminCourts, title: "Danh sách sân", icon: Trophy, mobileTitle: "Sân" },
      { href: routes.adminCourtCatalog, title: "Môn, tiện ích, dịch vụ", icon: Tags },
      { href: routes.adminPriceBoards, title: "Bảng giá nâng cao", icon: BadgePercent },
      { href: routes.adminPriceTemplates, title: "Mẫu giá", icon: LayoutTemplate },
      { href: routes.adminPriceLogs, title: "Nhật ký đổi giá", icon: History },
      { href: routes.adminCourtPromotions, title: "Khuyến mãi", icon: Percent },
      { href: routes.adminCourtCoupons, title: "Mã giảm giá", icon: Ticket },
    ],
  },
  {
    title: "Kho dụng cụ",
    heading: true,
    items: [
      { href: routes.adminWarehouseItems, title: "Vật tư", icon: Boxes },
      { href: routes.adminWarehouseStockIns, title: "Phiếu nhập", icon: PackagePlus },
      { href: routes.adminWarehouseStockOuts, title: "Phiếu xuất", icon: PackageMinus },
      { href: routes.adminWarehouseStockChecks, title: "Kiểm kê", icon: ClipboardCheck },
      { href: routes.adminWarehouseCatalog, title: "Đơn vị và nhóm", icon: Ruler },
    ],
  },
  {
    title: "Nội dung website",
    heading: true,
    items: [
      { href: routes.adminSiteTree, title: "Cấu trúc website", icon: Network },
      { href: routes.adminCmsMenus, title: "Menu", icon: Menu },
      { href: routes.adminCmsPages, title: "Trang tĩnh", icon: FileStack },
      { href: routes.adminCmsForms, title: "Biểu mẫu", icon: ClipboardList },
      { href: routes.adminCmsSubmissions, title: "Lượt gửi biểu mẫu", icon: Inbox },
      { href: routes.adminCmsFaqs, title: "Hỏi đáp", icon: CircleHelp },
      { href: routes.adminAreas, title: "Khu vực", icon: MapPinned },
      { href: routes.adminPromotions, title: "Khuyến mãi", icon: BadgePercent },
      { href: routes.adminBankAccounts, title: "Tài khoản ngân hàng", icon: Landmark },
    ],
  },
  {
    title: "Hệ thống",
    heading: true,
    items: [
      { href: routes.adminMedia, title: "Thư viện ảnh", icon: Images },
      { href: routes.adminSeo, title: "Kiểm tra SEO", icon: SearchCheck },
      { href: routes.adminRoles, title: "Vai trò và quyền", icon: ShieldCheck },
      { href: routes.adminStaffUsers, title: "Nhân viên", icon: UserCog },
    ],
  },
  {
    title: "Chỗ ở (cũ)",
    icon: BedDouble,
    items: [
      { href: routes.adminBookings, title: "Đặt phòng", icon: CalendarCheck },
      { href: routes.adminRooms, title: "Phòng", icon: BedDouble },
      { href: routes.adminBranches, title: "Chi nhánh", icon: Building2 },
      { href: routes.adminCatalog, title: "Danh mục", icon: Shapes },
    ],
  },
  { href: routes.home, title: "Xem website", icon: House, external: true },
];

/** Mọi liên kết của menu, theo thứ tự hiện */
export function flattenNav(nodes: AdminNavNode[] = adminNavTree): AdminNavLeaf[] {
  return nodes.flatMap((node) => (isNavGroup(node) ? flattenNav(node.items) : [node]));
}

/** Chỉ giữ các mục tài khoản này được xem; nhóm hết mục thì bỏ. Liên kết ngoài (Xem website) luôn giữ */
export function filterNav(nodes: AdminNavNode[], grants: MyPermissions): AdminNavNode[] {
  return nodes.flatMap((node): AdminNavNode[] => {
    if (isNavGroup(node)) {
      const items = filterNav(node.items, grants);
      return items.length > 0 ? [{ ...node, items }] : [];
    }
    return node.external || canViewPage(grants, node.href) ? [node] : [];
  });
}

/** Các mục hiện ở thanh dưới cùng của điện thoại (những mục có `mobileTitle`) */
export const adminMobileNav: AdminNavLeaf[] = flattenNav().filter((leaf) => leaf.mobileTitle);

/**
 * Liên kết đang mở: trong các liên kết nội bộ khớp đầu đường dẫn thì lấy cái dài nhất (vd `/admin/court-bookings/calendar/`
 * thắng `/admin/court-bookings/`); Tổng quan chỉ khớp đúng `/admin/`.
 */
export function activeNavHref(pathname: string): string | null {
  const path = pathname.endsWith("/") ? pathname : `${pathname}/`;
  let best: string | null = null;
  for (const leaf of flattenNav()) {
    if (leaf.external) continue;
    const match = leaf.href === routes.admin ? path === routes.admin : path.startsWith(leaf.href);
    if (match && (best === null || leaf.href.length > best.length)) best = leaf.href;
  }
  return best;
}

/** Nhóm có chứa liên kết `href` ở bất kỳ tầng nào không */
export const groupContains = (group: AdminNavGroup, href: string | null): boolean =>
  href !== null &&
  group.items.some((node) => (isNavGroup(node) ? groupContains(node, href) : node.href === href));
