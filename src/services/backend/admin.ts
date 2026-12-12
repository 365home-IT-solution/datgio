import "server-only";
import type {
  StaffScope,
  WarehouseRentalList,
  BoardGrid,
  BoardOverview,
  BoardPricing,
  BoardQuick,
  BoardStats,
  ChatConversationList,
  ChatMessage,
  ChatThread,
  AdminPromotion,
  AdminRole,
  CourtPackageOrder,
  CourtPackageOrderList,
  MyPermissions,
  PermissionCatalog,
  StaffUser,
  TimeSlotOption,
  BankAccount,
  BankAccountInput,
  Amenity,
  AmenityInput,
  Branch,
  BranchInput,
  Court,
  CourtAmenity,
  CourtAmenityInput,
  CourtBooking,
  CourtBookingInput,
  CourtBookingList,
  CourtBookingStatus,
  CourtCalendar,
  CourtRefundList,
  CourtBlockCreated,
  CourtBlockInput,
  CourtBlockList,
  CourtRescheduleResult,
  CourtSeries,
  CourtSeriesCancelResult,
  CourtSeriesInput,
  CourtSeriesList,
  CourtSeriesPlan,
  CourtBookingExtra,
  PriceBoard,
  PriceBoardInput,
  PriceBoardList,
  PriceBoardPreset,
  PriceBoardPreview,
  PriceLogList,
  PriceLogSource,
  CourtCoupon,
  AuditLogList,
  CourtBookingTransfer,
  CourtPaymentList,
  CourtInvoiceList,
  CourtRating,
  CourtRatingList,
  CourtInvoiceRequest,
  CourtCustomerPackage,
  CourtCustomerPackageList,
  CourtPackagePlan,
  CourtPackagePlanInput,
  CourtStats,
  CourtCouponInput,
  CourtPromotion,
  CourtPromotionInput,
  PriceTemplate,
  PriceTemplateInput,
  CourtBookingService,
  CourtPricePreview,
  CourtBookingWeather,
  AdminCustomerDetail,
  CourtSettlement,
  AppBanner,
  AppPage,
  AppPageList,
  AppPageOptions,
  AppBannerList,
  AppPopup,
  IntegrationGroup,
  EscrowDetail,
  EscrowOverview,
  PartnerContract,
  RefundClaim,
  RefundClaimList,
  PartnerPasswordReset,
  PartnerCreated,
  PartnerProfile,
  PartnerProfileList,
  PartnerUser,
  PartnerSignupApproved,
  PartnerSignupList,
  SubscriptionPayment,
  SubscriptionPaymentList,
  PlanMatrix,
  SubscriptionPlan,
  CourtSettlementList,
  PartnerCommissionRate,
  CustomerLoyalty,
  CourtBookingPayosLink,
  MembershipTier,
  ReferralList,
  ReferralSettings,
  AdminCustomerList,
  Partner,
  CourtInput,
  CourtList,
  CourtService,
  CourtServiceInput,
  SportCategory,
  SportCategoryInput,
  Room,
  RoomInput,
  RoomList,
  RevenueOverview,
  CustomerHit,
  OrderDetail,
  OrderInput,
  OrderPatch,
  RoomCalendar,
  ServiceOption,
  OrderList,
  RoomStats,
  TodayOverview,
  RoomType,
  RoomTypeInput,
  MediaBulkResult,
  MediaFolder,
  MediaFolderBulkResult,
  MediaFilter,
  MediaImage,
  MediaPage,
  MediaUsage,
  MediaVariantKey,
  MediaVariantResult,
} from "@/types/admin";
import type { RevenueRangeKey } from "@/features/admin/revenue-range";
import type { PublicArea } from "./catalog";
import { backendFetch } from "./client";

export type RoomQuery = {
  q?: string;
  branchId?: number;
  status?: "active" | "hidden";
  page?: number;
  limit?: number;
};

export type CourtQuery = {
  q?: string;
  categoryId?: number;
  /** Mã đối tác, hoặc `none` = sân chưa gán đối tác */
  partnerId?: string;
  status?: "active" | "hidden";
  page?: number;
  limit?: number;
};

export type CourtBookingQuery = {
  q?: string;
  status?: CourtBookingStatus;
  courtId?: number;
  /** YYYY-MM-DD */
  date?: string;
  /** Khoảng ngày chơi, YYYY-MM-DD */
  from?: string;
  to?: string;
  /** Chỉ đơn có yêu cầu huỷ đang chờ duyệt */
  cancelRequest?: "pending";
  /** Phương thức của khoản đã thu */
  method?: "cash" | "bank_transfer" | "payos";
  hasServices?: "1";
  /** Số khung giờ: 1, 2, hoặc `3` là từ 3 trở lên */
  slots?: "1" | "2" | "3";
  /** Trạng thái thanh toán */
  payment?: "unpaid" | "partial" | "paid" | "refund";
  /** Khoảng ngày tạo đơn, YYYY-MM-DD */
  createdFrom?: string;
  createdTo?: string;
  page?: number;
  limit?: number;
};

export type MediaQuery = {
  q?: string;
  folder?: string;
  /** Chỉ ảnh nằm ngay trong `folder`, không gồm thư mục con */
  direct?: boolean;
  status?: MediaFilter;
  page?: number;
  limit?: number;
};

export type MediaMetaInput = {
  altText: string | null;
  title: string | null;
  caption: string | null;
};

const query = (params: Record<string, string | number | undefined>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
};

/**
 * API quản trị phòng của backend (`backend/src/rooms/rooms.controller.ts`), chỉ tài khoản admin.
 * Mỗi hàm nhận access token lấy từ `getBackendAccessToken()`.
 */
export const adminApi = {
  roomTypes: (token: string) =>
    backendFetch<RoomType[]>("/admin/room-types", { method: "GET", accessToken: token }),
  createRoomType: (token: string, body: RoomTypeInput) =>
    backendFetch<RoomType>("/admin/room-types", { body, accessToken: token }),
  updateRoomType: (token: string, id: number, body: Partial<RoomTypeInput>) =>
    backendFetch<RoomType>(`/admin/room-types/${id}`, {
      method: "PATCH",
      body,
      accessToken: token,
    }),

  amenities: (token: string) =>
    backendFetch<Amenity[]>("/admin/amenities", { method: "GET", accessToken: token }),
  createAmenity: (token: string, body: AmenityInput) =>
    backendFetch<Amenity>("/admin/amenities", { body, accessToken: token }),
  updateAmenity: (token: string, id: number, body: Partial<AmenityInput>) =>
    backendFetch<Amenity>(`/admin/amenities/${id}`, {
      method: "PATCH",
      body,
      accessToken: token,
    }),

  /* Sân thể thao (`backend/src/courts/courts.controller.ts`) */
  sportCategories: (token: string) =>
    backendFetch<SportCategory[]>("/admin/sport-categories", {
      method: "GET",
      accessToken: token,
    }),
  createSportCategory: (token: string, body: SportCategoryInput) =>
    backendFetch<SportCategory>("/admin/sport-categories", { body, accessToken: token }),
  updateSportCategory: (token: string, id: number, body: Partial<SportCategoryInput>) =>
    backendFetch<SportCategory>(`/admin/sport-categories/${id}`, {
      method: "PATCH",
      body,
      accessToken: token,
    }),

  courtAmenities: (token: string) =>
    backendFetch<CourtAmenity[]>("/admin/court-amenities", {
      method: "GET",
      accessToken: token,
    }),
  createCourtAmenity: (token: string, body: CourtAmenityInput) =>
    backendFetch<CourtAmenity>("/admin/court-amenities", { body, accessToken: token }),
  updateCourtAmenity: (token: string, id: number, body: Partial<CourtAmenityInput>) =>
    backendFetch<CourtAmenity>(`/admin/court-amenities/${id}`, {
      method: "PATCH",
      body,
      accessToken: token,
    }),

  courtServices: (token: string) =>
    backendFetch<CourtService[]>("/admin/court-services", {
      method: "GET",
      accessToken: token,
    }),
  createCourtService: (token: string, body: CourtServiceInput) =>
    backendFetch<CourtService>("/admin/court-services", { body, accessToken: token }),
  updateCourtService: (token: string, id: number, body: Partial<CourtServiceInput>) =>
    backendFetch<CourtService>(`/admin/court-services/${id}`, {
      method: "PATCH",
      body,
      accessToken: token,
    }),

  courts: (token: string, params: CourtQuery = {}) =>
    backendFetch<CourtList>(`/admin/courts${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  court: (token: string, id: number) =>
    backendFetch<Court>(`/admin/courts/${id}`, { method: "GET", accessToken: token }),
  createCourt: (token: string, body: CourtInput) =>
    backendFetch<Court>("/admin/courts", { body, accessToken: token }),
  updateCourt: (token: string, id: number, body: Partial<CourtInput>) =>
    backendFetch<Court>(`/admin/courts/${id}`, { method: "PATCH", body, accessToken: token }),
  deleteCourt: (token: string, id: number) =>
    backendFetch<{ id: number }>(`/admin/courts/${id}`, {
      method: "DELETE",
      accessToken: token,
    }),

  branches: (token: string) =>
    backendFetch<Branch[]>("/admin/branches", { method: "GET", accessToken: token }),
  branch: (token: string, id: number) =>
    backendFetch<Branch>(`/admin/branches/${id}`, { method: "GET", accessToken: token }),
  createBranch: (token: string, body: BranchInput) =>
    backendFetch<Branch>("/admin/branches", { body, accessToken: token }),
  updateBranch: (token: string, id: number, body: Partial<BranchInput>) =>
    backendFetch<Branch>(`/admin/branches/${id}`, { method: "PATCH", body, accessToken: token }),

  rooms: (token: string, params: RoomQuery = {}) =>
    backendFetch<RoomList>(`/admin/rooms${query(params)}`, { method: "GET", accessToken: token }),
  /** Thư viện ảnh (`backend/src/media/media.controller.ts`) */
  mediaList: (token: string, params: MediaQuery = {}) =>
    backendFetch<MediaPage>(
      `/media${query({ ...params, direct: params.direct ? 1 : undefined })}`,
      { method: "GET", accessToken: token },
    ),
  mediaUsage: (token: string, id: number) =>
    backendFetch<{ items: MediaUsage[] }>(`/media/${id}/usage`, {
      method: "GET",
      accessToken: token,
    }),
  generateMediaVariants: (
    token: string,
    body: { ids: number[]; sizes?: MediaVariantKey[]; force?: boolean },
  ) => backendFetch<MediaVariantResult[]>("/media/variants", { body, accessToken: token }),
  detachMedia: (token: string, id: number, keys: string[]) =>
    backendFetch<{ detached: number }>(`/media/${id}/detach`, {
      body: { keys },
      accessToken: token,
    }),
  updateMedia: (token: string, id: number, body: MediaMetaInput) =>
    backendFetch<MediaImage>(`/media/${id}`, { method: "PATCH", body, accessToken: token }),
  deleteMediaMany: (token: string, ids: number[]) =>
    backendFetch<MediaBulkResult>("/media/bulk-delete", {
      body: { ids },
      accessToken: token,
    }),
  restoreMediaMany: (token: string, ids: number[]) =>
    backendFetch<MediaBulkResult>("/media/bulk-restore", { body: { ids }, accessToken: token }),
  purgeMediaMany: (token: string, ids: number[]) =>
    backendFetch<MediaBulkResult>("/media/bulk-purge", { body: { ids }, accessToken: token }),
  emptyMediaTrash: (token: string) =>
    backendFetch<MediaBulkResult>("/media/trash/empty", { accessToken: token }),
  /** Cây thư mục ảnh (cha - con) */
  mediaFolders: (token: string) =>
    backendFetch<MediaFolder[]>("/media/folders", { method: "GET", accessToken: token }),
  createMediaFolder: (token: string, body: { name: string; parentId: number | null }) =>
    backendFetch<MediaFolder>("/media/folders", { body, accessToken: token }),
  /** Bảo đảm có chuỗi thư mục con (tạo phần còn thiếu): dùng khi tải cả thư mục lên */
  ensureMediaFolders: (token: string, body: { parentId: number | null; names: string[] }) =>
    backendFetch<{ id: number; path: string; created: number }>("/media/folders/ensure", {
      body,
      accessToken: token,
    }),
  deleteMediaFolders: (token: string, ids: number[]) =>
    backendFetch<MediaFolderBulkResult>("/media/folders/bulk-delete", {
      body: { ids },
      accessToken: token,
    }),
  deleteMedia: (token: string, id: number) =>
    backendFetch<null>(`/media/${id}`, { method: "DELETE", accessToken: token }),
  courtReport: <T>(
    token: string,
    kind: "revenue" | "bookings" | "end-of-day" | "customers" | "courts" | "reception" | "finance",
    range: string,
  ) =>
    backendFetch<T>(`/admin/court-reports/${kind}?range=${encodeURIComponent(range)}`, {
      method: "GET",
      accessToken: token,
    }),
  auditLogs: (
    token: string,
    params: { module?: string; action?: string; from?: string; to?: string; page?: number } = {},
  ) =>
    backendFetch<AuditLogList>(`/admin/audit-logs${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  courtStats: (token: string) =>
    backendFetch<CourtStats>("/admin/court-stats", { method: "GET", accessToken: token }),
  roomStats: (token: string) =>
    backendFetch<RoomStats>("/admin/rooms/stats", { method: "GET", accessToken: token }),
  orders: (
    token: string,
    params: {
      stage?: string;
      q?: string;
      branchId?: number;
      payment?: string;
      page?: number;
      limit?: number;
    } = {},
  ) =>
    backendFetch<OrderList>(`/admin/orders${query(params)}`, { method: "GET", accessToken: token }),
  createOrder: (token: string, body: OrderInput) =>
    backendFetch<{ id: string; orderCode: string }>("/admin/orders", { body, accessToken: token }),
  services: (token: string, branchId?: number) =>
    backendFetch<ServiceOption[]>(`/admin/services${query({ branchId })}`, {
      method: "GET",
      accessToken: token,
    }),
  roomCalendar: (token: string, id: string, days = 14) =>
    backendFetch<RoomCalendar>(
      `/admin/rooms/${encodeURIComponent(id)}/calendar${query({ days })}`,
      {
        method: "GET",
        accessToken: token,
      },
    ),
  customers: (token: string, q: string) =>
    backendFetch<CustomerHit[]>(`/admin/customers${query({ q })}`, {
      method: "GET",
      accessToken: token,
    }),
  order: (token: string, id: string) =>
    backendFetch<OrderDetail>(`/admin/orders/${encodeURIComponent(id)}`, {
      method: "GET",
      accessToken: token,
    }),
  updateOrder: (token: string, id: string, body: OrderPatch) =>
    backendFetch<OrderDetail>(`/admin/orders/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body,
      accessToken: token,
    }),
  cancelOrder: (token: string, id: string) =>
    backendFetch<OrderDetail>(`/admin/orders/${encodeURIComponent(id)}/cancel`, {
      accessToken: token,
    }),
  today: (token: string) =>
    backendFetch<TodayOverview>("/admin/today", { method: "GET", accessToken: token }),
  revenue: (token: string, range: RevenueRangeKey) =>
    backendFetch<RevenueOverview>(`/admin/revenue?range=${range}`, {
      method: "GET",
      accessToken: token,
    }),
  room: (token: string, id: string) =>
    backendFetch<Room>(`/admin/rooms/${encodeURIComponent(id)}`, {
      method: "GET",
      accessToken: token,
    }),
  createRoom: (token: string, body: RoomInput) =>
    backendFetch<Room>("/admin/rooms", { body, accessToken: token }),
  updateRoom: (token: string, id: string, body: Partial<RoomInput>) =>
    backendFetch<Room>(`/admin/rooms/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body,
      accessToken: token,
    }),

  /* Đặt sân (`backend/src/bookings/bookings.controller.ts`) */
  courtBookings: (token: string, params: CourtBookingQuery = {}) =>
    backendFetch<CourtBookingList>(`/admin/court-bookings${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  /** Xuất đơn theo bộ lọc ra CSV (mở được bằng Excel) */
  courtBookingsExport: (
    token: string,
    params: Omit<CourtBookingQuery, "page" | "limit"> & {
      format?: "csv" | "xlsx" | "accounting";
      ids?: string;
    } = {},
  ) =>
    backendFetch<{
      filename: string;
      csv?: string;
      xlsx?: string;
      count: number;
      truncated: boolean;
    }>(`/admin/court-bookings/export${query(params)}`, { method: "GET", accessToken: token }),
  /** Tệp Excel do backend dựng (base64) cho các nút Xuất Excel: `path` là đường dẫn xuất của từng mục */
  excelExport: (token: string, path: string, params: Record<string, string | undefined> = {}) =>
    backendFetch<{ filename: string; xlsx: string; count: number; truncated: boolean }>(
      `${path}${query(params)}`,
      { method: "GET", accessToken: token },
    ),
  rentals: (token: string, params: { status?: string; q?: string; page?: number }) =>
    backendFetch<WarehouseRentalList>(`/admin/warehouse-rentals${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  rentalItems: (token: string) =>
    backendFetch<{ id: number; name: string; sku: string | null; isActive: boolean }[]>(
      "/admin/warehouse-items",
      { method: "GET", accessToken: token },
    ),
  closeRental: (token: string, id: number, mode: "return" | "lost") =>
    backendFetch<{ id: number; status: string }>(`/admin/warehouse-rentals/${id}/${mode}`, {
      method: "PUT",
      body: {},
      accessToken: token,
    }),
  courtBooking: (token: string, id: number) =>
    backendFetch<CourtBooking>(`/admin/court-bookings/${id}`, {
      method: "GET",
      accessToken: token,
    }),
  createCourtBooking: (token: string, body: CourtBookingInput) =>
    backendFetch<CourtBooking>("/admin/court-bookings", { body, accessToken: token }),
  previewCourtBooking: (token: string, body: Record<string, unknown>) =>
    backendFetch<CourtPricePreview>("/admin/court-bookings/preview", {
      body,
      accessToken: token,
    }),
  courtServiceOptions: (token: string, courtId: number) =>
    backendFetch<CourtBookingService[]>(`/admin/court-services/${courtId}`, {
      method: "GET",
      accessToken: token,
    }),
  updateCourtBooking: (
    token: string,
    id: number,
    body: { status?: "confirmed" | "completed" | "no_show"; adminNote?: string | null },
  ) =>
    backendFetch<CourtBooking>(`/admin/court-bookings/${id}`, {
      method: "PATCH",
      body,
      accessToken: token,
    }),
  collectCourtBooking: (
    token: string,
    id: number,
    body: { amount: number; method: "cash" | "bank_transfer"; note?: string | null },
  ) =>
    backendFetch<CourtBooking>(`/admin/court-bookings/${id}/collect`, {
      body,
      accessToken: token,
    }),
  checkInCourtBooking: (token: string, id: number, body: { force: boolean }) =>
    backendFetch<CourtBooking>(`/admin/court-bookings/${id}/check-in`, {
      body,
      accessToken: token,
    }),
  checkOutCourtBooking: (token: string, id: number) =>
    backendFetch<CourtBooking>(`/admin/court-bookings/${id}/check-out`, {
      body: {},
      accessToken: token,
    }),
  /** Nhận sân bằng nội dung mã QR của khách (`SPORT365:<mã đơn>:<mã>`) */
  scanCourtBookingCheckIn: (token: string, payload: string) =>
    backendFetch<CourtBooking>("/admin/court-bookings/check-in-scan", {
      body: { payload },
      accessToken: token,
    }),
  cancelCourtBooking: (
    token: string,
    id: number,
    body: { reason: string | null; refundAmount?: number },
  ) =>
    backendFetch<CourtBooking & { refundDue: number }>(`/admin/court-bookings/${id}/cancel`, {
      body,
      accessToken: token,
    }),
  /** Đổi giờ / đổi sân của đơn; `dryRun` chỉ xem giá mới, không lưu */
  rescheduleCourtBooking: (
    token: string,
    id: number,
    body: { date: string; startMinute: number; unitId?: number; dryRun: boolean },
  ) =>
    backendFetch<CourtRescheduleResult>(`/admin/court-bookings/${id}/reschedule`, {
      body,
      accessToken: token,
    }),
  /** Duyệt hoặc từ chối yêu cầu huỷ của khách */
  reviewCancelRequest: (
    token: string,
    id: number,
    decision: "approve" | "reject",
    note: string | null,
  ) =>
    backendFetch<CourtBooking & { refundDue?: number }>(
      `/admin/court-bookings/${id}/cancel-request/${decision}`,
      { body: { note }, accessToken: token },
    ),
  /* Khách hàng (`backend/src/customers/customers.controller.ts`) */
  customerList: (
    token: string,
    params: {
      q?: string;
      status?: "all" | "active" | "inactive";
      page?: number;
      limit?: number;
    } = {},
  ) =>
    backendFetch<AdminCustomerList>(`/admin/customer-accounts${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  customer: (token: string, id: string) =>
    backendFetch<AdminCustomerDetail>(`/admin/customer-accounts/${id}`, {
      method: "GET",
      accessToken: token,
    }),
  createCustomer: (
    token: string,
    body: { phone: string; fullName: string; dateOfBirth?: string | null },
  ) => backendFetch<AdminCustomerDetail>("/admin/customer-accounts", { accessToken: token, body }),
  updateCustomer: (
    token: string,
    id: string,
    body: {
      fullName: string;
      dateOfBirth?: string | null;
      phone?: string;
      phoneVerified?: boolean;
    },
  ) =>
    backendFetch<AdminCustomerDetail>(`/admin/customer-accounts/${id}`, {
      method: "PATCH",
      accessToken: token,
      body,
    }),
  assignCouponToCustomers: (token: string, body: { couponId: number; customerIds: string[] }) =>
    backendFetch<{ assigned: number; skipped: number }>("/admin/customer-accounts/assign-coupon", {
      accessToken: token,
      body,
    }),
  deleteCustomer: (token: string, id: string) =>
    backendFetch<{ ok: true }>(`/admin/customer-accounts/${id}`, {
      method: "DELETE",
      accessToken: token,
    }),
  setCustomerStatus: (token: string, id: string, status: "active" | "inactive") =>
    backendFetch<AdminCustomerDetail>(`/admin/customer-accounts/${id}/status`, {
      method: "PATCH",
      accessToken: token,
      body: { status },
    }),
  /* Đối soát hoa hồng theo tháng (`backend/src/bookings/court-settlements.controller.ts`) */
  courtSettlements: (
    token: string,
    params: { month?: string; status?: "pending" | "paid"; partnerId?: string; page?: number } = {},
  ) =>
    backendFetch<CourtSettlementList>(`/admin/court-settlements${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  settlementPartners: (token: string) =>
    backendFetch<PartnerCommissionRate[]>("/admin/court-settlements/partners", {
      method: "GET",
      accessToken: token,
    }),
  setPartnerRate: (token: string, id: string, rate: string) =>
    backendFetch<{ ok: true }>(`/admin/court-settlements/partners/${id}/rate`, {
      method: "PUT",
      body: { rate },
      accessToken: token,
    }),
  generateSettlements: (token: string, body: { month: string; partnerId?: string }) =>
    backendFetch<{
      created: CourtSettlement[];
      skipped: { partnerId: string; name: string; reason: string }[];
    }>("/admin/court-settlements/generate", { body, accessToken: token }),
  adjustSettlement: (token: string, id: number, body: { amount: number; note: string | null }) =>
    backendFetch<CourtSettlement>(`/admin/court-settlements/${id}`, {
      method: "PUT",
      body,
      accessToken: token,
    }),
  paySettlement: (
    token: string,
    id: number,
    body: { method: "transfer" | "cash"; reference: string | null },
  ) =>
    backendFetch<CourtSettlement>(`/admin/court-settlements/${id}/pay`, {
      body,
      accessToken: token,
    }),
  /* Đối tác đăng ký và gói dịch vụ (`backend/src/partners/partners.controller.ts`) */
  partnerSignups: (token: string, params: { page?: number; status?: string }) =>
    backendFetch<PartnerSignupList>(`/admin/partner-signups${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  approvePartnerSignup: (
    token: string,
    id: string,
    body: { planId: number | null; trialMonths: number | null },
  ) =>
    backendFetch<PartnerSignupApproved>(`/admin/partner-signups/${id}/approve`, {
      body,
      accessToken: token,
    }),
  rejectPartnerSignup: (token: string, id: string, reason: string) =>
    backendFetch<{ ok: true }>(`/admin/partner-signups/${id}/reject`, {
      body: { reason },
      accessToken: token,
    }),
  banners: (token: string, params: { page?: number; q?: string; active?: string }) =>
    backendFetch<AppBannerList>(`/admin/banners${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  saveBanner: (token: string, id: number | null, body: unknown) =>
    backendFetch<AppBanner>(id === null ? "/admin/banners" : `/admin/banners/${id}`, {
      method: id === null ? "POST" : "PUT",
      body,
      accessToken: token,
    }),
  deleteBanner: (token: string, id: number) =>
    backendFetch<{ id: number }>(`/admin/banners/${id}`, { method: "DELETE", accessToken: token }),
  popups: (token: string) =>
    backendFetch<{ items: AppPopup[] }>("/admin/popups", { method: "GET", accessToken: token }),
  savePopup: (token: string, id: number | null, body: unknown) =>
    backendFetch<AppPopup>(id === null ? "/admin/popups" : `/admin/popups/${id}`, {
      method: id === null ? "POST" : "PUT",
      body,
      accessToken: token,
    }),
  deletePopup: (token: string, id: number) =>
    backendFetch<{ id: number }>(`/admin/popups/${id}`, { method: "DELETE", accessToken: token }),
  appPages: (token: string, params: { page?: number; q?: string }) =>
    backendFetch<AppPageList>(`/admin/app-pages${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  appPageOptions: (token: string) =>
    backendFetch<AppPageOptions>("/admin/app-pages/options", { method: "GET", accessToken: token }),
  saveAppPage: (token: string, id: number | null, body: unknown) =>
    backendFetch<AppPage>(id === null ? "/admin/app-pages" : `/admin/app-pages/${id}`, {
      method: id === null ? "POST" : "PUT",
      body,
      accessToken: token,
    }),
  deleteAppPage: (token: string, id: number) =>
    backendFetch<{ id: number }>(`/admin/app-pages/${id}`, {
      method: "DELETE",
      accessToken: token,
    }),
  integrationSettings: (token: string) =>
    backendFetch<IntegrationGroup[]>("/admin/integration-settings", {
      method: "GET",
      accessToken: token,
    }),
  directionsQuota: (token: string) =>
    backendFetch<{
      quota: { limit: number; remaining: number; resetAt: string | null; checkedAt: string } | null;
    }>("/admin/integration-settings/directions-quota", { method: "GET", accessToken: token }),
  testEmail: (token: string, to: string) =>
    backendFetch<{ ok: true; to: string }>("/admin/integration-settings/test-email", {
      accessToken: token,
      body: { to },
    }),
  saveIntegrationSettings: (token: string, values: Record<string, string>) =>
    backendFetch<IntegrationGroup[]>("/admin/integration-settings", {
      method: "PUT",
      body: { values },
      accessToken: token,
    }),
  partnerProfiles: (token: string, params: { page?: number; q?: string; active?: string }) =>
    backendFetch<PartnerProfileList>(`/admin/partner-profiles${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  createPartner: (token: string, body: unknown) =>
    backendFetch<PartnerCreated>("/admin/partner-profiles", { body, accessToken: token }),
  deletePartner: (token: string, id: string) =>
    backendFetch<{ id: string }>(`/admin/partner-profiles/${id}`, {
      method: "DELETE",
      accessToken: token,
    }),
  updatePartner: (token: string, id: string, body: unknown) =>
    backendFetch<PartnerProfile>(`/admin/partner-profiles/${id}`, {
      method: "PUT",
      body,
      accessToken: token,
    }),
  partnerUsers: (token: string, id: string) =>
    backendFetch<PartnerUser[]>(`/admin/partner-profiles/${id}/users`, {
      method: "GET",
      accessToken: token,
    }),
  addPartnerUser: (token: string, id: string, body: unknown) =>
    backendFetch<PartnerPasswordReset>(`/admin/partner-profiles/${id}/users`, {
      body,
      accessToken: token,
    }),
  resetPartnerUserPassword: (token: string, id: string, userId: string) =>
    backendFetch<PartnerPasswordReset>(
      `/admin/partner-profiles/${id}/users/${userId}/reset-password`,
      { body: {}, accessToken: token },
    ),
  removePartnerUser: (token: string, id: string, userId: string) =>
    backendFetch<{ id: string }>(`/admin/partner-profiles/${id}/users/${userId}`, {
      method: "DELETE",
      accessToken: token,
    }),
  partnerContract: (token: string, id: string) =>
    backendFetch<PartnerContract>(`/admin/partner-profiles/${id}/contract`, {
      method: "GET",
      accessToken: token,
    }),
  savePartnerContractTerms: (token: string, id: string, body: unknown) =>
    backendFetch<{ ok: true }>(`/admin/partner-profiles/${id}/contract`, {
      method: "PUT",
      body,
      accessToken: token,
    }),
  partnerContractAction: (token: string, id: string, path: string, body: unknown) =>
    backendFetch<unknown>(`/admin/partner-profiles/${id}/contract/${path}`, {
      body,
      accessToken: token,
    }),
  revokeContractShare: (token: string, id: string, linkId: number) =>
    backendFetch<{ id: number }>(`/admin/partner-profiles/${id}/contract/share-links/${linkId}`, {
      method: "DELETE",
      accessToken: token,
    }),
  escrowOverview: (token: string, params: { page?: number; q?: string; state?: string }) =>
    backendFetch<EscrowOverview>(`/admin/partner-escrow${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  escrowDetail: (token: string, id: string) =>
    backendFetch<EscrowDetail>(`/admin/partner-escrow/${id}`, {
      method: "GET",
      accessToken: token,
    }),
  escrowCall: (
    token: string,
    id: string,
    path: string,
    method: "POST" | "PUT" | "DELETE",
    body?: unknown,
  ) =>
    backendFetch<EscrowDetail>(`/admin/partner-escrow/${id}/${path}`, {
      method,
      ...(body !== undefined && { body }),
      accessToken: token,
    }),
  refundClaims: (token: string, params: { page?: number; q?: string; status?: string }) =>
    backendFetch<RefundClaimList>(`/admin/partner-refund-claims${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  createRefundClaim: (token: string, body: unknown) =>
    backendFetch<RefundClaim>("/admin/partner-refund-claims", { body, accessToken: token }),
  resolveRefundClaim: (token: string, id: number, body: unknown) =>
    backendFetch<RefundClaim>(`/admin/partner-refund-claims/${id}/resolve`, {
      body,
      accessToken: token,
    }),
  cancelRefundClaim: (token: string, id: number) =>
    backendFetch<{ id: number }>(`/admin/partner-refund-claims/${id}`, {
      method: "DELETE",
      accessToken: token,
    }),
  resetPartnerPassword: (token: string, id: string) =>
    backendFetch<PartnerPasswordReset>(`/admin/partner-profiles/${id}/reset-password`, {
      body: {},
      accessToken: token,
    }),
  planMatrix: (token: string) =>
    backendFetch<PlanMatrix>("/admin/subscription-plans/matrix", {
      method: "GET",
      accessToken: token,
    }),
  savePlanMatrix: (token: string, body: unknown) =>
    backendFetch<PlanMatrix>("/admin/subscription-plans/matrix", {
      method: "PUT",
      body,
      accessToken: token,
    }),
  subscriptionPlans: (token: string) =>
    backendFetch<SubscriptionPlan[]>("/admin/subscription-plans", {
      method: "GET",
      accessToken: token,
    }),
  createSubscriptionPlan: (token: string, body: unknown) =>
    backendFetch<SubscriptionPlan>("/admin/subscription-plans", { body, accessToken: token }),
  updateSubscriptionPlan: (token: string, id: number, body: unknown) =>
    backendFetch<SubscriptionPlan>(`/admin/subscription-plans/${id}`, {
      method: "PUT",
      body,
      accessToken: token,
    }),
  deleteSubscriptionPlan: (token: string, id: number) =>
    backendFetch<{ ok: true }>(`/admin/subscription-plans/${id}`, {
      method: "DELETE",
      accessToken: token,
    }),
  subscriptionPayments: (token: string, params: { page?: number; status?: string }) =>
    backendFetch<SubscriptionPaymentList>(`/admin/subscription-plans/payments${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  confirmSubscriptionPayment: (token: string, id: number, amount: number) =>
    backendFetch<SubscriptionPayment>(`/admin/subscription-plans/payments/${id}/confirm`, {
      body: { amount },
      accessToken: token,
    }),
  /* Giới thiệu bạn bè (`backend/src/customers/referral.controller.ts`) */
  referrals: (token: string, params: { status?: string; page?: number } = {}) =>
    backendFetch<ReferralList>(`/admin/referrals${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  referralSettings: (token: string) =>
    backendFetch<ReferralSettings>("/admin/referrals/settings", {
      method: "GET",
      accessToken: token,
    }),
  saveReferralSettings: (token: string, body: unknown) =>
    backendFetch<ReferralSettings>("/admin/referrals/settings", {
      method: "PUT",
      body,
      accessToken: token,
    }),
  /* Hạng thành viên và điểm thưởng (`backend/src/customers/membership.controller.ts`) */
  membershipTiers: (token: string) =>
    backendFetch<MembershipTier[]>("/admin/membership-tiers", {
      method: "GET",
      accessToken: token,
    }),
  createMembershipTier: (token: string, body: unknown) =>
    backendFetch<MembershipTier>("/admin/membership-tiers", { body, accessToken: token }),
  updateMembershipTier: (token: string, id: number, body: unknown) =>
    backendFetch<MembershipTier>(`/admin/membership-tiers/${id}`, {
      method: "PUT",
      body,
      accessToken: token,
    }),
  deleteMembershipTier: (token: string, id: number) =>
    backendFetch<{ ok: true }>(`/admin/membership-tiers/${id}`, {
      method: "DELETE",
      accessToken: token,
    }),
  assignCustomerTier: (token: string, id: string, tierId: number) =>
    backendFetch<{ ok: true }>(`/admin/customer-accounts/${id}/tier`, {
      method: "PATCH",
      body: { tierId },
      accessToken: token,
    }),
  adjustCustomerPoints: (token: string, id: string, body: { points: number; note: string }) =>
    backendFetch<{ balance: number }>(`/admin/customer-accounts/${id}/points`, {
      body,
      accessToken: token,
    }),
  customerLoyalty: (token: string, id: string) =>
    backendFetch<CustomerLoyalty>(`/admin/customer-accounts/${id}/loyalty`, {
      method: "GET",
      accessToken: token,
    }),
  /* Khoá khung giờ / đóng sân tạm (`backend/src/bookings/court-blocks.controller.ts`) */
  courtBlocks: (token: string, params: { courtId?: number } = {}) =>
    backendFetch<CourtBlockList>(`/admin/court-blocks${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  createCourtBlock: (token: string, body: CourtBlockInput) =>
    backendFetch<CourtBlockCreated>("/admin/court-blocks", {
      method: "POST",
      accessToken: token,
      body,
    }),
  deleteCourtBlock: (token: string, id: number) =>
    backendFetch<{ ok: true }>(`/admin/court-blocks/${id}`, {
      method: "DELETE",
      accessToken: token,
    }),
  /* Đặt định kỳ (`backend/src/bookings/court-series.controller.ts`) */
  /* Mẫu giá và nhật ký đổi giá (`backend/src/courts/courts.controller.ts`) */
  priceTemplates: (
    token: string,
    params: { scope?: "all" | "system" | "partner"; status?: "all" | "active" | "inactive" } = {},
  ) =>
    backendFetch<PriceTemplate[]>(`/admin/court-price-templates${query(params)}`, {
      accessToken: token,
    }),
  priceTemplate: (token: string, id: number) =>
    backendFetch<PriceTemplate>(`/admin/court-price-templates/${id}`, { accessToken: token }),
  createPriceTemplate: (token: string, body: PriceTemplateInput) =>
    backendFetch<PriceTemplate>("/admin/court-price-templates", { body, accessToken: token }),
  updatePriceTemplate: (token: string, id: number, body: PriceTemplateInput) =>
    backendFetch<PriceTemplate>(`/admin/court-price-templates/${id}`, {
      method: "PATCH",
      body,
      accessToken: token,
    }),
  deletePriceTemplate: (token: string, id: number) =>
    backendFetch<{ id: number }>(`/admin/court-price-templates/${id}`, {
      method: "DELETE",
      accessToken: token,
    }),
  duplicatePriceTemplate: (token: string, id: number) =>
    backendFetch<PriceTemplate>(`/admin/court-price-templates/${id}/duplicate`, {
      method: "POST",
      accessToken: token,
    }),
  applyPriceTemplate: (
    token: string,
    id: number,
    body: { courtIds: number[]; mode: "replace" | "merge" },
  ) =>
    backendFetch<{ applied: { id: number; name: string }[] }>(
      `/admin/court-price-templates/${id}/apply`,
      { body, accessToken: token },
    ),
  priceLogs: (
    token: string,
    params: { courtId?: number; source?: PriceLogSource; page?: number; limit?: number } = {},
  ) =>
    backendFetch<PriceLogList>(`/admin/court-price-logs${query(params)}`, { accessToken: token }),
  /* Bảng giá nâng cao (`backend/src/bookings/price-boards.controller.ts`) */
  priceBoards: (
    token: string,
    params: {
      status?: "all" | "active" | "inactive";
      q?: string;
      courtId?: number;
      page?: number;
      limit?: number;
    } = {},
  ) =>
    backendFetch<PriceBoardList>(`/admin/court-price-boards${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  priceBoard: (token: string, id: number) =>
    backendFetch<PriceBoard>(`/admin/court-price-boards/${id}`, {
      method: "GET",
      accessToken: token,
    }),
  priceBoardPresets: (token: string) =>
    backendFetch<PriceBoardPreset[]>("/admin/court-price-boards/presets", {
      method: "GET",
      accessToken: token,
    }),
  createPriceBoard: (token: string, body: PriceBoardInput) =>
    backendFetch<PriceBoard>("/admin/court-price-boards", { body, accessToken: token }),
  createPriceBoardFromTemplate: (token: string, templateId: number, body: unknown) =>
    backendFetch<PriceBoard>(`/admin/court-price-boards/from-template/${templateId}`, {
      body,
      accessToken: token,
    }),
  updatePriceBoard: (token: string, id: number, body: PriceBoardInput) =>
    backendFetch<PriceBoard>(`/admin/court-price-boards/${id}`, {
      method: "PATCH",
      body,
      accessToken: token,
    }),
  duplicatePriceBoard: (token: string, id: number) =>
    backendFetch<PriceBoard>(`/admin/court-price-boards/${id}/duplicate`, {
      body: {},
      accessToken: token,
    }),
  deletePriceBoard: (token: string, id: number) =>
    backendFetch<{ id: number }>(`/admin/court-price-boards/${id}`, {
      method: "DELETE",
      accessToken: token,
    }),
  previewPriceBoard: (token: string, spec: PriceBoardInput, boardId?: number) =>
    backendFetch<PriceBoardPreview>("/admin/court-price-boards/preview", {
      body: { spec, ...(boardId ? { boardId } : {}) },
      accessToken: token,
    }),
  courtBookingExtras: (token: string, id: number) =>
    backendFetch<CourtBookingExtra[]>(`/admin/court-bookings/${id}/extras`, {
      method: "GET",
      accessToken: token,
    }),
  courtBookingServices: (token: string, id: number) =>
    backendFetch<CourtBookingService[]>(`/admin/court-bookings/${id}/extra-services`, {
      method: "GET",
      accessToken: token,
    }),
  addCourtBookingExtra: (token: string, id: number, body: Record<string, unknown>) =>
    backendFetch<CourtBooking>(`/admin/court-bookings/${id}/extras`, {
      body,
      accessToken: token,
    }),
  removeCourtBookingExtra: (token: string, id: number, extraId: number) =>
    backendFetch<CourtBooking>(`/admin/court-bookings/${id}/extras/${extraId}`, {
      method: "DELETE",
      accessToken: token,
    }),
  addCourtBookingSlots: (
    token: string,
    id: number,
    body: {
      slots: { unitId: number; date: string; startMinute: number; endMinute: number }[];
    },
  ) =>
    backendFetch<CourtBooking>(`/admin/court-bookings/${id}/slots`, {
      body,
      accessToken: token,
    }),
  /** Mã VietQR để thu tiền của đơn; null khi không cần thu hoặc chưa có tài khoản nhận tiền */
  createCourtBookingPayos: (token: string, id: number) =>
    backendFetch<CourtBookingPayosLink>(`/admin/court-bookings/${id}/payos`, {
      accessToken: token,
    }),
  courtBookingTransfer: (token: string, id: number) =>
    backendFetch<CourtBookingTransfer | null>(`/admin/court-bookings/${id}/transfer`, {
      method: "GET",
      accessToken: token,
    }),
  deleteCourtBookings: (token: string, ids: number[]) =>
    backendFetch<{ deleted: { id: number; code: string }[]; notFound: number[] }>(
      "/admin/court-bookings",
      { method: "DELETE", body: { ids }, accessToken: token },
    ),
  courtPayments: (
    token: string,
    params: { kind?: string; status?: string; method?: string; page?: number } = {},
  ) =>
    backendFetch<CourtPaymentList>(`/admin/court-payments${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  courtInvoices: (token: string, params: { status?: string; page?: number } = {}) =>
    backendFetch<CourtInvoiceList>(`/admin/court-invoices${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  courtRatings: (
    token: string,
    params: { hidden?: string; replied?: string; page?: number } = {},
  ) =>
    backendFetch<CourtRatingList>(`/admin/court-ratings${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  replyCourtRating: (token: string, id: number, reply: string) =>
    backendFetch<CourtRating>(`/admin/court-ratings/${id}/reply`, {
      body: { reply },
      accessToken: token,
    }),
  removeCourtRatingReply: (token: string, id: number) =>
    backendFetch<CourtRating>(`/admin/court-ratings/${id}/reply`, {
      method: "DELETE",
      accessToken: token,
    }),
  moderateCourtRating: (token: string, id: number, hidden: boolean) =>
    backendFetch<CourtRating>(`/admin/court-ratings/${id}/moderate`, {
      body: { hidden },
      accessToken: token,
    }),
  deleteCourtRating: (token: string, id: number) =>
    backendFetch<{ ok: true }>(`/admin/court-ratings/${id}`, {
      method: "DELETE",
      accessToken: token,
    }),
  issueCourtInvoice: (
    token: string,
    id: number,
    body: { number: string; fileUrl: string | null; filePath?: string | null },
  ) =>
    backendFetch<CourtInvoiceRequest>(`/admin/court-invoices/${id}/issue`, {
      body,
      accessToken: token,
    }),
  rejectCourtInvoice: (token: string, id: number, body: { reason: string }) =>
    backendFetch<CourtInvoiceRequest>(`/admin/court-invoices/${id}/reject`, {
      body,
      accessToken: token,
    }),
  courtPackagePlans: (token: string) =>
    backendFetch<{ items: CourtPackagePlan[] }>("/admin/court-packages/plans", {
      method: "GET",
      accessToken: token,
    }),
  saveCourtPackagePlan: (token: string, id: number | null, body: CourtPackagePlanInput) =>
    backendFetch<CourtPackagePlan>(
      id === null ? "/admin/court-packages/plans" : `/admin/court-packages/plans/${id}`,
      { method: id === null ? "POST" : "PATCH", body, accessToken: token },
    ),
  deleteCourtPackagePlan: (token: string, id: number) =>
    backendFetch<{ id: number }>(`/admin/court-packages/plans/${id}`, {
      method: "DELETE",
      accessToken: token,
    }),
  sellCourtPackage: (
    token: string,
    body: { planId: number; buyerName: string; buyerPhone: string; pricePaid?: number },
  ) =>
    backendFetch<CourtCustomerPackage>("/admin/court-packages/sell", { body, accessToken: token }),
  usableCourtPackages: (
    token: string,
    params: { phone: string; courtId: number; unitIds?: string },
  ) =>
    backendFetch<{ items: CourtCustomerPackage[] }>(
      `/admin/court-packages/usable${query(params)}`,
      {
        method: "GET",
        accessToken: token,
      },
    ),
  soldCourtPackages: (token: string, params: { status?: string; q?: string; page?: number } = {}) =>
    backendFetch<CourtCustomerPackageList>(`/admin/court-packages/sold${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  courtPackageOrders: (
    token: string,
    params: { status?: string; proof?: string; page?: number } = {},
  ) =>
    backendFetch<CourtPackageOrderList>(`/admin/court-package-orders${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  confirmPackageOrder: (token: string, id: number) =>
    backendFetch<CourtPackageOrder>(`/admin/court-package-orders/${id}/confirm`, {
      body: {},
      accessToken: token,
    }),
  rejectPackageProof: (token: string, id: number, reason: string) =>
    backendFetch<CourtPackageOrder>(`/admin/court-package-orders/${id}/reject-proof`, {
      body: reason ? { reason } : {},
      accessToken: token,
    }),
  cancelPackageOrder: (token: string, id: number) =>
    backendFetch<CourtPackageOrder>(`/admin/court-package-orders/${id}/cancel`, {
      body: {},
      accessToken: token,
    }),
  holdCourtSlot: (
    token: string,
    courtId: number,
    slot: { unitId: number; date: string; startMinute: number; endMinute: number },
  ) =>
    backendFetch<{ id: number; expiresAt: string }>(`/admin/court-bookings/holds/${courtId}`, {
      body: slot,
      accessToken: token,
    }),
  releaseCourtHold: (token: string, id: number) =>
    backendFetch<{ ok: true }>(`/admin/court-bookings/holds/${id}`, {
      method: "DELETE",
      accessToken: token,
    }),
  approveCourtTransfer: (token: string, id: number) =>
    backendFetch<CourtBooking>(`/admin/court-bookings/${id}/approve-transfer`, {
      body: {},
      accessToken: token,
    }),
  rejectCourtTransfer: (token: string, id: number, reason: string) =>
    backendFetch<CourtBooking>(`/admin/court-bookings/${id}/reject-transfer`, {
      body: reason ? { reason } : {},
      accessToken: token,
    }),
  courtBookingWeather: (token: string, id: number) =>
    backendFetch<CourtBookingWeather>(`/admin/court-bookings/${id}/weather`, {
      method: "GET",
      accessToken: token,
    }),
  weatherRefundCourtBooking: (token: string, id: number) =>
    backendFetch<CourtBooking & { refundDue: number }>(
      `/admin/court-bookings/${id}/weather-refund`,
      { method: "POST", accessToken: token },
    ),
  weatherRescheduleCourtBooking: (
    token: string,
    id: number,
    body: { date: string; startMinute: number; fee: number; dryRun: boolean },
  ) =>
    backendFetch<CourtRescheduleResult>(`/admin/court-bookings/${id}/weather-reschedule`, {
      body,
      accessToken: token,
    }),
  courtSeriesList: (
    token: string,
    params: {
      status?: "active" | "cancelled" | "all";
      q?: string;
      page?: number;
      limit?: number;
    } = {},
  ) =>
    backendFetch<CourtSeriesList>(`/admin/court-series${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  courtSeries: (token: string, id: number) =>
    backendFetch<CourtSeries>(`/admin/court-series/${id}`, { method: "GET", accessToken: token }),
  createCourtSeries: (
    token: string,
    body: Omit<CourtSeriesInput, "buyer"> & { buyer: CourtSeriesInput["buyer"] },
  ) => backendFetch<CourtSeriesPlan>("/admin/court-series", { body, accessToken: token }),
  cancelCourtSeries: (token: string, id: number, body: { reason: string | null }) =>
    backendFetch<CourtSeriesCancelResult>(`/admin/court-series/${id}/cancel`, {
      body,
      accessToken: token,
    }),
  courtRefunds: (
    token: string,
    params: { status?: "pending" | "done" | "all"; q?: string; page?: number; limit?: number } = {},
  ) =>
    backendFetch<CourtRefundList>(`/admin/court-refunds${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  completeCourtRefund: (
    token: string,
    id: number,
    body: { method: "cash" | "bank_transfer"; note?: string | null },
  ) =>
    backendFetch<{ id: number; status: "paid" }>(`/admin/court-refunds/${id}/complete`, {
      body,
      accessToken: token,
    }),
  courtCoupons: (token: string, params: { status?: string; search?: string } = {}) =>
    backendFetch<{ items: CourtCoupon[] }>(`/admin/court-coupons${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  courtCoupon: (token: string, id: number) =>
    backendFetch<CourtCoupon>(`/admin/court-coupons/${id}`, { method: "GET", accessToken: token }),
  createCourtCoupon: (token: string, body: CourtCouponInput) =>
    backendFetch<CourtCoupon>("/admin/court-coupons", { body, accessToken: token }),
  updateCourtCoupon: (token: string, id: number, body: CourtCouponInput) =>
    backendFetch<CourtCoupon>(`/admin/court-coupons/${id}`, {
      method: "PATCH",
      body,
      accessToken: token,
    }),
  deleteCourtCoupon: (token: string, id: number) =>
    backendFetch<{ id: number }>(`/admin/court-coupons/${id}`, {
      method: "DELETE",
      accessToken: token,
    }),
  courtPromotions: (token: string, params: { status?: string } = {}) =>
    backendFetch<{ items: CourtPromotion[] }>(`/admin/court-promotions${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  courtPromotion: (token: string, id: number) =>
    backendFetch<CourtPromotion>(`/admin/court-promotions/${id}`, {
      method: "GET",
      accessToken: token,
    }),
  createCourtPromotion: (token: string, body: CourtPromotionInput) =>
    backendFetch<CourtPromotion>("/admin/court-promotions", { body, accessToken: token }),
  updateCourtPromotion: (token: string, id: number, body: CourtPromotionInput) =>
    backendFetch<CourtPromotion>(`/admin/court-promotions/${id}`, {
      method: "PATCH",
      body,
      accessToken: token,
    }),
  deleteCourtPromotion: (token: string, id: number) =>
    backendFetch<{ id: number }>(`/admin/court-promotions/${id}`, {
      method: "DELETE",
      accessToken: token,
    }),
  /** Khung giờ dùng chung (hệ thống và của đối tác) */
  courtTimeSlots: (token: string) =>
    backendFetch<TimeSlotOption[]>("/admin/court-time-slots", {
      method: "GET",
      accessToken: token,
    }),
  /** Đối tác cho ô "Đối tác" (đã xác nhận hoặc đang sở hữu sân) */
  partners: (token: string) =>
    backendFetch<Partner[]>("/admin/partners", { method: "GET", accessToken: token }),
  /** Lưới ngày × khung giờ (mỗi giờ) của một sân chơi (API công khai, không cần token) */
  courtCalendar: (courtId: number, unitId: number, from?: string, days?: number) =>
    backendFetch<CourtCalendar>(
      `/courts/${courtId}/units/${unitId}/calendar${query({ from, days })}`,
      { method: "GET" },
    ),
  /** Khu vực có sân đang hiển thị (API công khai, không cần token) */
  areas: () => backendFetch<PublicArea[]>("/public/areas", { method: "GET" }),
  /** Mã khuyến mãi và trạng thái hiển thị với khách */
  promotions: (token: string) =>
    backendFetch<AdminPromotion[]>("/admin/promotions", { method: "GET", accessToken: token }),
  bankAccounts: (token: string) =>
    backendFetch<BankAccount[]>("/admin/bank-accounts", { method: "GET", accessToken: token }),
  createBankAccount: (token: string, body: BankAccountInput) =>
    backendFetch<BankAccount>("/admin/bank-accounts", { body, accessToken: token }),
  updateBankAccount: (token: string, id: number, body: BankAccountInput) =>
    backendFetch<BankAccount>(`/admin/bank-accounts/${id}`, {
      method: "PATCH",
      body,
      accessToken: token,
    }),
  deleteBankAccount: (token: string, id: number) =>
    backendFetch<{ id: number }>(`/admin/bank-accounts/${id}`, {
      method: "DELETE",
      accessToken: token,
    }),
  myPermissions: (token: string) =>
    backendFetch<MyPermissions>("/admin/me/permissions", { method: "GET", accessToken: token }),
  permissionCatalog: (token: string) =>
    backendFetch<PermissionCatalog>("/admin/roles/catalog", { method: "GET", accessToken: token }),
  roles: (token: string) =>
    backendFetch<AdminRole[]>("/admin/roles", { method: "GET", accessToken: token }),
  createRole: (token: string, body: { name: string; permissions: string[] }) =>
    backendFetch<AdminRole>("/admin/roles", { body, accessToken: token }),
  updateRole: (token: string, id: number, body: { name: string; permissions: string[] }) =>
    backendFetch<AdminRole>(`/admin/roles/${id}`, { method: "PUT", body, accessToken: token }),
  deleteRole: (token: string, id: number) =>
    backendFetch<{ id: number }>(`/admin/roles/${id}`, { method: "DELETE", accessToken: token }),
  staffUsers: (token: string) =>
    backendFetch<StaffUser[]>("/admin/staff-users", { method: "GET", accessToken: token }),
  saveStaff: (
    token: string,
    id: string | null,
    body: {
      fullName: string;
      email: string;
      phone: string;
      password: string;
      employeeCode?: string;
      hireDate?: string;
      gender?: string;
      address?: string;
      roles?: string[];
    },
  ) =>
    backendFetch<StaffUser>(id ? `/admin/staff-users/${id}` : "/admin/staff-users", {
      method: id ? "PUT" : "POST",
      body,
      accessToken: token,
    }),
  cmsList: <T>(
    token: string,
    resource: string,
    params: {
      page?: number;
      search?: string;
      formId?: number;
      viewed?: string;
      filter?: string;
    },
  ) => backendFetch<T>(`/admin/${resource}${query(params)}`, { method: "GET", accessToken: token }),
  cmsGet: <T>(token: string, path: string) =>
    backendFetch<T>(`/admin/${path}`, { method: "GET", accessToken: token }),
  cmsSend: (token: string, path: string, method: "POST" | "PUT" | "DELETE", body?: unknown) =>
    backendFetch<unknown>(`/admin/${path}`, {
      method,
      ...(body !== undefined && { body }),
      accessToken: token,
    }),
  chatList: (token: string, params: { search?: string; unread?: string; page?: number }) =>
    backendFetch<ChatConversationList>(`/admin/customer-chat${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  chatThread: (token: string, id: string, orderId: string) =>
    backendFetch<ChatThread>(`/admin/customer-chat/${id}${query({ orderId })}`, {
      method: "GET",
      accessToken: token,
    }),
  chatSend: (token: string, id: string, body: string, orderId: number | null) =>
    backendFetch<ChatMessage>(`/admin/customer-chat/${id}/messages`, {
      method: "POST",
      body: { body, orderId },
      accessToken: token,
    }),
  chatStatus: (token: string, id: string, status: "open" | "closed") =>
    backendFetch<{ id: string; status: string }>(`/admin/customer-chat/${id}/status`, {
      method: "PUT",
      body: { status },
      accessToken: token,
    }),
  boardOverview: (token: string) =>
    backendFetch<BoardOverview>("/admin/court-dashboard/overview", {
      method: "GET",
      accessToken: token,
    }),
  boardGrid: (token: string, courtId: number, days: number, offset = 0) =>
    backendFetch<BoardGrid>(
      `/admin/court-dashboard/courts/${courtId}/grid${query({ days, offset })}`,
      {
        method: "GET",
        accessToken: token,
      },
    ),
  boardBlock: (
    token: string,
    unitId: number,
    mode: "block" | "unblock",
    slots: { timeSlotId: number; date: string }[],
  ) =>
    backendFetch<{ ok: true; count: number }>(`/admin/court-dashboard/units/${unitId}/${mode}`, {
      body: { slots },
      accessToken: token,
    }),
  boardQuick: (token: string, id: number) =>
    backendFetch<BoardQuick>(`/admin/court-dashboard/bookings/${id}/quick`, {
      method: "GET",
      accessToken: token,
    }),
  boardNote: (token: string, id: number, description: string) =>
    backendFetch<{ ok: true; description: string | null }>(
      `/admin/court-dashboard/bookings/${id}/description`,
      { method: "PUT", body: { description }, accessToken: token },
    ),
  boardStats: (token: string, unitId: number, year?: number) =>
    backendFetch<BoardStats>(`/admin/court-dashboard/units/${unitId}/stats${query({ year })}`, {
      method: "GET",
      accessToken: token,
    }),
  boardPricing: (token: string, unitId: number) =>
    backendFetch<BoardPricing>(`/admin/court-pricing/units/${unitId}`, {
      method: "GET",
      accessToken: token,
    }),
  boardSavePricing: (token: string, unitId: number, body: unknown) =>
    backendFetch<BoardPricing>(`/admin/court-pricing/units/${unitId}`, {
      method: "PUT",
      body,
      accessToken: token,
    }),
  staffScope: (token: string, id: string) =>
    backendFetch<StaffScope>(`/admin/staff-users/${id}/scope`, {
      method: "GET",
      accessToken: token,
    }),
  saveStaffScope: (token: string, id: string, body: StaffScope) =>
    backendFetch<StaffScope>(`/admin/staff-users/${id}/scope`, {
      method: "PUT",
      body,
      accessToken: token,
    }),
  suspendStaff: (token: string, id: string, suspended: boolean) =>
    backendFetch<StaffUser>(`/admin/staff-users/${id}/suspended`, {
      method: "PUT",
      body: { suspended },
      accessToken: token,
    }),
  removeStaff: (token: string, id: string) =>
    backendFetch<{ id: string }>(`/admin/staff-users/${id}`, {
      method: "DELETE",
      accessToken: token,
    }),
  setStaffRoles: (token: string, id: string, roles: string[]) =>
    backendFetch<StaffUser>(`/admin/staff-users/${id}/roles`, {
      method: "PUT",
      body: { roles },
      accessToken: token,
    }),
};
