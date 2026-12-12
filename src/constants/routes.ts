import { LEGACY_PATHS } from "@/constants/legacy-paths";
import type { ArchiveKind } from "@/types/wordpress";

const NEWS = LEGACY_PATHS.news.url;

const paged = (base: string, page = 1) => (page <= 1 ? base : `${base}page/${page}/`);

/**
 * Đường dẫn frontend. `trailingSlash: true` để khớp permalink WordPress
 * (canonical do Yoast/Rank Math sinh ra luôn kết thúc bằng "/").
 *
 * Cấu hình WordPress → Cài đặt → Đường dẫn tĩnh:
 * - Tuỳ chỉnh: /blog/%postname%/
 * - Tiền tố chuyên mục: blog/category — Tiền tố thẻ: blog/tag
 */
export const routes = {
  home: "/",
  /** Tin tức (blog SEO): URL công khai `/tin-tuc/`, thư mục route `(client)/blog/` */
  blog: `${NEWS}/`,
  blogPage: (page: number) => paged(`${NEWS}/`, page),
  post: (slug: string) => `${NEWS}/${slug}/`,
  archive: (kind: ArchiveKind, slug: string, page = 1) =>
    paged(`${NEWS}/${kind}/${encodeURIComponent(slug)}/`, page),
  /** Danh mục tổng các môn thể thao (`/san-the-thao/`) */
  sports: `${LEGACY_PATHS.sports.url}/`,
  /** Chi tiết một sân (`/san/<slug>/`) */
  court: (slug: string) => `${LEGACY_PATHS.courts.url}/${encodeURIComponent(slug)}/`,
  /** Bản đồ sân (`/ban-do/`) */
  map: `${LEGACY_PATHS.map.url}/`,
  explore: `${LEGACY_PATHS.explore.url}/`,
  favorites: `${LEGACY_PATHS.favorites.url}/`,
  /** Khu vực (SEO local): danh sách `/khu-vuc/`, từng tỉnh/thành hoặc phường/xã `/khu-vuc/<slug>/` */
  areas: `${LEGACY_PATHS.areas.url}/`,
  area: (slug: string) => `${LEGACY_PATHS.areas.url}/${encodeURIComponent(slug)}/`,
  pricing: `${LEGACY_PATHS.pricing.url}/`,
  promotions: `${LEGACY_PATHS.promotions.url}/`,
  howToBook: `${LEGACY_PATHS.howToBook.url}/`,
  about: `${LEGACY_PATHS.about.url}/`,
  contact: `${LEGACY_PATHS.contact.url}/`,
  /** Tài khoản khách: thông tin và lịch sử đặt sân */
  account: `${LEGACY_PATHS.account.url}/`,
  /** "Tìm bạn chơi": kèo ghép người chơi (chỉ khi bật FEATURE_OPEN_MATCH ở backend) */
  teams: "/teams/",
  team: (code: string) => `/teams/${code}/`,
  funds: "/funds/",
  fund: (code: string) => `/funds/${code}/`,
  fundReceipt: (code: string, id: number) => `/funds/${code}/receipt/${id}/`,
  tournaments: "/tournaments/",
  tournament: (id: number) => `/tournaments/${id}/`,
  openMatches: "/open-matches/",
  openMatchNew: (bookingId: number) => `/open-matches/new/?booking=${bookingId}`,
  openMatch: (id: number) => `/open-matches/${id}/`,
  /** Trang danh mục môn thể thao theo slug (vd /san-the-thao/bong-da/) */
  sportCategory: (slug: string) => `${LEGACY_PATHS.sports.url}/${encodeURIComponent(slug)}/`,
  preview: (id: number) => `/preview/posts/${id}/`,
  /**
   * Trang xác nhận đặt lịch (như `booking-checkout` của 365sport) sau khi chọn khung giờ ở lịch đặt sân: `slots` là các
   * khung giờ `sân:bắt-đầu:kết-thúc` cách nhau dấu phẩy (không index)
   */
  checkout: (courtSlug: string, date: string, slots: string) =>
    `/checkout/?court=${encodeURIComponent(courtSlug)}&date=${date}&slots=${slots}`,
  /** Tìm sân theo tên, địa chỉ, khu vực: `/search/?q=<từ khoá>` */
  courtSearch: (q = "") => (q ? `/search/?q=${encodeURIComponent(q)}` : "/search/"),
  /** Trang tìm chỗ ở; `slug` rỗng = mọi khu vực. Tham số xem `features/search/search-params.ts`. */
  search: (slug = "") => (slug ? `/s/${encodeURIComponent(slug)}/` : "/s/"),
  /**
   * Trang chi tiết phòng, giữ dạng đường dẫn của 365home.vn:
   * `/<loại>/<khu-vực>/<chỗ-ở>/<phòng>/`, vd `/homestay/can-tho/252-xuan-thuy-an-binh-can-tho/pixel/`.
   */
  room: (roomType: string, location: string, property: string, room: string) =>
    `/${[roomType, location, property, room].map(encodeURIComponent).join("/")}/`,
  /** Chi tiết đơn đặt phòng, cũng là trang tới sau khi thanh toán (không index) */
  booking: (id: string) => `/booking/${encodeURIComponent(id)}/`,
  /** Trang thanh toán của đơn: quét mã QR, giữ phòng 15 phút (không index) */
  bookingPayment: (id: string) => `/booking/${encodeURIComponent(id)}/payment/`,
  /** Trang đối tác tự đăng chỗ ở: URL cũ của 365home.vn, thư mục `(partner)/become-a-partner/` */
  partner: `${LEGACY_PATHS.partner.url}/`,
  /** Tra cứu trạng thái đăng ký đối tác bằng mã nhận lúc đăng ký, thư mục `become-a-partner/status/[token]/` */
  partnerSignupStatus: (token: string) => `${LEGACY_PATHS.partner.url}/status/${token}/`,
  /** Khu quản lý của đối tác (không index; đường dẫn mới nên viết tiếng Anh) */
  /** Đăng nhập khu đối tác */
  partnerLogin: "/partner-login/",
  /** Trang ghép sẵn do admin dựng (banner, sân, khuyến mãi): `/pages/<mã>/` */
  appPage: (slug: string) => `/pages/${encodeURIComponent(slug)}/`,
  /** Biểu mẫu do admin dựng ở CMS */
  cmsForm: (id: number) => `/forms/${id}/`,
  /** Chi tiết một đơn đặt sân của khách đã đăng nhập */
  accountBooking: (code: string) =>
    `${LEGACY_PATHS.account.url}/bookings/${encodeURIComponent(code)}/`,
  /** Chat hỗ trợ với quản trị (khách đã đăng nhập) */
  /** Xem đơn công khai theo mã đơn (như `/thong-tin-dat-phong/{code}` của 365sport) */
  bookingInfo: (code: string) => `${LEGACY_PATHS.bookingInfo.url}/${encodeURIComponent(code)}/`,
  paymentSuccess: "/payment/success/",
  paymentCancel: "/payment/cancel/",
  accountChat: `${LEGACY_PATHS.account.url}/chat/`,
  /** Mã giảm giá của tôi */
  accountCoupons: `${LEGACY_PATHS.account.url}/coupons/`,
  partnerToday: "/partner/today/",
  partnerCalendar: "/partner/calendar/",
  partnerBookings: "/partner/bookings/",
  partnerCourts: "/partner/courts/",
  partnerCourt: (id: number) => `/partner/courts/${id}/`,
  partnerNewBooking: "/partner/bookings/new/",
  partnerAccount: "/partner/account/",
  // Trang nghiệp vụ: giữ nguyên đường dẫn của 365home.vn hiện tại.
  /** Danh sách đơn đặt phòng của tài khoản ("Tra cứu đơn đặt phòng") */
  bookingLookup: "/ticket-booking/",
  /** Đăng nhập / đăng ký khách: URL cũ của 365home.vn, thư mục `(client)/login/` */
  login: `${LEGACY_PATHS.login.url}/`,
  admin: "/admin/",
  adminLogin: "/admin/login/",
  adminBookings: "/admin/bookings/",
  adminBookingNew: "/admin/bookings/new/",
  adminBooking: (id: string) => `/admin/bookings/${encodeURIComponent(id)}/`,
  adminRooms: "/admin/rooms/",
  adminRoomNew: "/admin/rooms/new/",
  adminRoom: (id: string) => `/admin/rooms/${encodeURIComponent(id)}/`,
  adminBranches: "/admin/branches/",
  adminBranchNew: "/admin/branches/new/",
  adminBranch: (id: number) => `/admin/branches/${id}/`,
  adminCatalog: "/admin/catalog/",
  adminCourtBookings: "/admin/court-bookings/",
  adminCourtBookingNew: "/admin/court-bookings/new/",
  adminCourtBookingCalendar: "/admin/court-bookings/calendar/",
  adminCourtRefunds: "/admin/court-refunds/",
  adminCourtSeries: "/admin/court-series/",
  adminCourtSeriesDetail: (id: number) => `/admin/court-series/${id}/`,
  adminPriceBoards: "/admin/court-price-boards/",
  adminPriceBoardNew: "/admin/court-price-boards/new/",
  adminPriceBoard: (id: number) => `/admin/court-price-boards/${id}/`,
  adminCourtPromotions: "/admin/court-promotions/",
  adminCourtPromotionNew: "/admin/court-promotions/new/",
  adminCourtPromotion: (id: number) => `/admin/court-promotions/${id}/`,
  adminCourtPayments: "/admin/court-payments/",
  adminCourtInvoices: "/admin/court-invoices/",
  adminCourtRatings: "/admin/court-ratings/",
  adminCourtPackages: "/admin/court-packages/",
  adminCourtPackageOrders: "/admin/court-package-orders/",
  adminCourtReports: "/admin/court-reports/",
  adminCourtSettlements: "/admin/court-settlements/",
  adminCourtCorporates: "/admin/court-corporate/",
  adminTeams: "/admin/teams/",
  adminTeam: (id: number) => `/admin/teams/${id}/`,
  adminAppNotices: "/admin/app-notices/",
  adminBanners: "/admin/banners/",
  adminAppPages: "/admin/app-pages/",
  adminPopups: "/admin/popups/",
  adminBroadcasts: "/admin/broadcasts/",
  adminCameras: "/admin/cameras/",
  adminCameraMonitor: "/admin/camera-monitor/",
  adminCameraAlerts: "/admin/camera-alerts/",
  adminFunds: "/admin/funds/",
  adminFund: (id: number) => `/admin/funds/${id}/`,
  adminTournaments: "/admin/tournaments/",
  adminTournamentNew: "/admin/tournaments/new/",
  adminTournament: (id: number) => `/admin/tournaments/${id}/`,
  adminCoaches: "/admin/coaches/",
  adminCoachNew: "/admin/coaches/new/",
  adminCoach: (id: number) => `/admin/coaches/${id}/`,
  adminOpenMatches: "/admin/open-matches/",
  adminPlayerSkills: "/admin/player-skills/",
  adminPlayerSkillNew: "/admin/player-skills/new/",
  adminPlayerSkill: (id: number) => `/admin/player-skills/${id}/`,
  adminOpenMatch: (id: number) => `/admin/open-matches/${id}/`,
  adminCourtCorporateNew: "/admin/court-corporate/new/",
  adminCourtCorporate: (id: number) => `/admin/court-corporate/${id}/`,
  adminAuditLogs: "/admin/audit-logs/",
  adminIntegrations: "/admin/integrations/",
  adminWarehouseItems: "/admin/warehouse-items/",
  adminWarehouseItemNew: "/admin/warehouse-items/new/",
  adminWarehouseItem: (id: number) => `/admin/warehouse-items/${id}/`,
  adminWarehouseItemQr: (id: number) => `/admin/warehouse-items/${id}/qr/`,
  adminWarehouseRentals: "/admin/warehouse-rentals/",
  adminWarehouseCatalog: "/admin/warehouse-catalog/",
  adminWarehouseStockIns: "/admin/warehouse-stock-ins/",
  adminWarehouseStockInNew: "/admin/warehouse-stock-ins/new/",
  adminWarehouseStockIn: (id: number) => `/admin/warehouse-stock-ins/${id}/`,
  adminWarehouseStockOuts: "/admin/warehouse-stock-outs/",
  adminWarehouseStockOutNew: "/admin/warehouse-stock-outs/new/",
  adminWarehouseStockOut: (id: number) => `/admin/warehouse-stock-outs/${id}/`,
  adminWarehouseStockChecks: "/admin/warehouse-stock-checks/",
  adminWarehouseStockCheckNew: "/admin/warehouse-stock-checks/new/",
  adminWarehouseStockCheck: (id: number) => `/admin/warehouse-stock-checks/${id}/`,
  adminCourtCoupons: "/admin/court-coupons/",
  adminCourtCouponNew: "/admin/court-coupons/new/",
  adminCourtCoupon: (id: number) => `/admin/court-coupons/${id}/`,
  adminPriceTemplates: "/admin/court-price-templates/",
  adminPriceTemplateNew: "/admin/court-price-templates/new/",
  adminPriceTemplate: (id: number) => `/admin/court-price-templates/${id}/`,
  adminPriceLogs: "/admin/court-price-logs/",
  adminCustomers: "/admin/customers/",
  adminMembershipTiers: "/admin/membership-tiers/",
  adminReferrals: "/admin/referrals/",
  adminPartners: "/admin/partners/",
  adminPartnerEscrow: "/admin/partner-escrow/",
  adminPartnerRefundClaims: "/admin/partner-refund-claims/",
  adminPartnerSignups: "/admin/partner-signups/",
  adminSubscriptionPlans: "/admin/subscription-plans/",
  adminPlanMatrix: "/admin/plan-matrix/",
  adminCustomer: (id: string) => `/admin/customers/${id}/`,
  adminCourtBooking: (id: number) => `/admin/court-bookings/${id}/`,
  adminCourts: "/admin/courts/",
  adminCourtNew: "/admin/courts/new/",
  adminCourt: (id: number) => `/admin/courts/${id}/`,
  adminCourtCatalog: "/admin/court-catalog/",
  adminMedia: "/admin/media/",
  adminMediaTest: "/admin/media/test/",
  adminMediaPrivate: "/admin/media/private/",
  adminSeo: "/admin/seo/",
  adminSiteTree: "/admin/site-tree/",
  adminAreas: "/admin/areas/",
  adminProvinces: "/admin/provinces/",
  adminWaitlists: "/admin/waitlists/",
  adminWishlists: "/admin/wishlists/",
  adminGuestCustomers: "/admin/guest-customers/",
  adminBookingNotifications: "/admin/booking-notifications/",
  adminComments: "/admin/comments/",
  adminPromotions: "/admin/promotions/",
  adminBankAccounts: "/admin/bank-accounts/",
  adminRoles: "/admin/roles/",
  adminStaffUsers: "/admin/staff-users/",
  adminCmsMenus: "/admin/cms-menus/",
  adminCmsCompanies: "/admin/cms-companies/",
  adminCmsFooters: "/admin/cms-footers/",
  adminCmsPages: "/admin/cms-pages/",
  adminCmsForms: "/admin/cms-forms/",
  adminCmsSubmissions: "/admin/cms-form-submissions/",
  adminCmsFaqs: "/admin/cms-faqs/",
  adminCustomerChat: "/admin/customer-chat/",
  adminForbidden: "/admin/forbidden/",
} as const;
