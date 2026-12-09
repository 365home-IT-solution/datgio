import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { PortalBookingList } from "@/features/partner/portal/booking-list";
import { loadPortal } from "@/features/partner/portal/load";
import { PortalPage } from "@/features/partner/portal/portal-page";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Đơn đặt sân" };

const FILTERS = [
  { value: "", label: "Tất cả" },
  { value: "confirmed", label: "Đã xác nhận" },
  { value: "pending", label: "Chờ thanh toán" },
  { value: "completed", label: "Đã trả sân" },
  { value: "cancelled", label: "Đã huỷ" },
] as const;

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

async function Bookings({ searchParams }: Pick<PageProps<"/partner/bookings">, "searchParams">) {
  const params = await searchParams;
  const status = FILTERS.find((item) => item.value === one(params.status))?.value ?? "";
  const page = Math.max(1, Number(one(params.page)) || 1);
  const query = new URLSearchParams({ page: String(page), limit: "20" });
  if (status) query.set("status", status);
  const result = await loadPortal((api, token) => api.bookings(token, query));
  if (result.locked) return <PortalPage title="Đơn đặt sân" locked />;
  const data = result.data;
  const pages = Math.max(1, Math.ceil(data.total / data.limit));
  const link = (value: string, next = 1) => {
    const search = new URLSearchParams();
    if (value) search.set("status", value);
    if (next > 1) search.set("page", String(next));
    const text = search.toString();
    return text ? `${routes.partnerBookings}?${text}` : routes.partnerBookings;
  };

  return (
    <PortalPage title="Đơn đặt sân" description={`${data.total} đơn ở các sân của bạn.`}>
      <Button asChild className="w-fit rounded-full">
        <Link prefetch={false} href={routes.partnerNewBooking}>
          Tạo đơn tại quầy
        </Link>
      </Button>
      <nav aria-label="Lọc theo trạng thái" className="flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <Link
            key={item.value}
            prefetch={false}
            href={link(item.value)}
            aria-current={item.value === status ? "page" : undefined}
            className={cn(
              "rounded-full border px-4 py-1.5 text-sm font-medium",
              item.value === status && "border-primary bg-primary text-primary-foreground",
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>
      <PortalBookingList bookings={data.items} empty="Chưa có đơn nào." />
      {pages > 1 && (
        <nav aria-label="Phân trang" className="flex justify-center gap-3 text-sm">
          {page > 1 && (
            <Link prefetch={false} href={link(status, page - 1)} className="underline">
              Trang trước
            </Link>
          )}
          <span className="text-muted-foreground">
            Trang {page}/{pages}
          </span>
          {page < pages && (
            <Link prefetch={false} href={link(status, page + 1)} className="underline">
              Trang sau
            </Link>
          )}
        </nav>
      )}
    </PortalPage>
  );
}

export default function Page({ searchParams }: PageProps<"/partner/bookings">) {
  return (
    <Suspense fallback={<div className="h-64" aria-hidden />}>
      <Bookings searchParams={searchParams} />
    </Suspense>
  );
}
