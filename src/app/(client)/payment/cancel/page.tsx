import type { Metadata } from "next";
import { Suspense } from "react";
import { PaymentResult } from "@/features/court/components/payment-result";

/** Trang riêng của từng giao dịch → không index */
export const metadata: Metadata = {
  title: "Huỷ thanh toán",
  robots: { index: false, follow: false },
};

async function Content({ searchParams }: Pick<PageProps<"/payment/cancel">, "searchParams">) {
  const query = await searchParams;
  const raw = Array.isArray(query.orderCode) ? query.orderCode[0] : query.orderCode;
  return <PaymentResult orderCode={raw && /^\d{6,20}$/.test(raw) ? raw : null} cancelled={true} />;
}

export default function Page({ searchParams }: PageProps<"/payment/cancel">) {
  return (
    <Suspense>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}
