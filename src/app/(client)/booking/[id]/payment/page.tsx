import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingPageSkeleton } from "@/features/booking/components/booking-page-shell";
import { PaymentScreen } from "@/features/booking/components/payment-screen";

/** Trang riêng của từng khách → không index */
export const metadata: Metadata = {
  title: "Thanh toán",
  robots: { index: false, follow: false },
};

/** Cache Components yêu cầu >= 1 param; mã đơn chỉ có lúc chạy (đơn đọc trên trình duyệt) */
export function generateStaticParams() {
  return [{ id: "__placeholder__" }];
}

export default function PaymentPage(props: PageProps<"/booking/[id]/payment">) {
  return (
    <Suspense fallback={<BookingPageSkeleton />}>
      <PaymentView params={props.params} />
    </Suspense>
  );
}

async function PaymentView({ params }: Pick<PageProps<"/booking/[id]/payment">, "params">) {
  const { id } = await params;
  return <PaymentScreen bookingId={decodeURIComponent(id)} />;
}
