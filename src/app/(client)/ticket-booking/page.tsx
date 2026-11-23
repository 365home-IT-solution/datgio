import Link from "next/link";
import { routes } from "@/constants/routes";
import { BookingList } from "@/features/booking/components/booking-list";
import { pageMetadata } from "@/services/wordpress/seo-pages";

/** SEO: WordPress → "SEO trang" có đường dẫn "/ticket-booking/". Thiếu thì dùng giá trị trong code. */
export function generateMetadata() {
  return pageMetadata(routes.bookingLookup, {
    title: "Tra cứu đơn đặt phòng",
    description:
      "Xem lại đơn đặt phòng 365home: giờ nhận phòng, trả phòng, mã mở khoá tự check-in, địa chỉ và trạng thái thanh toán.",
  });
}

/** Danh sách đơn đặt phòng (giữ đường dẫn `/ticket-booking/` của 365home.vn), theo trang "Chuyến đi" của Airbnb. */
export default function BookingListPage() {
  return (
    <div
      data-compact-header
      data-header-line
      className="mx-auto max-w-[1120px] px-6 pt-8 pb-16 lg:px-10 lg:pt-12"
    >
      <h1 className="text-[32px] leading-tight font-semibold">Chuyến đi</h1>
      <div className="mt-8">
        <BookingList />
      </div>
      <p className="mt-12 border-t pt-6 text-sm text-muted-foreground">
        Không thấy đơn đặt phòng? Hãy đăng nhập đúng số điện thoại đã dùng khi đặt phòng, hoặc{" "}
        <Link href={routes.search()} className="font-semibold text-foreground underline">
          tìm chỗ ở mới
        </Link>
        .
      </p>
    </div>
  );
}
