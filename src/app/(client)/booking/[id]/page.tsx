import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingDetail } from "@/features/booking/components/booking-detail";
import { BookingPageSkeleton } from "@/features/booking/components/booking-page-shell";

/** Trang riêng của từng khách → không index */
export const metadata: Metadata = {
  title: "Chi tiết đặt phòng",
  robots: { index: false, follow: false },
};

/** Cache Components yêu cầu >= 1 param; mã đơn chỉ có lúc chạy (đơn đọc trên trình duyệt) */
export function generateStaticParams() {
  return [{ id: "__placeholder__" }];
}

export default function BookingPage(props: PageProps<"/booking/[id]">) {
  return (
    <Suspense fallback={<BookingPageSkeleton />}>
      <BookingView params={props.params} />
    </Suspense>
  );
}

async function BookingView({ params }: Pick<PageProps<"/booking/[id]">, "params">) {
  const { id } = await params;
  return <BookingDetail bookingId={decodeURIComponent(id)} />;
}
