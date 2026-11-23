import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { RAISED_CARD } from "@/components/form/form-step";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";

/**
 * Khung chung của trang thanh toán và trang đơn đặt phòng (giống trang xác nhận đặt phòng):
 * nút quay lại + tiêu đề lớn, cột nội dung bên trái, thẻ tóm tắt đơn bên phải dính khi cuộn.
 * Điện thoại: thẻ tóm tắt nằm dưới nội dung.
 */
export function BookingPageShell({
  title,
  backHref,
  backLabel,
  aside,
  children,
}: {
  title: string;
  backHref: string;
  /** Tên nút quay lại cho trình đọc màn hình */
  backLabel: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    // data-compact-header / data-header-line: header thu gọn có đường kẻ như trang phòng
    <div
      data-compact-header
      data-header-line
      className="mx-auto max-w-[1200px] px-6 pt-4 pb-16 lg:px-10 lg:pt-12"
    >
      <div className="flex items-center gap-4 lg:-ml-14">
        <Button
          asChild
          variant="ghost"
          size="icon"
          className="size-10 shrink-0 rounded-full bg-muted hover:bg-muted/70"
        >
          <Link href={backHref} aria-label={backLabel}>
            <ArrowLeft aria-hidden />
          </Link>
        </Button>
        <h1 className="text-[26px] leading-tight font-semibold lg:text-[32px]">{title}</h1>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_372px] lg:gap-20">
        <div className="min-w-0 space-y-6">{children}</div>
        {aside && (
          <aside aria-label="Tóm tắt đơn">
            <div className="lg:sticky lg:top-28">{aside}</div>
          </aside>
        )}
      </div>
    </div>
  );
}

/** Thẻ nội dung của hai trang (cùng kiểu bước đang làm ở trang xác nhận) */
export const BOOKING_CARD = `${RAISED_CARD} p-6`;

/** Khung chờ khi đơn chưa đọc xong (render ở server / lúc nạp trang) */
export function BookingPageSkeleton() {
  return (
    // Cùng dấu header với trang thật để header không đổi kiểu khi đơn nạp xong
    <div
      data-compact-header
      data-header-line
      className="mx-auto max-w-[1200px] px-6 pt-4 pb-16 lg:px-10 lg:pt-12"
    >
      <div className="h-10 w-72 animate-pulse rounded-xl bg-muted" />
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_372px] lg:gap-20">
        <div className="h-96 animate-pulse rounded-3xl bg-muted" />
        <div className="h-96 animate-pulse rounded-3xl bg-muted" />
      </div>
    </div>
  );
}

/** Mã đơn không có trên trình duyệt này (đơn mẫu chỉ lưu ở trình duyệt đã đặt phòng) */
export function BookingNotFound({ id }: { id: string }) {
  return (
    <BookingPageShell
      title="Không tìm thấy đơn"
      backHref={routes.bookingLookup}
      backLabel="Về danh sách đơn"
    >
      <div className={BOOKING_CARD}>
        <p className="text-lg font-semibold">Không có đơn {id} trên trình duyệt này</p>
        <p className="mt-2 text-muted-foreground">
          Website chưa nối hệ thống đặt phòng nên đơn mẫu chỉ được lưu trên trình duyệt đã dùng để
          đặt phòng. Xem các đơn của bạn ở danh sách đơn, hoặc chọn phòng và đặt lại.
        </p>
        <Button asChild className="mt-6 h-12 rounded-xl px-6 text-base font-semibold">
          <Link href={routes.search()}>Tìm chỗ ở</Link>
        </Button>
      </div>
    </BookingPageShell>
  );
}
