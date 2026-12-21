/**
 * Dữ liệu API quản trị phòng của backend (`backend/src/rooms/`). Dùng ở server (gọi API) và client
 * (form, danh sách).
 */

export type RoomType = {
  id: number;
  name: string;
  slug: string;
  icon: string | null;
  isActive: boolean;
  sortOrder: number;
  roomCount: number;
};

export type Amenity = Omit<RoomType, "slug"> & { type: string };

export type RoomTypeInput = Pick<RoomType, "name" | "icon" | "isActive" | "sortOrder">;
export type AmenityInput = RoomTypeInput & { type: string };

export type Branch = {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  lodgingType: string | null;
  managerName: string | null;
  /** "HH:MM" */
  checkinTime: string | null;
  checkoutTime: string | null;
  /** Tỉnh/Thành phố và Phường/Xã hiện hành (mã theo provinces.open-api.vn v2), tên chụp lại lúc chọn */
  provinceCode: number | null;
  provinceName: string | null;
  wardCode: number | null;
  wardName: string | null;
  /** Số nhà, tên đường */
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  policy: string | null;
  isActive: boolean;
  roomCount: number;
  updatedAt: string | null;
};

export type BranchInput = Omit<Branch, "id" | "slug" | "roomCount" | "updatedAt">;

export type RoomSummary = {
  id: string;
  name: string;
  slug: string;
  thumbnailColor: string | null;
  branch: { id: number; name: string } | null;
  roomType: { id: number; name: string } | null;
  price: number | null;
  priceUnit: string | null;
  isActive: boolean;
  isTrend: boolean;
  amenityCount: number;
  /** Ảnh bìa (bản 400px), null nếu chưa có ảnh */
  coverUrl: string | null;
  updatedAt: string | null;
};

export type RoomSpecial = { title: string; description: string | null; icon: string | null };

/** Ảnh trong thư viện (media_files): trạng thái xử lý, URL ảnh (file gốc giữ nguyên), thông tin SEO */
/** Cỡ ảnh theo thiết bị (khớp `VARIANT_SIZES` ở backend) */
export type MediaVariantKey = "desktop" | "tablet" | "mobile";

export type MediaVariant = {
  url: string;
  width: number;
  height: number;
  size: number;
  /** Dùng luôn file gốc vì ảnh gốc không rộng hơn cỡ này */
  original: boolean;
};

/** Kết quả tạo kích thước cho một ảnh */
export type MediaVariantResult = {
  id: number;
  created: MediaVariantKey[];
  existing: MediaVariantKey[];
  error: string | null;
  image: MediaImage | null;
};

export type MediaImage = {
  id: number;
  uuid: string;
  jobId: string | null;
  status: "processing" | "completed" | "failed";
  folder: string | null;
  originalName: string | null;
  width: number | null;
  height: number | null;
  urls: { large: string | null; medium: string | null; thumb: string | null };
  /** Kích thước theo thiết bị đã tạo; cỡ chưa tạo là null */
  variants: Record<MediaVariantKey, MediaVariant | null>;
  altText: string | null;
  title: string | null;
  caption: string | null;
  /** Đã gắn vào phòng, bài viết… (false: ảnh chưa dùng, sẽ được dọn khi quá hạn) */
  isUsed: boolean;
  /** Byte của bản lớn (0 khi chưa xử lý xong) */
  size: number;
  checksum: string | null;
  /** Lý do lỗi khi `status = failed` */
  errorMessage: string | null;
  createdAt: string | null;
  /** Có giá trị khi ảnh đang nằm trong thùng rác */
  deletedAt: string | null;
};

/** Ảnh trong danh sách thư viện: thêm người tải lên */
export type MediaListItem = MediaImage & { uploaderName: string | null };

/** Nhóm trạng thái của thư viện ảnh (khớp `MEDIA_FILTERS` ở backend) */
export type MediaFilter = "all" | "used" | "unused" | "processing" | "failed" | "trash";

export type MediaPage = {
  items: MediaListItem[];
  total: number;
  page: number;
  limit: number;
  /** Số ảnh theo từng nhóm trạng thái, cho các thẻ lọc */
  stats: Record<MediaFilter, number>;
};

/** Thư mục ảnh công khai; thư mục con nối với cha bằng `parentId` (danh sách phẳng, cha đứng trước con) */
export type MediaFolder = {
  id: number;
  /** Đoạn đường dẫn của riêng thư mục (không dấu) */
  name: string;
  /** Đường dẫn đầy đủ, vd `rooms/phong-deluxe` (giá trị lọc ảnh và lưu ở ảnh) */
  path: string;
  label: string;
  parentId: number | null;
  /** 1 = thư mục gốc, tối đa 3 */
  depth: number;
  /** Thư mục hệ thống có sẵn, không xoá được */
  system: boolean;
  imageCount: number;
  trashCount: number;
  /** Ảnh trong thư mục này và mọi thư mục con */
  totalCount: number;
  childCount: number;
};

export type MediaFolderBulkResult = {
  deleted: number[];
  skipped: { id: number; code: string; message: string }[];
};

/** Kết quả xoá nhiều ảnh: ảnh nào xoá được, ảnh nào bị bỏ qua và vì sao */
export type MediaBulkResult = {
  deleted: number[];
  skipped: { id: number; code: string; message: string }[];
};

/** Nơi ảnh đang được dùng */
export type MediaUsage = {
  /** Khoá để gỡ ảnh khỏi nơi này */
  key: string;
  kind: "room" | "court" | "category" | "post" | "seo" | "other";
  name: string;
  collection: string;
  position: number;
};

/** Ảnh phòng khi lưu: thứ tự trong mảng = thứ tự hiện, ảnh đầu là ảnh bìa */
export type RoomPhotoInput = Pick<MediaImage, "id" | "altText" | "title" | "caption">;

export type Room = RoomSummary & {
  bedType: string | null;
  areaSqm: number | null;
  shortDescription: string | null;
  description: string | null;
  fullDayPrice: number | null;
  discount: number | null;
  vat: number | null;
  wifi: string | null;
  hotline: string | null;
  address: string | null;
  checkin: string | null;
  checkout: string | null;
  depositOneNight: number | null;
  depositMultiNight: number | null;
  depositMinNights: number | null;
  amenityIds: number[];
  specials: RoomSpecial[];
  photos: MediaImage[];
};

export type RoomInput = {
  name: string;
  branchId: number | null;
  roomTypeId: number | null;
  bedType: string | null;
  areaSqm: number | null;
  shortDescription: string | null;
  description: string | null;
  price: number | null;
  priceUnit: string | null;
  fullDayPrice: number | null;
  discount: number | null;
  vat: number | null;
  wifi: string | null;
  hotline: string | null;
  address: string | null;
  checkin: string | null;
  checkout: string | null;
  depositOneNight: number | null;
  depositMultiNight: number | null;
  depositMinNights: number | null;
  isActive: boolean;
  isTrend: boolean;
  amenityIds: number[];
  specials: RoomSpecial[];
  photos: RoomPhotoInput[];
};

export type RoomList = {
  items: RoomSummary[];
  total: number;
  active: number;
  page: number;
  limit: number;
};

export type RoomStats = {
  total: number;
  active: number;
  hidden: number;
  noBranch: number;
  noPrice: number;
  branches: number;
  emptyBranches: number;
  roomTypes: number;
};

/** Đơn vị giá (`rooms.price_unit`) */
export const PRICE_UNITS = {
  hour: "giờ",
  night: "đêm",
  day: "ngày",
} as const;

/** Số liệu sân cho trang Tổng quan (`GET /admin/court-stats`) */
export type CourtStats = {
  total: number;
  active: number;
  hidden: number;
  noPartner: number;
  noPrice: number;
};

/** Doanh thu và đơn đặt phòng trong kỳ (`GET /admin/revenue`), khớp `RevenueOverview` của backend */
export type RevenueOverview = {
  range: string;
  /** Ngày đầu và cuối của kỳ (YYYY-MM-DD, gồm cả hai đầu) */
  from: string;
  to: string;
  bucket: "hour" | "day" | "month";
  revenue: number;
  prevRevenue: number;
  orders: number;
  prevOrders: number;
  paid: number;
  checkedIn: number;
  staying: number;
  checkedOut: number;
  cancelled: number;
  prevCancelled: number;
  series: { date: string; amount: number }[];
  /** Sân thu nhiều nhất trong kỳ, tối đa 5 */
  topCourts: { id: number; name: string; revenue: number; orders: number }[];
  /** Khách chi nhiều nhất trong kỳ, tối đa 5 */
  topCustomers: { name: string; phone: string; revenue: number; orders: number }[];
};

/** Đặt phòng hôm nay, tin nhắn chưa đọc, nhật ký nhận / trả phòng (`GET /admin/today`) */
export type TodayBooking = {
  id: string;
  orderCode: string | null;
  guest: string;
  room: string;
  branch: string | null;
  checkinAt: string | null;
  checkoutAt: string | null;
  stage: "pending" | "checked_in" | "staying" | "checked_out" | string;
  cancelled: boolean;
  payment: string | null;
};

export type TodayMessage = {
  id: string;
  customer: string;
  preview: string;
  at: string | null;
  unread: number;
};

export type TodayLogEntry = {
  id: string;
  kind: "checkin" | "checkout";
  at: string;
  guest: string;
  room: string;
};

export type TodayOverview = {
  bookings: TodayBooking[];
  bookingTotal: number;
  messages: TodayMessage[];
  unreadTotal: number;
  log: TodayLogEntry[];
};

/** Một đặt phòng trong danh sách (`GET /admin/orders`) */
export type OrderSummary = {
  id: string;
  orderCode: string | null;
  guest: string;
  phone: string | null;
  rooms: string[];
  branch: string | null;
  checkinAt: string | null;
  checkoutAt: string | null;
  amount: number | null;
  stage: string;
  cancelled: boolean;
  payment: string | null;
  createdAt: string | null;
};

export type OrderList = {
  items: OrderSummary[];
  total: number;
  page: number;
  limit: number;
  /** Số đơn theo từng trạng thái, để hiện trên thẻ lọc */
  counts: Record<
    "all" | "pending" | "checked_in" | "staying" | "checked_out" | "cancelled",
    number
  >;
};

/** Đặt phòng tạo thủ công (`POST /admin/orders`) */
export type OrderInput = {
  roomId: string;
  guestName: string;
  guestPhone: string | null;
  /** ISO 8601 có múi giờ */
  checkinAt: string;
  checkoutAt: string;
  /** Tiền phòng; null = lấy giá phòng */
  amount: number | null;
  surcharge: number;
  note: string | null;
  guestCount: number;
  paymentStatus: PaymentStatus;
  /** Bắt buộc khi đã thanh toán hoặc đặt cọc */
  paymentMethod: "cash" | "transfer" | null;
  stage: StayStage;
  /** Thành viên có sẵn, null nếu khách vãng lai */
  customerId: string | null;
  /** Dịch vụ thêm và số lượng */
  services: { serviceId: number; quantity: number }[];
  /** Ảnh CCCD khách #1 đã tải lên (đường dẫn riêng tư backend trả về) */
  cccdFront: string | null;
  cccdBack: string | null;
};

/** Dịch vụ thêm có thể chọn khi tạo đơn */
export type ServiceOption = { id: number; name: string; price: number; unit: string | null };

/** Kết quả tìm thành viên theo tên hoặc số điện thoại */
export type CustomerHit = { id: string; name: string; phone: string };

export type PaymentStatus =
  "pending" | "deposit" | "paid" | "failed" | "cancelled_payment" | "refunded";
export type StayStage = "pending" | "checked_in" | "staying" | "checked_out";

/** Chi tiết một đơn (`GET /admin/orders/:id`) */
export type OrderDetail = {
  id: string;
  orderCode: string | null;
  guestName: string;
  guestPhone: string | null;
  note: string | null;
  guestCount: number | null;
  paymentStatus: PaymentStatus | null;
  stage: StayStage;
  cancelled: boolean;
  branch: { id: number; name: string } | null;
  customerName: string | null;
  room: { id: string; name: string } | null;
  checkinAt: string | null;
  checkoutAt: string | null;
  amount: number;
  surcharge: number;
  total: number;
  createdAt: string | null;
  items: {
    id: string;
    name: string;
    price: number | null;
    checkinAt: string | null;
    checkoutAt: string | null;
  }[];
  payments: {
    kind: string;
    amount: number;
    status: string;
    method: string | null;
    paidAt: string | null;
  }[];
  timeline: { label: string; at: string; amount: number | null }[];
  services: { name: string; price: number; quantity: number; subtotal: number }[];
  /** Ảnh CCCD từng khách (đường dẫn riêng tư, xem qua `/api/admin/cccd?path=`) */
  cccd: { guestIndex: number; front: string | null; back: string | null }[];
  accessCode: {
    code: string;
    status: string;
    validFrom: string | null;
    validUntil: string | null;
  } | null;
};

/** Nội dung lưu khi sửa đơn (`PATCH /admin/orders/:id`) */
export type OrderPatch = {
  guestName: string;
  guestPhone: string | null;
  note: string | null;
  guestCount: number | null;
  paymentStatus: PaymentStatus;
  stage: StayStage;
  roomId: string;
  checkinAt: string;
  checkoutAt: string;
  amount: number;
  surcharge: number;
};

/** Một khung giờ của phòng trong lịch (`GET /admin/rooms/:id/calendar`) */
export type CalendarSlot = {
  id: string;
  start: string;
  end: string;
  overnight: boolean;
  price: number | null;
  /** past = đã bắt đầu nhưng admin vẫn chọn được để nhập đơn bù */
  status: "available" | "booked" | "past";
  startAt: string;
  endAt: string;
};

export type CalendarDay = { date: string; slots: CalendarSlot[] };

export type RoomCalendar = {
  room: { id: string; name: string; price: number | null };
  /** true = phòng chưa cài khung giờ riêng, đang dùng khung giờ mặc định */
  usesDefaultSlots: boolean;
  days: CalendarDay[];
};

/* ---------------- Sân thể thao (`backend/src/courts/`) ---------------- */

export type SportCategory = {
  id: number;
  name: string;
  slug: string;
  icon: string | null;
  description: string | null;
  /** Ảnh của danh mục (bản 400px); null nếu chưa chọn */
  image: { id: number; url: string | null } | null;
  isActive: boolean;
  /** Sân ngoài trời: áp dụng chính sách thời tiết */
  isOutdoor: boolean;
  sortOrder: number;
  courtCount: number;
};
export type SportCategoryInput = Pick<
  SportCategory,
  "name" | "icon" | "description" | "isActive" | "isOutdoor" | "sortOrder"
> & {
  /** Id ảnh trong thư viện; null = bỏ ảnh; bỏ trống khi sửa = giữ ảnh */
  imageId?: number | null;
};

export type CourtAmenity = {
  id: number;
  name: string;
  icon: string | null;
  isActive: boolean;
  sortOrder: number;
  courtCount: number;
};
export type CourtAmenityInput = Pick<CourtAmenity, "name" | "icon" | "isActive" | "sortOrder">;

export type CourtService = {
  id: number;
  name: string;
  description: string | null;
  price: number;
  unit: string | null;
  isActive: boolean;
  sortOrder: number;
  courtCount: number;
  warehouseItemId: number | null;
  warehouseItemName: string | null;
};
export type CourtServiceInput = Pick<
  CourtService,
  "name" | "description" | "price" | "unit" | "isActive" | "sortOrder" | "warehouseItemId"
>;

/** Thứ trong tuần: 1 = Thứ 2 … 7 = Chủ nhật */
export type Weekday = number;

/**
 * Khung giờ của một sân chơi (như `room_time_slots` của 365sport): giờ bắt đầu và kết thúc (phút từ 0 giờ, quá 1440 là khung
 * qua đêm), nhãn tuỳ chọn và MỘT giá cho cả khung. Khách đặt đúng khung này.
 */
export type UnitSlot = {
  /** Mã khung giờ dùng chung; có khi đã lưu */
  id?: number;
  startMinute: number;
  endMinute: number;
  /** Nhãn khung giờ (vd "Ca sáng"); rỗng nếu chưa đặt */
  label?: string | null;
  price: number;
  /** Các ngày bị chặn của khung (YYYY-MM-DD); khi lưu bỏ trống = giữ nguyên */
  blockedDates?: string[];
};

export type CourtUnit = {
  /** Có khi sân chơi đã lưu */
  id?: number;
  name: string;
  slots: UnitSlot[];
  /** Giảm khi đặt đủ mọi khung giờ trong ngày: "10%" hoặc số tiền */
  fullBookingDiscount?: string | null;
  bulkDiscountRules?: BulkDiscountRule[];
};

export type CourtSummary = {
  id: number;
  name: string;
  slug: string;
  category: { id: number; name: string };
  /** Đối tác sở hữu sân (chi nhánh); null = chưa gán */
  partner: { id: string; name: string } | null;
  provinceName: string | null;
  wardName: string | null;
  address: string | null;
  unitCount: number;
  /** Giá thấp nhất ở cột "Cố định"; null khi chưa có giá */
  priceFrom: number | null;
  isActive: boolean;
  isFeatured: boolean;
  amenityCount: number;
  /** Ảnh bìa (bản 400px), null nếu chưa có ảnh */
  coverUrl: string | null;
  updatedAt: string | null;
};

export type Court = CourtSummary & {
  shortDescription: string | null;
  description: string | null;
  provinceCode: number | null;
  wardCode: number | null;
  wifi: string | null;
  hotline: string | null;
  mapUrl: string | null;
  videoUrl: string | null;
  videoRatio: string | null;
  videoTitle: string | null;
  latitude: number | null;
  longitude: number | null;
  sortOrder: number;
  /** Mốc hoàn tiền khi khách huỷ; null = mặc định 70% */
  cancellationTiers: CancellationTier[] | null;
  amenityIds: number[];
  services: { serviceId: number; priceOverride: number | null }[];
  photos: MediaImage[];
  units: (CourtUnit & { id: number })[];
};

export type CourtInput = {
  name: string;
  sportCategoryId: number;
  /** Đối tác sở hữu sân; null = chưa gán */
  partnerId: string | null;
  shortDescription: string | null;
  description: string | null;
  provinceCode: number | null;
  provinceName: string | null;
  wardCode: number | null;
  wardName: string | null;
  address: string | null;
  wifi: string | null;
  hotline: string | null;
  mapUrl: string | null;
  videoUrl: string | null;
  videoRatio: string | null;
  videoTitle: string | null;
  latitude: number | null;
  longitude: number | null;
  isActive: boolean;
  isFeatured: boolean;
  sortOrder: number;
  cancellationTiers: CancellationTier[] | null;
  amenityIds: number[];
  services: { serviceId: number; priceOverride: number | null }[];
  photos: RoomPhotoInput[];
  units: CourtUnit[];
};

export type CourtList = {
  items: CourtSummary[];
  total: number;
  active: number;
  page: number;
  limit: number;
};

/* Đặt sân thể thao (`backend/src/bookings`) */

export type CourtBookingStatus = "pending" | "confirmed" | "completed" | "cancelled" | "no_show";

export type CourtBooking = {
  id: number;
  code: string;
  status: CourtBookingStatus;
  source: "web" | "admin" | "app";
  court: { id: number; name: string; slug: string };
  buyer: { name: string; phone: string; email: string | null };
  slots: {
    id: number;
    unitId: number;
    unitName: string;
    /** YYYY-MM-DD */
    date: string;
    /** Phút từ 0 giờ (6 giờ = 360) */
    startMinute: number;
    endMinute: number;
    price: number;
    status: "active" | "cancelled";
  }[];
  totalAmount: number;
  depositAmount: number;
  paidAmount: number;
  note: string | null;
  adminNote: string | null;
  expiresAt: string | null;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  /** Tổng khoản phát sinh (dịch vụ, phụ thu, giảm giá), đã nằm trong totalAmount */
  /** Biên lai chuyển khoản: null chưa có, pending chờ duyệt, rejected bị từ chối, approved đã duyệt */
  bankTransferStatus: "pending" | "rejected" | "approved" | null;
  /** Đường dẫn ảnh biên lai (riêng tư) */
  paymentProof: string | null;
  extraAmount: number;
  teamName: string | null;
  description: string | null;
  /** Trục thanh toán: chưa thu, thu một phần, đã thu đủ, hoàn tiền chờ xử lý, đã hoàn, không thu (đơn đã huỷ) */
  paymentStatus?: "unpaid" | "partial" | "paid" | "refund_pending" | "refunded" | "none";
  /** Hoa hồng cho người giới thiệu theo tổng tiền hiện tại; null = không có */
  /** Số lần đơn đã được đổi giờ hoặc đổi sân */
  rescheduleCount: number;
  rescheduledAt: string | null;
  /** Chuỗi đặt định kỳ mà đơn thuộc về, nếu có */
  seriesId: number | null;
  /** Cách xử lý do thời tiết xấu (refund hoặc reschedule), nếu có */
  weatherResolution: string | null;
  /** Yêu cầu huỷ của khách (admin duyệt hoặc từ chối); null = chưa từng gửi */
  cancelRequest: {
    status: "pending" | "approved" | "rejected";
    requestedAt: string | null;
    reason: string | null;
    reviewedAt: string | null;
    note: string | null;
  } | null;
  /** Tiền hoàn nếu huỷ ngay bây giờ theo chính sách của chi nhánh (đơn đã xác nhận); null = không áp dụng */
  refundPreview: { percent: number; amount: number } | null;
  payments: {
    id: number;
    kind: "payment" | "refund";
    /** Khoản hoàn chờ xử lý chưa có hình thức */
    method: string | null;
    amount: number;
    status: "pending" | "paid" | "failed" | "cancelled";
    paidAt: string | null;
  }[];
  createdAt: string | null;
};

/** Khoản phát sinh của đơn đặt sân; `amount` có dấu (giảm giá là số âm) */
export type CourtBookingExtra = {
  id: number;
  kind: "service" | "surcharge" | "discount";
  serviceId: number | null;
  label: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  note: string | null;
  voided: boolean;
  createdAt: string | null;
};

/** Dịch vụ của sân có thể thêm vào đơn, kèm giá áp dụng */
export type CourtBookingService = { id: number; name: string; unit: string | null; price: number };

export type CourtBookingList = {
  items: CourtBooking[];
  total: number;
  page: number;
  limit: number;
  /** Số đơn theo trạng thái (không tính bộ lọc trạng thái đang chọn) */
  stats: Partial<Record<CourtBookingStatus, number>>;
  /** Số yêu cầu huỷ đang chờ duyệt trên toàn hệ thống */
  cancelRequestsPending: number;
};

export type CourtAvailabilityCell = {
  start: number;
  end: number;
  /** Giá một giờ (cột gốc) tại ô này; null khi ngoài giờ mở cửa */
  price: number | null;
  /** Khuyến mãi đang áp cho khung này (0 là không giảm); tiền phải trả = price - discount */
  discount?: number;
  state: "free" | "booked" | "held" | "blocked" | "past";
  /** Nhãn khung giờ của bảng giá (vd "Ca sáng"), nếu đã đặt */
  label?: string | null;
};

export type CourtAvailability = {
  court: { id: number; name: string };
  date: string;
  units: {
    id: number;
    name: string;
    cells: CourtAvailabilityCell[];
  }[];
};

export type CourtBookingSlotInput = {
  unitId: number;
  date: string;
  startMinute: number;
  endMinute: number;
};

export type CourtBookingInput = {
  courtId: number;
  slots: CourtBookingSlotInput[];
  buyer: { name: string; phone: string; email: string | null };
  note: string | null;
  adminNote: string | null;
  teamName: string | null;
  description: string | null;
  /** confirmed = xác nhận ngay; pending = chờ cọc (cần depositAmount) */
  status: "confirmed" | "pending";
  depositAmount: number;
  /** Số tiền đã thu ngay */
  paidAmount: number;
  paymentMethod: "cash" | "bank_transfer";
  /** Dịch vụ của sân kèm số lượng */
  services: { serviceId: number; quantity: number }[];
  /** Phụ thu hoặc giảm giá nhập tay */
  adjustments: { kind: "surcharge" | "discount"; label: string; amount: number }[];
  /** Tổng tiền sửa tay; bỏ trống = theo giá tính được */
  totalOverride?: number;
  /** Hoa hồng cho người giới thiệu, phần trăm của tổng tiền */
};

/** Kết quả xem trước giá của đơn tạo tại quầy */
export type CourtPricePreview = {
  slotsTotal: number;
  extraTotal: number;
  total: number;
  extras: {
    kind: "service" | "surcharge" | "discount";
    label: string;
    quantity: number;
    unitPrice: number;
    amount: number;
  }[];
};

/** Đối tác cho ô chọn đối tác khi đặt sân */
export type Partner = { id: string; name: string };

export type CourtCalendarCell = {
  /** Giá của khung giờ này (theo bảng giá) */
  price: number;
  /** Khuyến mãi đang áp cho khung vào ngày này (0 là không giảm); tiền phải trả = price - discount */
  discount?: number;
  state: "free" | "booked" | "held" | "blocked" | "past";
  /** Nhãn khung giờ của bảng giá (vd "Ca sáng"), nếu đã đặt */
  label?: string | null;
};

/** Lưới ngày × khung giờ (mỗi giờ) của một sân chơi (`GET /courts/:courtId/units/:unitId/calendar`) */
export type CourtCalendar = {
  court: { id: number; name: string };
  unit: { id: number; name: string };
  /** Hôm nay theo giờ Việt Nam, YYYY-MM-DD */
  today: string;
  /** `weekday`: 1 (Thứ 2) đến 7 (Chủ nhật) */
  dates: { date: string; weekday: number }[];
  slots: { start: number; end: number; label: string }[];
  /** `cells[ngày][phút bắt đầu]`; không có ô nghĩa là ngày đó không mở khung giờ này */
  cells: Record<string, Record<string, CourtCalendarCell>>;
};

/** Mốc hoàn tiền: huỷ trước `hoursBefore` giờ (tới khung giờ đầu tiên) thì hoàn `refundPercent`% */
export type CancellationTier = { hoursBefore: number; refundPercent: number };

/** Một khoản hoàn tiền của đơn đặt sân (`GET /admin/court-refunds`) */
export type CourtRefund = {
  id: number;
  bookingId: number;
  code: string;
  buyer: { name: string; phone: string };
  court: string;
  amount: number;
  status: "pending" | "paid" | "failed" | "cancelled";
  method: string | null;
  note: string | null;
  cancelledAt: string | null;
  paidAt: string | null;
};

/** Khoá khung giờ / đóng sân tạm (`GET /admin/court-blocks`) */
export type CourtBlock = {
  id: number;
  courtId: number;
  courtName: string;
  /** Rỗng = mọi sân chơi của cơ sở */
  unitId: number | null;
  unitName: string | null;
  dateFrom: string;
  dateTo: string;
  startMinute: number;
  endMinute: number;
  reason: string | null;
  createdAt: string | null;
};

export type CourtBlockList = { items: CourtBlock[] };

export type CourtBlockInput = {
  courtId: number;
  unitId: number | null;
  dateFrom: string;
  dateTo: string;
  startMinute: number;
  endMinute: number;
  reason: string | null;
};

/** Kết quả tạo khoá: kèm số đơn đã đặt nằm trong khoảng khoá (không bị huỷ) */
export type CourtBlockCreated = CourtBlock & { affectedBookings: number };

export type CourtRescheduleSlot = {
  unitId: number;
  unitName: string;
  date: string;
  startMinute: number;
  endMinute: number;
  price: number;
};

/** Kết quả đổi giờ / đổi sân (`POST /admin/court-bookings/:id/reschedule`); `dryRun` chỉ xem trước nên `booking` rỗng */
export type CourtRescheduleResult = {
  dryRun: boolean;
  oldTotal: number;
  newTotal: number;
  /** Khoản đã thu dư ra sau khi tính lại giá, thành khoản hoàn chờ xử lý */
  refundDue: number;
  slots: CourtRescheduleSlot[];
  booking: CourtBooking | null;
};

/** Một buổi của chuỗi đặt định kỳ (mỗi buổi là một đơn đặt sân) */
export type CourtSeriesBooking = {
  id: number;
  code: string;
  date: string;
  startMinute: number;
  endMinute: number;
  status: CourtBookingStatus;
  totalAmount: number;
  paidAmount: number;
  checkedIn: boolean;
};

/** Chuỗi đặt định kỳ (`GET /admin/court-series`); danh sách không kèm `bookings` */
export type CourtSeries = {
  id: number;
  court: { id: number; name: string };
  unit: { id: number; name: string };
  /** 1 = Thứ 2 … 7 = Chủ nhật */
  weekday: number;
  startMinute: number;
  endMinute: number;
  dateFrom: string;
  dateTo: string;
  buyer: { name: string; phone: string; email: string | null };
  note: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string | null;
  counts: { total: number; upcoming: number; cancelled: number };
  nextDate: string | null;
  bookings?: CourtSeriesBooking[];
};

export type CourtSeriesList = { items: CourtSeries[]; total: number; page: number; limit: number };

export type CourtSeriesInput = {
  courtId: number;
  unitId: number;
  startDate: string;
  weeks: number;
  startMinute: number;
  endMinute: number;
  buyer: { name: string; phone: string; email: string | null };
  note: string | null;
  skipUnavailable: boolean;
  dryRun: boolean;
};

/** Kết quả tạo / xem trước chuỗi: từng ngày đặt được (kèm giá) hoặc không (kèm lý do) */
export type CourtSeriesPlan = {
  dryRun: boolean;
  weeks: number;
  available: number;
  unavailable: number;
  /** Tiền dịch vụ thêm của mỗi buổi (đã nằm trong `total`) */
  servicesPerSession?: number;
  total: number;
  dates: { date: string; price: number | null; issue: { code: string; message: string } | null }[];
  series: CourtSeries | null;
};

export type CourtSeriesCancelResult = { cancelled: number; refundDue: number; series: CourtSeries };

/** Sự kiện thời tiết xấu của một sân (`GET /admin/court-weather`) */
/** Đơn có áp dụng được chính sách thời tiết không (`GET /admin/court-bookings/:id/weather`) */
export type CourtBookingWeather = {
  eligible: boolean;
  /** Lý do không áp dụng được */
  reason: string | null;
  resolution: string | null;
  /** Số tiền được hoàn nếu hoàn tiền do thời tiết: 100% số đã thu */
  refundAmount: number;
};

export type CourtRefundList = {
  items: CourtRefund[];
  total: number;
  page: number;
  limit: number;
  /** Tổng các khoản đang chờ hoàn (không phụ thuộc bộ lọc) */
  pendingCount: number;
  pendingAmount: number;
};

/** Một khách ở danh sách (`GET /admin/customer-accounts`) */
export type AdminCustomer = {
  id: string;
  name: string | null;
  phone: string;
  status: string;
  totalSpending: number;
  noShowCount: number;
  bookingCount: number;
  createdAt: string | null;
  /** Có giá trị khi khách đã bị xoá (chỉ thấy ở bộ lọc "Đã xoá") */
  deletedAt: string | null;
};

export type AdminCustomerList = {
  items: AdminCustomer[];
  total: number;
  page: number;
  limit: number;
  counts: { all: number; inactive: number; deleted: number };
};

/** Hồ sơ một khách (`GET /admin/customer-accounts/:id`); không có ảnh CCCD, chỉ cho biết đã có giấy tờ hay chưa */
export type AdminCustomerDetail = {
  id: string;
  name: string | null;
  phone: string;
  phoneVerified: boolean;
  status: string;
  dateOfBirth: string | null;
  province: string | null;
  membershipTier: string | null;
  membershipTierId: number | null;
  loyaltyPoints: number;
  noShowCount: number;
  /** Trình độ chung (beginner, intermediate, advanced, pro) và theo từng môn */
  skillLevel: string | null;
  sportLevels: Record<string, string>;
  totalSpending: number;
  hasCccd: boolean;
  createdAt: string | null;
  bookingCount: number;
  companions: { id: number; name: string | null; hasCccd: boolean }[];
  bookings: {
    id: number;
    code: string;
    court: string;
    status: CourtBookingStatus;
    totalAmount: number;
    paidAmount: number;
    createdAt: string | null;
  }[];
};

/* Bảng giá nâng cao (`backend/src/bookings/price-boards.*`) */

export type PriceBoardScope = "units" | "courts" | "partner";
export type PriceBoardState = "off" | "expired" | "waiting" | "running";

/** Một bảng giá nâng cao: điều chỉnh giá theo khoảng ngày, thứ và độ ưu tiên */
export type PriceBoard = {
  id: number;
  /** Số khung giờ có giá riêng (bảng tạo từ mẫu giá); 0 = chỉ điều chỉnh % hoặc tiền */
  sheetSlots?: number;
  name: string;
  note: string | null;
  presetCode: string | null;
  scope: PriceBoardScope;
  partner: { id: string; name: string } | null;
  courts: { id: number; name: string }[];
  units: { id: number; name: string; courtName: string }[];
  /** YYYY-MM-DD; null = không giới hạn */
  startDate: string | null;
  endDate: string | null;
  /** 1 = Thứ 2 … 7 = Chủ nhật; null = mọi ngày */
  weekdays: number[] | null;
  priority: number;
  isActive: boolean;
  type: "percentage" | "fixed";
  value: number;
  /** Chỉ điều chỉnh các khung giờ này (mã khung giờ); null = mọi khung giờ */
  timeslotIds: number[] | null;
  state: PriceBoardState;
  createdAt: string | null;
};

export type PriceBoardList = { items: PriceBoard[]; total: number; page: number; limit: number };

export type PriceBoardPreset = {
  code: "weekend" | "holiday" | "low_hours" | "opening";
  name: string;
  description: string;
  tags: string[];
  scope: PriceBoardScope;
  priority: number;
  weekdays: number[] | null;
  type: "percentage" | "fixed";
  value: number;
  ranges: { startMinute: number; endMinute: number }[] | null;
  requiresDates: boolean;
};

export type PriceBoardInput = {
  name: string;
  note: string | null;
  scope: PriceBoardScope;
  partnerId?: string;
  courtIds: number[];
  unitIds: number[];
  startDate: string | null;
  endDate: string | null;
  weekdays: number[] | null;
  priority: number;
  isActive: boolean;
  type: "percentage" | "fixed";
  value: number;
  /** Chỉ điều chỉnh các khung giờ này (mã khung giờ); null = mọi khung giờ */
  timeslotIds: number[] | null;
  presetCode?: PriceBoardPreset["code"];
};

/** Kết quả xem trước một bảng giá: từng sân chơi bị ảnh hưởng và các bảng bị trùng */
export type PriceBoardPreview = {
  units: {
    unitId: number;
    unitName: string;
    courtName: string;
    state: "applied" | "waiting" | "overridden" | "off" | "unmatched";
    sampleDate?: string;
    sampleMinute?: number;
    /** Rỗng khi bảng ghi đè mở giờ mà bảng giá của sân không có giá */
    basePrice?: number | null;
    adjustedPrice?: number | null;
    overriddenBy?: { id: number; name: string } | null;
  }[];
  conflicts: { id: number; name: string; priority: number }[];
  summary: { applied: number; waiting: number; overridden: number; off: number; unmatched: number };
};

/** Mẫu giá: bộ khung giờ và giá dựng sẵn; `isSystem` là mẫu hệ thống dùng chung */
export type PriceTemplate = {
  id: number;
  name: string;
  note: string | null;
  isActive: boolean;
  sortOrder: number;
  isSystem: boolean;
  partner: { id: string; name: string } | null;
  sourceTemplateId: number | null;
  slots: UnitSlot[];
  updatedAt: string | null;
};

export type PriceTemplateInput = {
  name: string;
  note: string | null;
  isActive: boolean;
  sortOrder: number;
  partnerId: string | null;
  slots: UnitSlot[];
};

export type PriceLogSource = "manual" | "template" | "board";

/** Một dòng nhật ký đổi giá; `changedBy` rỗng là hệ thống tự thực hiện */
export type PriceLog = {
  id: number;
  source: PriceLogSource;
  courtId: number | null;
  courtName: string | null;
  unitId: number | null;
  unitName: string | null;
  boardId: number | null;
  note: string | null;
  changedBy: string | null;
  createdAt: string;
};

export type PriceLogList = { items: PriceLog[]; total: number };
/** Mã khuyến mãi trong admin (chỉ đọc); `listed` = có hiện ở trang /khuyen-mai/ của khách */
export type AdminPromotion = {
  id: number;
  code: string;
  name: string;
  type: "percentage" | "fixed";
  value: number;
  usageLimit: number | null;
  usedCount: number;
  startAt: string;
  endAt: string | null;
  isActive: boolean;
  /** Tên sân khi mã chỉ áp cho một sân; null là mọi sân */
  courtName: string | null;
  status: "running" | "upcoming" | "expired" | "exhausted" | "inactive";
  listed: boolean;
};

/** Tài khoản ngân hàng nhận tiền chuyển khoản (VietQR) của một đối tác */
export type BankAccount = {
  id: number;
  partner: { id: string; name: string };
  bankCode: string;
  bankBin: string;
  accountNumber: string;
  accountHolder: string;
  note: string | null;
  isActive: boolean;
  updatedAt: string | null;
};

export type BankAccountInput = {
  partnerId: string;
  bankCode: string;
  bankBin: string;
  accountNumber: string;
  accountHolder: string;
  note: string | null;
  isActive: boolean;
};

/** Khung giờ dùng chung (hệ thống hoặc của đối tác) để chọn khi điều chỉnh giá theo khung giờ */
export type TimeSlotOption = {
  id: number;
  partnerId: string | null;
  startMinute: number;
  endMinute: number;
  label: string | null;
};

/** Mã giảm giá đặt sân */
export type CourtCoupon = {
  id: number;
  code: string;
  name: string;
  description: string | null;
  type: "percentage" | "fixed";
  value: number;
  applyType: "all_courts" | "specific_court" | "specific_slot";
  courtId: number | null;
  courtName?: string | null;
  timeSlotIds: number[];
  minOrderValue: number | null;
  maxDiscount: number | null;
  usageLimit: number | null;
  usedCount: number;
  startAt: string | null;
  endAt: string | null;
  isActive: boolean;
  customerId: string | null;
  assignedCustomerIds: string[];
};

export type CourtCouponInput = {
  code: string;
  name: string;
  description: string | null;
  type: "percentage" | "fixed";
  value: number;
  applyType: "all_courts" | "specific_court" | "specific_slot";
  courtId: number | null;
  timeSlotIds: number[];
  minOrderValue: number | null;
  maxDiscount: number | null;
  usageLimit: number | null;
  startAt: string;
  endAt: string | null;
  isActive: boolean;
  customerId: string | null;
};

/** Quy tắc giảm theo số khung giờ đặt của một sân chơi */
export type BulkDiscountRule = { slots: number; discount: number };

/** Khuyến mãi theo khung giờ */
export type CourtPromotion = {
  id: number;
  name: string;
  description: string | null;
  labelClient: string | null;
  image: { id: number; url: string | null } | null;
  type: "percentage" | "fixed" | "increase_percentage" | "increase_fixed";
  value: number;
  startAt: string;
  endAt: string;
  isActive: boolean;
  days: number[];
  excludedDates: string[];
  timeRanges: { start: string; end: string }[];
  courtId: number | null;
  courtName: string | null;
  unitIds: number[];
  timeSlotIds: number[];
  slotCount: number;
};

export type CourtPromotionInput = {
  name: string;
  description: string | null;
  labelClient: string | null;
  imageId: number | null;
  type: CourtPromotion["type"];
  value: number;
  startAt: string;
  endAt: string;
  isActive: boolean;
  days: number[];
  excludedDates: string[];
  timeRanges: { start: string; end: string }[];
  courtId: number;
  unitIds: number[];
  timeSlotIds: number[];
};

/** Báo cáo đặt sân (`GET /admin/court-reports/*`) */
export type ReportPeriod = { start: string; end: string };

export type CourtRevenueReport = {
  period: ReportPeriod;
  courts: {
    courtId: number;
    courtName: string;
    salesCount: number;
    /** Doanh thu gồm tiền đơn đặt sân đã thu và gói nhiều buổi đã bán trong kỳ */
    revenue: number;
    bookingRevenue?: number;
    packageRevenue?: number;
  }[];
  /** Chi phí vật tư là số lượng xuất kho nhân đơn giá vật tư; lợi nhuận là doanh thu trừ chi phí vật tư */
  total: {
    salesCount: number;
    revenue: number;
    /** Phần doanh thu từ gói nhiều buổi đã bán (đã nằm trong `revenue`) */
    packageRevenue?: number;
    expense: number;
    profit: number;
  };
};

export type CourtBookingReport = {
  period: ReportPeriod;
  bookingsOverTime: { date: string; count: number }[];
  topStaff: { userId: string | null; name: string; bookingsCount: number }[];
  cancellation: {
    totalBookings: number;
    paymentExpiredCount: number;
    cancelledCount: number;
    noShowCount: number;
    stayedCount: number;
    cancelledRatePct: number;
  };
};

export type CourtEndOfDayReport = {
  period: ReportPeriod;
  summary: { thu: number; chi: number; thuChi: number; expense: number; profit: number };
  paymentMethods: { cash: number; transfer: number };
  salesSummary: { totalOrders: number; totalRevenue: number; totalActualCollected: number };
};

/** Báo cáo khách hàng (`GET /admin/court-reports/customers`) */
export type CourtCustomerReport = {
  period: ReportPeriod;
  newCustomers: number;
  activeCustomers: number;
  repeatCustomers: number;
  repeatRatePct: number;
  memberOrders: number;
  guestOrders: number;
  guestRatePct: number;
  topCustomers: {
    customerId: string | null;
    name: string;
    phone: string | null;
    ordersCount: number;
    spent: number;
  }[];
  byTier: { tier: string; customers: number }[];
};

/** Báo cáo sân: công suất và xếp hạng (`GET /admin/court-reports/courts`) */
export type CourtOccupancyReport = {
  period: ReportPeriod;
  courts: {
    rank: number;
    courtId: number;
    courtName: string;
    ordersCount: number;
    revenue: number;
    slotsBooked: number;
    slotsAvailable: number;
    occupancyPct: number;
  }[];
  total: { slotsBooked: number; slotsAvailable: number; occupancyPct: number };
  peakHours: { startMinute: number; slotsBooked: number }[];
};

/** Báo cáo lễ tân (`GET /admin/court-reports/reception`) */
export type CourtReceptionReport = {
  period: ReportPeriod;
  noShowCount: number;
  totalCheckIns: number;
  totalCheckOuts: number;
  staff: { userId: string | null; name: string; checkIns: number; checkOuts: number }[];
};

/** Báo cáo tài chính (`GET /admin/court-reports/finance`) */
export type CourtFinanceReport = {
  period: ReportPeriod;
  summary: { thu: number; chi: number; net: number; expense: number; profit: number };
  /** Chi phí vật tư xuất kho trong kỳ theo nhóm vật tư */
  expenseByCategory: { name: string; amount: number }[];
  series: { date: string; thu: number; chi: number; expense: number }[];
  discounts: { promotion: number; system: number; coupon: number };
  receivable: number;
  pendingBookings: { count: number; amount: number };
  pendingRefunds: { count: number; amount: number };
};

/** Nhật ký thao tác của quản trị (`GET /admin/audit-logs`) */
export type AuditLogItem = {
  id: number;
  userId: string;
  userName: string;
  userEmail: string;
  role: string;
  action: "create" | "update" | "delete" | string;
  module: string;
  targetId: string | null;
  targetLabel: string | null;
  oldValues: unknown;
  newValues: unknown;
  ip: string | null;
  createdAt: string;
};

export type AuditLogList = {
  items: AuditLogItem[];
  total: number;
  page: number;
  limit: number;
  modules: string[];
};

/** Thông tin chuyển khoản VietQR của một đơn (`GET /admin/court-bookings/:id/transfer`) */
export type CourtBookingTransfer = {
  bankName: string | null;
  bankBin: string;
  accountNumber: string;
  accountHolder: string;
  amount: number;
  content: string;
  /** Rỗng khi sân chỉ nhận qua PayOS */
  qrUrl: string;
  dueBy: string | null;
  payos?: boolean;
};

/** Link thanh toán PayOS của đơn (`POST /admin/court-bookings/:id/payos`) */
export type CourtBookingPayosLink = {
  orderCode: number;
  amount: number;
  checkoutUrl: string;
  qrCode: string | null;
  expiresAt: string | null;
};

/** Giao dịch thanh toán hoặc hoàn tiền của đơn đặt sân (`GET /admin/court-payments`) */
export type CourtPaymentRow = {
  id: number;
  bookingId: number;
  bookingCode: string;
  buyer: string;
  court: string;
  kind: "payment" | "refund";
  method: "cash" | "bank_transfer" | null;
  amount: number;
  status: "pending" | "paid" | "failed";
  providerRef: string | null;
  note: string | null;
  paidAt: string | null;
  createdAt: string | null;
};

export type CourtPaymentList = {
  items: CourtPaymentRow[];
  total: number;
  page: number;
  limit: number;
  paidTotal: number;
};

/** Yêu cầu hoá đơn VAT của đơn đặt sân (`GET /admin/court-invoices`) */
export type CourtInvoiceRequest = {
  id: number;
  bookingId: number;
  bookingCode: string;
  buyer: string;
  totalAmount: number;
  companyName: string;
  taxCode: string;
  address: string;
  email: string;
  note: string | null;
  status: "pending" | "issued" | "rejected";
  invoiceNumber: string | null;
  invoiceFile: string | null;
  issuedAt: string | null;
  rejectReason: string | null;
  createdAt: string;
};

export type CourtInvoiceList = {
  items: CourtInvoiceRequest[];
  total: number;
  page: number;
  limit: number;
  pending: number;
};

/** Đánh giá của khách về chi nhánh (`GET /admin/court-ratings`) */
export type CourtRating = {
  id: number;
  courtId: number;
  courtName: string;
  customerName: string | null;
  customerPhone: string | null;
  star: number;
  comment: string | null;
  hidden: boolean;
  reply: string | null;
  repliedAt: string | null;
  createdAt: string;
};

export type CourtRatingList = {
  items: CourtRating[];
  total: number;
  hidden: number;
  unanswered: number;
  page: number;
  limit: number;
};

/** Gói nhiều buổi bán sẵn (`GET /admin/court-packages/plans`) */
export type CourtPackagePlan = {
  id: number;
  courtId: number;
  courtName: string;
  unitIds: number[];
  name: string;
  sessionsCount: number;
  price: number;
  validityDays: number | null;
  isActive: boolean;
};

export type CourtPackagePlanInput = {
  courtId: number;
  unitIds: number[];
  name: string;
  sessionsCount: number;
  price: number;
  validityDays: number | null;
  isActive: boolean;
};

/** Gói khách đã mua (`GET /admin/court-packages/sold`) */
export type CourtCustomerPackage = {
  id: number;
  planId: number | null;
  courtId: number;
  courtName: string;
  unitIds: number[];
  name: string;
  buyerName: string;
  buyerPhone: string;
  sessionsTotal: number;
  sessionsRemaining: number;
  pricePaid: number;
  purchasedAt: string;
  expiresAt: string | null;
  saleChannel: string;
  valid: boolean;
};

/** Một lượt trừ buổi của gói đã bán (`GET /admin/court-packages/sold/:id/redemptions`) */
export type PackageRedemption = {
  id: number;
  redeemedAt: string;
  refunded: boolean;
  bookingCode: string;
  slot: { date: string; label: string } | null;
};

export type CourtCustomerPackageList = {
  items: CourtCustomerPackage[];
  total: number;
  page: number;
  limit: number;
};

/** Vai trò và quyền (như Shield của 365sport): `permissions` là tên quyền dạng `view_any_court_booking` */
export type AdminRole = {
  id: number;
  name: string;
  /** Vai trò toàn quyền (ADMIN_ROLES), không sửa quyền */
  full: boolean;
  users: number;
  permissions: string[];
};
export type PermissionCatalog = {
  actions: { key: string; label: string }[];
  modules: { key: string; label: string }[];
};
export type StaffUser = {
  id: string;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  suspended: boolean;
  courtCount: number;
  onlyOwnBookings: boolean;
  roles: string[];
  profile: {
    employeeCode: string | null;
    hireDate: string | null;
    gender: "male" | "female" | "other" | null;
    address: string | null;
  };
};
/** Bố cục kéo thả của một trang website (`GET /admin/site-layouts/:page`) */
export type LayoutSection = { key: string; enabled: boolean };
export type LayoutAdmin = {
  page: string;
  label: string;
  pages: { key: string; label: string }[];
  catalog: { key: string; label: string; description: string; canHide: boolean }[];
  /** `false`: trang chỉ bật hoặc tắt thành phần, không kéo đổi thứ tự */
  sortable: boolean;
  sections: LayoutSection[];
  /** Admin đã lưu cấu hình (false là đang dùng thứ tự mặc định) */
  customized: boolean;
  updatedAt: string | null;
};

/** Chuông thông báo của admin, đối tác, nhân viên (`GET /admin/me/notifications`) */
export type AdminNotification = {
  id: string;
  title: string;
  body: string;
  level: "info" | "success" | "warning" | "danger";
  url: string | null;
  read: boolean;
  createdAt: string | null;
};
export type NotificationFeed = { unread: number; items: AdminNotification[] };

/** Quyền của tài khoản admin đang đăng nhập; `full` là toàn quyền */
export type MyPermissions = { full: boolean; permissions: string[] };

/** Đơn khách mua gói bằng QR (`GET /admin/court-package-orders`) */
export type CourtPackageOrder = {
  id: number;
  code: string;
  courtName: string;
  name: string;
  sessionsCount: number;
  amount: number;
  status: "pending" | "paid" | "expired" | "cancelled";
  expiresAt: string;
  paidAt: string | null;
  buyerName: string;
  buyerPhone: string;
  createdAt: string;
  bankTransferStatus: "pending" | "rejected" | "approved" | null;
  /** Đường dẫn ảnh biên lai (riêng tư) */
  paymentProof: string | null;
};
export type CourtPackageOrderList = {
  items: CourtPackageOrder[];
  total: number;
  page: number;
  limit: number;
};

/** Hạng thành viên (`/admin/membership-tiers`): mã chào mừng cấp riêng cho khách khi vào hạng */
export type MembershipTier = {
  id: number;
  name: string;
  description: string | null;
  color: string;
  sortOrder: number;
  minSpending: number;
  welcomeCoupon: {
    prefix: string | null;
    type: "percentage" | "fixed";
    value: number;
    days: number;
    usageLimit: number | null;
  };
  isActive: boolean;
  customers: number;
  /** Mã giảm giá có sẵn gắn thêm cho hạng */
  couponIds: number[];
};

/** Điểm thưởng của một khách và nhật ký đổi hạng (`GET /admin/customer-accounts/:id/loyalty`) */
export type LoyaltyTransaction = {
  id: number;
  type: "earn" | "revoke" | "redeem" | "adjust";
  points: number;
  balanceAfter: number;
  couponCode: string | null;
  note: string | null;
  createdAt: string;
};
export type CustomerLoyalty = {
  balance: number;
  transactions: LoyaltyTransaction[];
  tierLogs: {
    id: number;
    from: string | null;
    to: string;
    reason: "registration" | "spending_upgrade" | "manual";
    spendingAtChange: number;
    createdAt: string | null;
  }[];
};

/** Đối soát hoa hồng theo tháng (`/admin/court-settlements`, `partner/settlements`) */
export type CourtSettlement = {
  id: number;
  partnerId: string;
  partnerName: string;
  month: string;
  orderCount: number;
  grossRevenue: number;
  refunds: number;
  netRevenue: number;
  commissionRate: number;
  commissionAmount: number;
  adjustmentAmount: number;
  adjustmentNote: string | null;
  amountDue: number;
  status: "pending" | "paid";
  paidAt: string | null;
  paymentMethod: string | null;
  paymentReference: string | null;
};
export type CourtSettlementList = {
  items: CourtSettlement[];
  total: number;
  page: number;
  limit: number;
  pendingAmount: number;
};
/** Hoa hồng từng đối tác trong một tháng cho trang Tổng quan (`GET /admin/court-settlements/summary`) */
export type CommissionSummary = {
  month: string;
  rows: {
    partnerId: string;
    partnerName: string;
    revenue: number;
    rate: number;
    commission: number;
  }[];
  totalRevenue: number;
  totalCommission: number;
};
export type PartnerCommissionRate = { id: string; name: string; rate: string };

/** Gói dịch vụ thuê bao của đối tác (`/admin/subscription-plans`, `partner/subscription`) */
export type SubscriptionPlan = {
  id: number;
  slug: string;
  isHighlighted: boolean;
  extraFeatures: string[];
  landingAddonPrice: number | null;
  name: string;
  description: string | null;
  priceVnd: number;
  periodMonths: number;
  trialMonths: number;
  periodDiscounts: Record<string, number>;
  isDefault: boolean;
  isActive: boolean;
  sortOrder: number;
  maxBranches?: number | null;
  features?: string[];
  featureLabels?: string[];
  periods: {
    periods: number;
    months: number;
    originalVnd: number;
    discountPercent: number;
    amountVnd: number;
  }[];
};
export type SubscriptionPayment = {
  id: number;
  code: string;
  partnerId: string;
  partnerName: string;
  planName: string;
  amount: number;
  months: number;
  status: "pending" | "paid" | "cancelled" | "expired";
  source: string;
  isRenewal: boolean;
  note: string | null;
  paidAt: string | null;
  extendsTo: string | null;
  createdAt: string | null;
  dueBy: string | null;
  transfer: {
    bankName: string | null;
    bankBin: string;
    accountNumber: string;
    accountHolder: string;
    amount: number;
    content: string;
    qrUrl: string;
  } | null;
};
export type SubscriptionPaymentList = {
  items: SubscriptionPayment[];
  total: number;
  page: number;
  limit: number;
};
export type PartnerSignup = {
  id: string;
  name: string;
  partnerType: string;
  representativeName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  status: "pending" | "approved" | "rejected";
  note: string | null;
  submittedAt: string | null;
  verifiedAt: string | null;
  planName: string | null;
  expiresAt: string | null;
};
export type PartnerSignupList = {
  items: PartnerSignup[];
  total: number;
  pending: number;
  page: number;
  limit: number;
};
export type PartnerSignupApproved = {
  ok: true;
  phone: string;
  password: string;
  trialMonths: number;
  planName: string;
};
export type PartnerProfile = {
  id: string;
  name: string;
  partnerType: string;
  phone: string | null;
  email: string | null;
  isActive: boolean;
  representativeName: string | null;
  representativePosition: string | null;
  representativeDob: string | null;
  representativeIdNumber: string | null;
  representativeIdIssuedAt: string | null;
  representativeIdIssuedPlace: string | null;
  /** Đường dẫn ảnh CCCD hai mặt (riêng tư, xem qua `/api/admin/cccd?path=`) */
  representativeIdFront: string | null;
  representativeIdBack: string | null;
  representativePhoneSecondary: string | null;
  legalName: string | null;
  taxCode: string | null;
  businessLicenseDate: string | null;
  businessLicenseIssuer: string | null;
  address: string | null;
  bankName: string | null;
  bankBranch: string | null;
  bankAccountNumber: string | null;
  bankAccountHolder: string | null;
  /** Cách thu tiền đặt sân: payos | bank_transfer_sepay | bank_transfer_manual; null = chưa chọn */
  paymentMethodPreference: string | null;
  /** Giảm giá khách quen riêng của đối tác; null = theo cài đặt chung */
  loyaltyDiscountEnabled: boolean | null;
  loyaltyDiscountRate2ndOrder: number | null;
  loyaltyDiscountRate3rdPlus: number | null;
  verifiedAt: string | null;
  planName: string | null;
  expiresAt: string | null;
  /** Số sân đang có (chưa xoá) của đối tác */
  courtCount: number;
};
/** Một dòng lịch sử hồ sơ đối tác (đổi trạng thái duyệt, bật hoặc tạm dừng hoạt động) */
/** Tài liệu riêng tư của đối tác: thẻ ngân hàng, xác minh doanh nghiệp, hợp đồng đã ký */
export type PartnerDocument = {
  id: number;
  kind: "bank_card" | "verification" | "contract";
  name: string;
  path: string;
  createdAt: string;
};
export type PartnerHistoryItem = {
  id: number;
  fromStatus: string | null;
  toStatus: string;
  note: string | null;
  changedBy: string | null;
  createdAt: string | null;
};
export type PartnerHistory = { createdAt: string | null; items: PartnerHistoryItem[] };
/** Khoá PayOS riêng của đối tác nhìn từ admin; không bao giờ có khoá bí mật */
export type PartnerPayosAdmin = {
  configured: boolean;
  isActive: boolean;
  clientIdHint: string | null;
  platformFallback: boolean;
  updatedAt: string | null;
  lastPaidAt: string | null;
  paidLinks: number;
  pendingLinks: number;
};
export type PartnerProfileList = {
  items: PartnerProfile[];
  total: number;
  page: number;
  limit: number;
};
export type PartnerUser = {
  id: string;
  fullName: string | null;
  phone: string | null;
  email: string | null;
  isOwner: boolean;
  createdAt: string | null;
};
export type ContractVersion = {
  id: number;
  versionLabel: string;
  kind: "contract" | "appendix" | "renewal" | "termination";
  changeNote: string | null;
  contentHash: string;
  integrityOk: boolean;
  status: string;
  signingToken: string;
  partnerSignedAt: string | null;
  partnerSignedByName: string | null;
  partnerSignedIp: string | null;
  platformSignedAt: string | null;
  createdAt: string | null;
};
export type ContractShareLink = {
  id: number;
  versionId: number;
  versionLabel: string;
  token: string;
  hasPassword: boolean;
  expiresAt: string | null;
  maxDownloads: number | null;
  viewCount: number;
  revokedAt: string | null;
  createdAt: string | null;
};
export type PartnerContract = {
  terms: {
    contractCode: string | null;
    contractType: string | null;
    contractStatus: "draft" | "active" | "expired" | "terminated";
    signedAt: string | null;
    expiresAt: string | null;
    commissionRate: string | null;
    paymentCycle: "weekly" | "biweekly" | "monthly";
    cancellationPolicy: string | null;
  };
  versions: ContractVersion[];
  links: ContractShareLink[];
};
export type ContractPublicView = {
  partnerName: string;
  versionLabel: string;
  kind: string;
  content: string | null;
  contentHash: string;
  partnerSignedAt: string | null;
  platformSignedAt?: string | null;
  partnerSignedByName?: string | null;
  representativeName?: string | null;
  integrityOk?: boolean;
};
export type EscrowOverviewItem = {
  id: string;
  name: string;
  balance: number;
  minAmount: number | null;
  shortfall: number;
  enforcedFrom: string | null;
  topupDueAt: string | null;
  suspendedAt: string | null;
  terminatedAt: string | null;
};
export type EscrowOverview = {
  items: EscrowOverviewItem[];
  total: number;
  page: number;
  limit: number;
  totalBalance: number;
};
export type EscrowDeduction = {
  id: number;
  type: string;
  caseCode: string | null;
  amount: number;
  finalAmount: number | null;
  status: "pending" | "disputed" | "applied" | "waived" | "cancelled" | "reversed";
  isUrgent: boolean;
  reason: string;
  orderCode: string | null;
  respondBy: string | null;
  disputeReason: string | null;
  resolution: string | null;
  resolutionNote: string | null;
  appliedAt: string | null;
  createdAt: string | null;
};
export type EscrowDetail = {
  settings: Omit<EscrowOverviewItem, "id" | "name">;
  deposits: {
    id: number;
    transactionCode: string;
    amount: number;
    status: string;
    bankReference: string | null;
    paidAt: string | null;
  }[];
  deductions: EscrowDeduction[];
  entries: {
    id: number;
    type: string;
    amount: number;
    balanceAfter: number;
    reason: string | null;
    reference: string | null;
    createdAt: string | null;
  }[];
};
export type RefundClaim = {
  id: number;
  partnerId: string;
  partnerName: string;
  orderCode: string;
  amount: number;
  reason: string;
  status: "open" | "resolved" | "cancelled";
  overdue: boolean;
  requestedAt: string | null;
  dueAt: string | null;
  resolvedAt: string | null;
  refundMethod: string | null;
  refundedAmount: number | null;
  refundNote: string | null;
};
export type RefundClaimList = {
  items: RefundClaim[];
  total: number;
  page: number;
  limit: number;
  open: number;
  overdue: number;
};
export type IntegrationField = {
  key: string;
  label: string;
  kind: "text" | "secret" | "select" | "textarea";
  hint: string | null;
  options: { value: string; label: string }[] | null;
  /** Nơi lấy giá trị đang dùng: admin đã nhập, biến môi trường, hoặc chưa cấu hình */
  source: "admin" | "env" | null;
  hasValue: boolean;
  /** Giá trị hiện tại; khoá bí mật luôn là null */
  value: string | null;
};
export type IntegrationGroup = {
  key: string;
  tab: string;
  title: string;
  description: string;
  fields: IntegrationField[];
};
export type AppBanner = {
  id: number;
  title: string | null;
  description: string | null;
  url: string | null;
  imageId: number | null;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
};
export type AppBannerList = { items: AppBanner[]; total: number; page: number; limit: number };
export type AppPopup = {
  id: number;
  url: string | null;
  imageId: number | null;
  imageUrl: string | null;
  sortOrder: number;
};
export type AppPageLayout = "horizontal_scroll" | "grid" | "list";
type AppPageListBlock = {
  title: string | null;
  subtitle: string | null;
  layout: AppPageLayout;
  showArrow: boolean;
  viewAllUrl: string | null;
  limit: number;
};
export type AppPageBlock =
  | { type: "banner"; bannerIds: number[] }
  | (AppPageListBlock & {
      type: "court_list";
      source: "fixed" | "featured" | "by_region";
      courtIds: number[];
    })
  | (AppPageListBlock & { type: "promotion_list" });
export type AppPage = {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  isActive: boolean;
  blocks: AppPageBlock[];
  updatedAt: string | null;
};
export type AppPageList = { items: AppPage[]; total: number; page: number; limit: number };
export type AppPageOptions = {
  banners: { id: number; title: string; isActive: boolean }[];
  courts: { id: number; name: string }[];
};
/** Kết quả tạo đối tác: mật khẩu tạm của tài khoản chủ chỉ hiện một lần */
export type PartnerCreated = {
  ok: true;
  id: string;
  phone: string;
  password: string;
  trialMonths: number;
  planName: string;
};
export type PartnerPasswordReset = { ok: true; phone: string | null; password: string };
/** Gói của đối tác đang đăng nhập (`partner/subscription`) */
export type PartnerSubscriptionInfo = {
  subscription: {
    plan: SubscriptionPlan;
    state: "trial" | "active" | "expired" | "cancelled";
    isTrial: boolean;
    startedAt: string | null;
    expiresAt: string | null;
    daysLeft: number | null;
    autoRenew: boolean;
  } | null;
  payments: SubscriptionPayment[];
  plans: SubscriptionPlan[];
};

/** Cấu hình giới thiệu bạn bè (`GET /admin/referrals/settings`) */
export type ReferralSettings = {
  enabled: boolean;
  couponType: "percentage" | "fixed";
  refereeValue: number;
  referrerValue: number;
  maxDiscount: number | null;
  minOrderValue: number | null;
  validityDays: number;
};

/** Người được giới thiệu (`GET /admin/referrals`) */
export type ReferralList = {
  total: number;
  page: number;
  limit: number;
  summary: { all: number; rewarded: number };
  items: {
    id: number;
    referrerName: string | null;
    referrerPhone: string;
    refereeName: string | null;
    refereePhone: string;
    code: string;
    status: "joined" | "rewarded";
    createdAt: string | null;
    rewardedAt: string | null;
  }[];
};

export type CmsPaged<T> = { items: T[]; total: number; page: number; limit: number };
export type CmsMenuRow = {
  id: number;
  name: string;
  isVisible: boolean;
  locations: string[];
  itemCount: number;
};
export type CmsMenuNode = {
  id?: number;
  title: string;
  url: string | null;
  target: string;
  pageId: number | null;
  children: CmsMenuNode[];
};
export type CmsMenuDetail = {
  id: number;
  name: string;
  isVisible: boolean;
  locations: string[];
  items: CmsMenuNode[];
};
export type CmsPage = {
  id: number;
  title: string;
  blockCount: number;
  menuCount: number;
  updatedAt: string | null;
};
export type CmsPageOption = { id: number; title: string };
export type CmsFormRow = {
  id: number;
  name: string;
  fieldCount: number;
  submissionCount: number;
  unreadCount: number;
};
export type CmsFormField = {
  id?: number;
  type: string;
  label: string;
  name: string;
  options: string | null;
  isRequired: boolean;
  minLength: number | null;
  maxLength: number | null;
};
export type CmsEmailSetting = {
  id?: number;
  toEmail: string;
  fromEmail: string;
  subject: string;
  additionalHeaders: string | null;
  messageBody: string;
};
export type CmsFormDetail = {
  id: number;
  name: string;
  submitButtonText: string;
  successMessage: string | null;
  errorMessage: string | null;
  fields: CmsFormField[];
  emailSettings: CmsEmailSetting[];
};
export type CmsSubmission = {
  id: number;
  formId: number;
  formName: string;
  isViewed: boolean;
  viewedBy: string | null;
  viewedAt: string | null;
  createdAt: string | null;
  values: { label: string; value: string | null }[];
};
export type CmsSubmissionList = CmsPaged<CmsSubmission> & { unread: number };
export type CmsFaq = {
  id: number;
  name: string;
  slug: string;
  categories: string[];
  status: string;
  items: { question: string; answer: string }[];
  itemCount: number;
  updatedAt: string | null;
};

export type ChatConversationRow = {
  id: string;
  status: string;
  unread: number;
  preview: string | null;
  lastMessageAt: string | null;
  customer: { id: string; name: string; phone: string | null };
};
export type ChatConversationList = {
  items: ChatConversationRow[];
  total: number;
  unreadTotal: number;
  page: number;
  limit: number;
};
export type ChatMessage = {
  id: string;
  orderId: number | null;
  senderType: string;
  senderName: string | null;
  body: string;
  readAt: string | null;
  createdAt: string | null;
};
export type ChatThread = {
  conversation: {
    id: string;
    status: string;
    customer: { id: string; name: string; phone: string | null };
  };
  generalUnread: number;
  orders: {
    id: number;
    code: string | null;
    status: string | null;
    createdAt: string | null;
    unread: number;
  }[];
  order: {
    id: number;
    code: string | null;
    status: string | null;
    buyerName: string | null;
    buyerPhone: string | null;
    amount: number | null;
  } | null;
  messages: ChatMessage[];
  hasMore: boolean;
};

export type BoardSegment = "active" | "today" | "upcoming" | "overdue";
export type BoardOrder = {
  bookingId: number;
  code: string;
  buyerName: string;
  buyerPhone: string;
  status: string;
  statusLabel: string;
  segment: BoardSegment;
  checkin: string;
  slotCount: number;
  slotLabels: string;
  slotRanges: { date: string; startMinute: number; endMinute: number }[];
  amount: number;
  createdAt: string | null;
  isNew: boolean;
  hasNote: boolean;
};
export type BoardUnit = {
  id: number;
  name: string;
  courtId: number;
  courtName: string;
  orders: BoardOrder[];
  activeCount: number;
  todayCount: number;
  upcomingCount: number;
  overdueCount: number;
};
export type BoardCourt = {
  id: number;
  name: string;
  unitCount: number;
  orderCount: number;
  newCount: number;
  activeCount: number;
  todayCount: number;
  upcomingCount: number;
  overdueCount: number;
};
export type BoardOverview = {
  today: string;
  courts: BoardCourt[];
  units: BoardUnit[];
  totals: {
    units: number;
    orders: number;
    active: number;
    today: number;
    upcoming: number;
    overdue: number;
  };
};
export type BoardCell =
  | {
      kind: "booked";
      bookingId: number;
      status: string;
      statusLabel: string;
      buyerName: string;
      hasNote: boolean;
      isOverdue: boolean;
    }
  | { kind: "blocked"; byRange: boolean }
  | { kind: "past" }
  | {
      kind: "held_mine";
      holdId: number;
      /** Giá và khuyến mãi của ô, để trả về ô trống khi bỏ chọn */
      price: number;
      discount: number;
    }
  | { kind: "held_other"; heldBy: string }
  | {
      kind: "free";
      /** Giá niêm yết của khung vào ngày này */
      price: number;
      /** Khuyến mãi đang áp (0 là không giảm); tiền phải trả = price - discount */
      discount: number;
    };
export type BoardGrid = {
  court: { id: number; name: string };
  today: string;
  dates: { iso: string; label: string; dow: string; isToday: boolean }[];
  units: {
    id: number;
    name: string;
    rows: {
      id: number;
      startMinute: number;
      endMinute: number;
      label: string;
      overnight: boolean;
    }[];
    cells: Record<string, BoardCell>;
  }[];
};
export type BoardQuick = {
  id: number;
  code: string;
  status: string;
  statusLabel: string;
  courtName: string;
  buyerName: string;
  buyerPhone: string;
  description: string | null;
  teamName: string | null;
  totalAmount: number;
  paidAmount: number;
  remaining: number;
  couponDiscount: number;
  promotionDiscount: number;
  systemDiscount: number;
  extraAmount: number;
  slots: {
    unitName: string;
    date: string;
    startMinute: number;
    endMinute: number;
    price: number;
  }[];
};
export type BoardStats = {
  unitId: number;
  unitName: string;
  courtName: string;
  totalRevenue: number;
  totalOrders: number;
  year: number;
  availableYears: number[];
  monthly: number[];
  slotFrequency: { label: string; count: number }[];
};
export type BoardPricing = {
  unit: { id: number; name: string; courtId: number; courtName: string };
  fullBookingDiscount: string | null;
  bulkDiscountRules: { slots: number; discount: number }[];
  slots: {
    id: number;
    label: string;
    overnight: boolean;
    price: number;
    promotions: {
      id: number;
      name: string;
      typeLabel: string;
      isPercent: boolean;
      value: number;
      startAt: string;
      endAt: string;
      isActive: boolean;
      isCurrent: boolean;
    }[];
  }[];
  availablePromotions: { id: number; name: string }[];
};

export type StaffScope = { courtIds: number[]; onlyOwnBookings: boolean };
export type WarehouseRental = {
  id: number;
  itemName: string;
  unit: string | null;
  bookingId: number | null;
  bookingCode: string | null;
  buyerName: string | null;
  courtName: string | null;
  quantity: number;
  rentedAt: string;
  returnedAt: string | null;
  status: "rented" | "returned" | "lost";
};
export type WarehouseRentalList = {
  items: WarehouseRental[];
  total: number;
  open: number;
  page: number;
  limit: number;
};

export type CmsBusiness = {
  id: number;
  name: string;
  slug: string | null;
  address: string;
  phone: string;
  email: string;
  website: string | null;
  taxCode: string | null;
  description: string | null;
  image: string | null;
};
export type CmsFooterRow = { id: number; name: string; isActive: boolean; columnCount: number };
export type CmsFooterColumn = {
  title: string;
  contentType: string;
  textContent: string | null;
  imageContent: string | null;
  iframeContent: string | null;
  googleMap: string | null;
  businessId: number | null;
  menuId: number | null;
  social: { platform: string; icon: string | null; url: string }[];
};
export type CmsFooterDetail = {
  id: number;
  name: string;
  isActive: boolean;
  titleColor: string | null;
  backgroundColor: string | null;
  baseColor: string | null;
  columns: CmsFooterColumn[];
};

export type PlanMatrix = {
  features: { key: string; label: string }[];
  plans: {
    id: number;
    name: string;
    isActive: boolean;
    maxBranches: number | null;
    features: string[];
  }[];
};
