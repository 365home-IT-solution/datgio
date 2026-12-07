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
  Table2,
  BellRing,
  Heart,
  Hourglass,
  Map,
  UserRound,
  PanelBottom,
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
  Briefcase,
  Settings2,
  Smartphone,
  ArrowRightLeft,
  MonitorPlay,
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
    title: "Quản lý",
    icon: Briefcase,
    defaultOpen: true,
    items: [
      {
        title: "Đặt sân và đơn hàng",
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
          { href: routes.adminCourtSeries, title: "Đặt định kỳ", icon: Repeat },
          {
            href: routes.adminCourtRefunds,
            title: "Hoàn tiền",
            icon: HandCoins,
            mobileTitle: "Hoàn tiền",
          },
          { href: routes.adminCourtPayments, title: "Giao dịch", icon: Receipt },
          { href: routes.adminCourtInvoices, title: "Hoá đơn VAT", icon: FileText },
          { href: routes.adminCourtPackageOrders, title: "Đơn mua gói", icon: Receipt },
          { href: routes.adminCourtReports, title: "Báo cáo", icon: ChartColumn },
        ],
      },
      {
        title: "Sân và chi nhánh",
        heading: true,
        items: [
          { href: routes.adminCourts, title: "Danh sách sân", icon: Trophy, mobileTitle: "Sân" },
          { href: routes.adminCourtCatalog, title: "Môn, tiện ích, dịch vụ", icon: Tags },
        ],
      },
      {
        title: "Giá và khuyến mãi",
        heading: true,
        items: [
          { href: routes.adminPriceBoards, title: "Bảng giá nâng cao", icon: BadgePercent },
          { href: routes.adminPriceTemplates, title: "Mẫu giá", icon: LayoutTemplate },
          { href: routes.adminPriceLogs, title: "Nhật ký đổi giá", icon: History },
          { href: routes.adminCourtPromotions, title: "Khuyến mãi", icon: Percent },
          { href: routes.adminCourtCoupons, title: "Mã giảm giá", icon: Ticket },
          { href: routes.adminCourtPackages, title: "Gói nhiều buổi", icon: Layers },
        ],
      },
      {
        title: "Thi đấu và cộng đồng",
        heading: true,
        items: [
          { href: routes.adminTournaments, title: "Giải đấu", icon: Trophy },
          { href: routes.adminTeams, title: "Đội nhóm", icon: UsersRound },
          { href: routes.adminFunds, title: "Quỹ nhóm", icon: PiggyBank },
          { href: routes.adminOpenMatches, title: "Tìm bạn chơi", icon: UserPlus },
          { href: routes.adminCoaches, title: "Huấn luyện viên", icon: GraduationCap },
        ],
      },
      {
        title: "Kho và dụng cụ",
        heading: true,
        items: [
          { href: routes.adminWarehouseItems, title: "Vật tư", icon: Boxes },
          { href: routes.adminWarehouseStockIns, title: "Phiếu nhập", icon: PackagePlus },
          { href: routes.adminWarehouseStockOuts, title: "Phiếu xuất", icon: PackageMinus },
          { href: routes.adminWarehouseStockChecks, title: "Kiểm kê", icon: ClipboardCheck },
          { href: routes.adminWarehouseRentals, title: "Thuê dụng cụ", icon: ArrowRightLeft },
          { href: routes.adminWarehouseCatalog, title: "Đơn vị và nhóm", icon: Ruler },
        ],
      },
      {
        title: "Camera an ninh",
        heading: true,
        items: [
          { href: routes.adminCameraMonitor, title: "Xem camera", icon: MonitorPlay },
          { href: routes.adminCameras, title: "Camera", icon: Video },
          { href: routes.adminCameraAlerts, title: "Cảnh báo camera", icon: ShieldAlert },
        ],
      },
      {
        title: "Đối tác và gói dịch vụ",
        heading: true,
        items: [
          { href: routes.adminPartners, title: "Hồ sơ đối tác", icon: Store },
          { href: routes.adminPartnerSignups, title: "Đăng ký đối tác", icon: Handshake },
          { href: routes.adminSubscriptionPlans, title: "Gói dịch vụ", icon: BadgeCheck },
          { href: routes.adminPlanMatrix, title: "Tính năng theo gói", icon: Table2 },
          { href: routes.adminCourtSettlements, title: "Đối soát hoa hồng", icon: Scale },
          { href: routes.adminPartnerEscrow, title: "Ký quỹ đối tác", icon: Landmark },
          { href: routes.adminPartnerRefundClaims, title: "Yêu cầu hoàn", icon: Undo2 },
        ],
      },
    ],
  },
  {
    title: "Cấu hình web",
    icon: Settings2,
    items: [
      {
        title: "Cấu hình chung",
        heading: true,
        items: [
          { href: routes.adminSiteTree, title: "Cấu trúc website", icon: Network },
          { href: routes.adminAreas, title: "Khu vực", icon: MapPinned },
          { href: routes.adminProvinces, title: "Tỉnh thành", icon: Map },
        ],
      },
      {
        title: "Thanh toán và tích hợp",
        heading: true,
        items: [
          { href: routes.adminBankAccounts, title: "Tài khoản ngân hàng", icon: Landmark },
          { href: routes.adminIntegrations, title: "Cài đặt", icon: Plug },
        ],
      },
      {
        title: "Giao diện website",
        heading: true,
        items: [
          { href: routes.adminCmsMenus, title: "Menu", icon: Menu },
          { href: routes.adminCmsFooters, title: "Chân trang", icon: PanelBottom },
          { href: routes.adminComments, title: "Bình luận", icon: MessagesSquare },
          { href: routes.adminCmsCompanies, title: "Thông tin công ty", icon: Building2 },
          { href: routes.adminCmsPages, title: "Trang tĩnh", icon: FileStack },
          { href: routes.adminMedia, title: "Thư viện ảnh", icon: Images },
        ],
      },
      {
        title: "Nội dung website",
        heading: true,
        items: [
          { href: routes.adminCmsFaqs, title: "Hỏi đáp", icon: CircleHelp },
          { href: routes.adminSeo, title: "Kiểm tra SEO", icon: SearchCheck },
        ],
      },
      {
        title: "Biểu mẫu và phản hồi",
        heading: true,
        items: [
          { href: routes.adminCmsForms, title: "Biểu mẫu", icon: ClipboardList },
          { href: routes.adminCmsSubmissions, title: "Lượt gửi biểu mẫu", icon: Inbox },
          { href: routes.adminCourtRatings, title: "Đánh giá", icon: Star },
        ],
      },
    ],
  },
  {
    title: "Phân quyền",
    icon: ShieldCheck,
    items: [
      {
        title: "Khách hàng",
        heading: true,
        items: [
          { href: routes.adminCustomers, title: "Khách hàng", icon: Users },
          { href: routes.adminCustomerChat, title: "Tin nhắn khách", icon: MessagesSquare },
          { href: routes.adminCourtCorporates, title: "Khách doanh nghiệp", icon: Building2 },
          { href: routes.adminMembershipTiers, title: "Hạng thành viên", icon: Medal },
          { href: routes.adminReferrals, title: "Giới thiệu bạn bè", icon: Gift },
          { href: routes.adminWaitlists, title: "Danh sách chờ giờ", icon: Hourglass },
          { href: routes.adminWishlists, title: "Sân yêu thích", icon: Heart },
          { href: routes.adminGuestCustomers, title: "Khách vãng lai", icon: UserRound },
          { href: routes.adminBookingNotifications, title: "Thông báo đặt sân", icon: BellRing },
          { href: routes.adminPlayerSkills, title: "Trình độ người chơi", icon: Gauge },
        ],
      },
      {
        title: "Tài khoản và vai trò",
        heading: true,
        items: [
          { href: routes.adminStaffUsers, title: "Nhân viên", icon: UserCog },
          { href: routes.adminRoles, title: "Vai trò và quyền", icon: ShieldCheck },
        ],
      },
      {
        title: "Nhật ký",
        heading: true,
        items: [{ href: routes.adminAuditLogs, title: "Nhật ký thao tác", icon: ScrollText }],
      },
    ],
  },
  {
    title: "Quản lý API",
    icon: Smartphone,
    items: [
      {
        title: "Nội dung ứng dụng",
        heading: true,
        items: [
          { href: routes.adminAppPages, title: "Trang app", icon: LayoutPanelTop },
          { href: routes.adminBanners, title: "Banner", icon: GalleryHorizontal },
          { href: routes.adminPopups, title: "Popup chào", icon: PanelTop },
          { href: routes.adminAppNotices, title: "Thông báo vào app", icon: Newspaper },
        ],
      },
      {
        title: "Thông báo",
        heading: true,
        items: [{ href: routes.adminBroadcasts, title: "Thông báo hàng loạt", icon: Megaphone }],
      },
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
      { href: routes.adminPromotions, title: "Khuyến mãi chỗ ở", icon: BadgePercent },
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
