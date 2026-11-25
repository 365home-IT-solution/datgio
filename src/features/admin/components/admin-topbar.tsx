"use client";

import { Building2, ChevronDown, Plus, Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { brandFont } from "@/config/fonts";
import { routes } from "@/constants/routes";

const LIST_TITLES: Record<string, string> = {
  [routes.adminBookings]: "Đặt phòng",
  [routes.adminCourtBookings]: "Đặt sân",
  [routes.adminCourtRefunds]: "Hoàn tiền",
  [routes.adminRooms]: "Phòng",
  [routes.adminCourts]: "Sân thể thao",
  [routes.adminBranches]: "Chi nhánh",
  [routes.adminMedia]: "Thư viện ảnh",
};

/**
 * Thanh trên mặc định của admin theo mẫu: lời chào bên trái (chỉ ở trang tổng quan), ô tìm phòng,
 * chọn chi nhánh (chỉ ở khu phòng), nút thêm phòng. Tìm và chọn chi nhánh đều chuyển sang danh sách đã lọc.
 * Menu tài khoản (`account`) đặt ở cuối.
 */
export function AdminTopbar({
  greeting,
  branches,
  account,
}: {
  greeting: string;
  branches: { id: number; name: string }[];
  account: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const isHome = pathname === routes.admin;
  // Trang danh sách có tiêu đề lớn ở đây (như giao diện mẫu); các trang con (thêm, sửa) tự có tiêu đề riêng
  const title = LIST_TITLES[pathname];
  const onBookings = pathname === routes.adminBookings;
  const onMedia = pathname === routes.adminMedia;
  // Khu đặt sân: tìm đơn, không lọc theo chi nhánh (sân có địa chỉ riêng), nút tạo đơn tại quầy
  const onCourtBookings = pathname.startsWith(routes.adminCourtBookings);
  // Trang Hoàn tiền: tìm khoản hoàn, không có nút thêm
  const onRefunds = pathname.startsWith(routes.adminCourtRefunds);
  // Khu sân thể thao: tìm và nút thêm trỏ về danh sách / form sân (sân có địa chỉ riêng nên không lọc theo chi nhánh)
  const onCourts =
    pathname.startsWith(routes.adminCourts) || pathname.startsWith(routes.adminCourtCatalog);
  const listRoute = onCourts ? routes.adminCourts : routes.adminRooms;
  const searchLabel = onBookings
    ? "Tìm đặt phòng"
    : onRefunds
      ? "Tìm khoản hoàn"
      : onCourtBookings
        ? "Tìm đơn đặt sân"
        : onMedia
          ? "Tìm ảnh"
          : onCourts
            ? "Tìm sân"
            : "Tìm phòng";

  return (
    <div className="flex flex-wrap items-center gap-3 lg:flex-nowrap">
      {isHome || title ? (
        <h1 className="min-w-0 flex-1 basis-full truncate text-[26px] font-medium tracking-tight lg:basis-0 lg:text-[32px]">
          {isHome ? greeting : title}
        </h1>
      ) : (
        <div className="flex-1" />
      )}

      <form
        role="search"
        className="relative min-w-0 flex-1 lg:max-w-60 lg:flex-none"
        onSubmit={(event) => {
          event.preventDefault();
          const q = query.trim();
          const target = onBookings
            ? routes.adminBookings
            : onRefunds
              ? routes.adminCourtRefunds
              : onCourtBookings
                ? routes.adminCourtBookings
                : onMedia
                  ? routes.adminMedia
                  : listRoute;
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

      {!onCourts && !onCourtBookings && !onRefunds && (
        <DropdownMenu>
          <DropdownMenuTrigger className="flex h-12 shrink-0 items-center gap-2 rounded-full bg-background px-4 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Building2 aria-hidden className="size-4" />
            <span className="max-sm:hidden">Tất cả chi nhánh</span>
            <ChevronDown aria-hidden className="size-4 text-muted-foreground" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className={`${brandFont.className} max-h-80 w-60 rounded-2xl p-2`}
          >
            <DropdownMenuItem asChild className="rounded-lg">
              <Link prefetch={false} href={listRoute}>
                Tất cả chi nhánh
              </Link>
            </DropdownMenuItem>
            {branches.map((branch) => (
              <DropdownMenuItem key={branch.id} asChild className="rounded-lg">
                <Link prefetch={false} href={`${listRoute}?branch=${branch.id}`}>
                  {branch.name}
                </Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      {account}

      {!onRefunds && (
        <Button
          asChild
          className="hidden h-12 rounded-full bg-foreground px-5 text-sm font-medium text-background hover:bg-foreground/90 sm:flex"
        >
          <Link
            prefetch={false}
            href={
              onCourtBookings
                ? routes.adminCourtBookingNew
                : onCourts
                  ? routes.adminCourtNew
                  : routes.adminRoomNew
            }
          >
            <Plus aria-hidden />
            {onCourtBookings ? "Tạo đơn" : onCourts ? "Thêm sân" : "Thêm phòng"}
          </Link>
        </Button>
      )}
    </div>
  );
}
