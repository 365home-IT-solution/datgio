"use client";

import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { NotificationBell } from "./notification-bell";

const LIST_TITLES: Record<string, string> = {
  [routes.adminCourtBookings]: "Đặt sân",
  [routes.adminCourtRefunds]: "Hoàn tiền",
  [routes.adminCourts]: "Sân thể thao",
  [routes.adminMedia]: "Thư viện ảnh",
};

/**
 * Thanh trên mặc định của admin theo mẫu: lời chào bên trái (chỉ ở trang tổng quan), ô tìm kiếm
 * và nút thêm (đơn / sân).
 * Menu tài khoản (`account`) đặt ở cuối.
 */
export function AdminTopbar({
  greeting,
  account,
  partner = false,
}: {
  greeting: string;
  account: React.ReactNode;
  /** Tài khoản đối tác: không có tìm kiếm chung và nút thêm sân, có lối về khu đối tác */
  partner?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const isHome = pathname === routes.admin;
  // Trang danh sách có tiêu đề lớn ở đây (như giao diện mẫu); các trang con (thêm, sửa) tự có tiêu đề riêng
  const title = LIST_TITLES[pathname];
  const onMedia = pathname === routes.adminMedia;
  // Khu đặt sân: tìm đơn, không lọc theo chi nhánh (sân có địa chỉ riêng), nút tạo đơn tại quầy
  const onCourtBookings = pathname.startsWith(routes.adminCourtBookings);
  // Trang Hoàn tiền: tìm khoản hoàn, không có nút thêm
  const onRefunds = pathname.startsWith(routes.adminCourtRefunds);
  const searchLabel = onRefunds
    ? "Tìm khoản hoàn"
    : onCourtBookings
      ? "Tìm đơn đặt sân"
      : onMedia
        ? "Tìm ảnh"
        : "Tìm sân";

  return (
    <div className="flex flex-wrap items-center gap-3 lg:flex-nowrap">
      {isHome || title ? (
        <h1 className="min-w-0 flex-1 basis-full truncate text-[26px] font-medium tracking-tight lg:basis-0 lg:text-[32px]">
          {isHome ? greeting : title}
        </h1>
      ) : (
        <div className="flex-1" />
      )}

      {partner ? (
        <Link
          prefetch={false}
          href={routes.partnerToday}
          className="flex h-12 items-center rounded-full bg-background px-5 text-sm font-medium hover:bg-background/80"
        >
          Về khu đối tác
        </Link>
      ) : (
        <form
          role="search"
          className="relative min-w-0 flex-1 lg:max-w-60 lg:flex-none"
          onSubmit={(event) => {
            event.preventDefault();
            const q = query.trim();
            const target = onRefunds
              ? routes.adminCourtRefunds
              : onCourtBookings
                ? routes.adminCourtBookings
                : onMedia
                  ? routes.adminMedia
                  : routes.adminCourts;
            router.push(q ? `${target}?q=${encodeURIComponent(q)}` : target);
          }}
        >
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={searchLabel}
            aria-label={searchLabel}
            className="h-12 w-full rounded-full bg-background pr-4 pl-11 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
          />
        </form>
      )}

      <NotificationBell />
      {account}

      {!onRefunds && !partner && (
        <Button
          asChild
          className="hidden h-12 rounded-full bg-foreground px-5 text-sm font-medium text-background hover:bg-foreground/90 sm:flex"
        >
          <Link
            prefetch={false}
            href={onCourtBookings ? routes.adminCourtBookingNew : routes.adminCourtNew}
          >
            <Plus aria-hidden />
            {onCourtBookings ? "Tạo đơn" : "Thêm sân"}
          </Link>
        </Button>
      )}
    </div>
  );
}
