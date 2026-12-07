import { MapPin } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { siteConfig } from "@/config/site";
import { routes } from "@/constants/routes";
import { HeaderShell } from "./header-shell";

type Slot = React.ComponentType<{ className?: string }>;

/**
 * Phần tìm kiếm do layout truyền vào (nghiệp vụ nằm ở `src/features/search/`), để component dùng
 * chung này không import ngược từ `features/`. Header chỉ quyết định vị trí và chuyển động.
 */
export type SiteHeaderSlots = {
  /** Tab hình thức đặt phòng */
  ModeTabs: Slot;
  /** Thanh tìm kiếm lớn (màn hình lớn, chưa cuộn) */
  SearchBar: Slot;
  /** Thanh tìm kiếm thu gọn (màn hình lớn, đã cuộn); phải có `data-search-expand` */
  SearchCompact: Slot;
  /** Nút mở tìm kiếm trên màn hình nhỏ */
  SearchMobile: Slot;
  /** Nút chọn khu vực */
  RegionPicker: Slot;
  /** Nút tài khoản / menu ở góc phải (màn hình lớn) */
  AccountMenu: Slot;
};

/** Chuyển động co giãn của header: 450ms kiểu lò xo, tắt khi người dùng giảm chuyển động. */
const MORPH = "duration-[450ms] ease-spring motion-reduce:transition-none";
const COLLAPSED_HIDE = "header-collapsed:invisible header-collapsed:opacity-0";

/**
 * Header website công khai, hai trạng thái (HeaderShell đặt `data-collapsed` theo vị trí cuộn):
 *
 * - Chưa cuộn: hàng trên (logo · hình thức đặt phòng · tài khoản) + thanh tìm kiếm lớn bên dưới.
 * - Đã cuộn: chỉ còn hàng trên, thanh tìm kiếm thu gọn thay chỗ các tab ở giữa.
 *
 * Màn hình nhỏ: chỉ có nút tìm kiếm rộng hết hàng và hàng nút hình thức đặt phòng bên dưới (ẩn
 * khi cuộn); logo và menu chỉ hiện ở màn hình lớn.
 *
 * Phần mở rộng là lớp phủ (absolute) nên chiều cao header trong luồng trang không đổi; khoảng
 * đệm ngay sau header bù lại chiều cao đó khi ở đầu trang.
 *
 * Khung header rộng hết màn hình với lề `px-4 sm:px-6 lg:px-12`, giống trang tìm kiếm, nên logo và
 * menu luôn thẳng lề với nội dung trang tìm kiếm.
 *
 * Trang thu gọn (`compact-page:`, vd trang tìm kiếm): nền phẳng, không đường kẻ, liền khối với
 * hàng chip lọc dính ngay bên dưới.
 * Trang thu gọn có thêm dấu `data-header-line` (vd trang phòng) thì vẫn hiện đường kẻ đáy.
 */
export function SiteHeader({
  ModeTabs,
  SearchBar,
  SearchCompact,
  SearchMobile,
  RegionPicker,
  AccountMenu,
}: SiteHeaderSlots) {
  return (
    <HeaderShell className="h-16 lg:h-20">
      {/* Nền: co giãn bằng transform (không gây layout) */}
      <div
        aria-hidden
        className={`pointer-events-none absolute inset-x-0 top-0 h-16 origin-top scale-y-[1.875] bg-linear-to-b from-background from-40% to-muted transition-transform lg:h-20 lg:scale-y-[2.2] compact-page:to-background header-collapsed:scale-y-100 ${MORPH}`}
      />
      {/* Đường kẻ đáy: đi theo mép dưới của nền */}
      <div
        aria-hidden
        className={`pointer-events-none absolute inset-x-0 top-16 h-px translate-y-14 bg-border transition-transform lg:top-20 lg:translate-y-24 compact-page:hidden header-line:block header-collapsed:translate-y-0 ${MORPH}`}
      />

      <div className="relative flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:h-20 lg:px-12">
        <Link
          href={routes.home}
          aria-label={`${siteConfig.name} — trang chủ`}
          className="hidden shrink-0 lg:block"
        >
          <Image
            src="/logo.webp"
            alt={siteConfig.name}
            width={256}
            height={162}
            priority
            className="h-11 w-auto lg:h-14"
          />
        </Link>

        <SearchMobile className="flex-1 lg:hidden" />
        <Link
          href={routes.map}
          prefetch={false}
          aria-label="Bản đồ sân"
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted lg:hidden"
        >
          <MapPin aria-hidden className="size-[18px]" />
        </Link>

        <div className="hidden shrink-0 items-center gap-2 lg:flex">
          <Link
            href={routes.map}
            prefetch={false}
            className="hidden h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors duration-200 hover:bg-muted lg:inline-flex"
          >
            <MapPin aria-hidden className="size-4" />
            Bản đồ
          </Link>
          <Link
            href={routes.partner}
            prefetch={false}
            className="hidden h-10 items-center rounded-full px-3.5 text-sm font-medium transition-colors duration-200 hover:bg-muted lg:inline-flex"
          >
            Làm đối tác
          </Link>
          <RegionPicker className="hidden lg:inline-flex" />
          <AccountMenu />
        </div>
      </div>

      {/* Hình thức đặt phòng: giữa hàng trên (màn hình lớn) hoặc hàng riêng bên dưới (màn hình nhỏ) */}
      <div className="pointer-events-none absolute inset-x-0 top-16 flex h-14 items-center justify-center px-4 sm:px-6 lg:top-0 lg:h-20 lg:px-0">
        <ModeTabs
          className={`pointer-events-auto transition-[opacity,translate,visibility] duration-200 motion-reduce:transition-none header-collapsed:-translate-y-4 ${COLLAPSED_HIDE}`}
        />
      </div>

      {/* Thanh tìm kiếm thu gọn: chỉ hiện khi đã cuộn (màn hình lớn) */}
      <div className="pointer-events-none absolute inset-x-0 top-0 hidden h-20 items-center justify-center lg:flex">
        <SearchCompact
          className={`pointer-events-auto invisible translate-y-10 scale-125 opacity-0 transition-[opacity,translate,scale,visibility] header-collapsed:visible header-collapsed:translate-y-0 header-collapsed:scale-100 header-collapsed:opacity-100 ${MORPH}`}
        />
      </div>

      {/* Thanh tìm kiếm lớn: thu nhỏ về phía thanh thu gọn khi cuộn (màn hình lớn) */}
      <div className="pointer-events-none absolute inset-x-0 top-[88px] hidden justify-center px-6 lg:flex">
        {/* Mờ nhanh hơn co (150ms so với 450ms) để chữ không chồng lên thanh thu gọn giữa chừng */}
        <SearchBar
          className={`pointer-events-auto origin-top [transition-property:opacity,translate,scale,visibility] [transition-duration:150ms,450ms,450ms,450ms] ease-spring motion-reduce:transition-none header-collapsed:-translate-y-[72px] header-collapsed:scale-x-[0.45] header-collapsed:scale-y-[0.7] ${COLLAPSED_HIDE}`}
        />
      </div>
    </HeaderShell>
  );
}
