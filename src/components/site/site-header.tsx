import { MapPin, Search as SearchIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { siteConfig } from "@/config/site";
import { HeaderMenu } from "@/components/site/header-menu";
import { routes } from "@/constants/routes";
import type { SiteMenuItem } from "@/services/backend/public-content";

type Slot = React.ComponentType<{ className?: string }>;

/**
 * Header website công khai của trang đặt sân: logo bên trái, bên phải là Bản đồ, Làm đối tác và menu tài khoản.
 * Phần tìm kiếm do layout truyền vào (nghiệp vụ nằm ở `src/features/`) để component dùng chung này không import ngược.
 *
 * Trang thu gọn (`compact-page:`, vd trang đăng nhập, tra cứu đơn) tự có thanh trên cùng riêng nên header ẩn trên
 * màn hình nhỏ và bỏ khoảng đệm.
 */
export function SiteHeader({
  AccountMenu,
  Search,
  menu,
}: {
  AccountMenu: Slot;
  /** Ô tìm sân (nghiệp vụ nằm ở `src/features/`); không truyền thì header không có ô tìm */
  Search?: Slot;
  /** Menu header do admin dựng ở CMS; không có thì dùng các liên kết mặc định */
  menu?: SiteMenuItem[] | null;
}) {
  return (
    <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur max-lg:compact-page:hidden">
      <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:h-20 lg:px-12">
        <Link href={routes.home} aria-label={`${siteConfig.name} — trang chủ`} className="shrink-0">
          <Image
            src="/logo.webp"
            alt={siteConfig.name}
            width={784}
            height={90}
            priority
            className="h-4 w-auto sm:h-5 lg:h-6"
          />
        </Link>

        {Search && <Search className="hidden max-w-sm flex-1 lg:block" />}

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <Link
            href={routes.courtSearch()}
            prefetch={false}
            aria-label="Tìm sân"
            className="inline-flex size-10 items-center justify-center rounded-full transition-colors duration-200 hover:bg-muted lg:hidden"
          >
            <SearchIcon aria-hidden className="size-4" />
          </Link>
          <Link
            href={routes.map}
            prefetch={false}
            aria-label="Bản đồ"
            className="inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-full text-sm font-medium transition-colors duration-200 hover:bg-muted sm:px-3.5"
          >
            <MapPin aria-hidden className="size-4" />
            {/* Điện thoại hẹp chỉ hiện biểu tượng để thanh đầu trang không tràn ngang */}
            <span className="max-sm:sr-only">Bản đồ</span>
          </Link>
          {menu && menu.length > 0 ? (
            <HeaderMenu items={menu} />
          ) : (
            <>
              <Link
                href={routes.explore}
                prefetch={false}
                className="hidden h-10 items-center rounded-full px-3.5 text-sm font-medium transition-colors duration-200 hover:bg-muted lg:inline-flex"
              >
                Khám phá
              </Link>
              <Link
                href={routes.blog}
                prefetch={false}
                className="hidden h-10 items-center rounded-full px-3.5 text-sm font-medium transition-colors duration-200 hover:bg-muted lg:inline-flex"
              >
                Nổi bật
              </Link>
              <Link
                href={routes.partner}
                prefetch={false}
                className="hidden h-10 items-center rounded-full px-3.5 text-sm font-medium transition-colors duration-200 hover:bg-muted sm:inline-flex"
              >
                Làm đối tác
              </Link>
            </>
          )}
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}
