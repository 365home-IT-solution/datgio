"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { loadPayosResult } from "@/features/court/actions";
import type { PaymentStatus } from "@/services/backend/court-booking-public";

type Result = { code: string; status: PaymentStatus["status"]; paid: number; total: number };

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;

/** Ngừng hỏi lại sau ~60 giây: webhook của PayOS thường tới trong vài giây */
const MAX_TRIES = 20;

/**
 * Trang khách quay về từ PayOS. Trạng thái đơn do webhook cập nhật nên hỏi lại mỗi 3 giây tới khi đơn đã xác nhận.
 * `cancelled` là khách bấm huỷ ở PayOS: đơn vẫn giữ chỗ tới hết hạn, có thể thanh toán lại.
 */
export function PaymentResult({
  orderCode,
  cancelled,
}: {
  orderCode: string | null;
  cancelled: boolean;
}) {
  const [result, setResult] = useState<Result | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    if (!orderCode) return;
    let stop = false;
    let tries = 0;
    const poll = async () => {
      const response = await loadPayosResult(orderCode).catch(() => null);
      if (stop) return;
      if (!response) return setFailed("Không kiểm tra được trạng thái đơn. Vui lòng thử lại.");
      if (!response.ok) return setFailed(response.message);
      setResult(response.data);
      tries += 1;
      if (!cancelled && response.data.status === "pending" && tries < MAX_TRIES) {
        setTimeout(() => void poll(), 3000);
      }
    };
    void poll();
    return () => {
      stop = true;
    };
  }, [orderCode, cancelled]);

  const paid = result !== null && (result.status === "confirmed" || result.status === "completed");
  const expired = result?.status === "cancelled";

  let title = "Đang kiểm tra thanh toán...";
  let body = "Vui lòng chờ trong giây lát, đơn sẽ tự cập nhật khi PayOS xác nhận.";
  if (failed) {
    title = "Chưa kiểm tra được thanh toán";
    body = failed;
  } else if (!orderCode) {
    title = cancelled ? "Bạn đã huỷ thanh toán" : "Không tìm thấy giao dịch";
    body = cancelled
      ? "Đơn vẫn được giữ chỗ trong thời gian chờ thanh toán. Bạn có thể thanh toán lại trước khi đơn hết hạn."
      : "Địa chỉ này thiếu mã giao dịch. Vào Tài khoản để xem đơn của bạn.";
  } else if (paid) {
    title = "Thanh toán thành công";
    body = `Đơn ${result.code} đã được xác nhận. Cảm ơn bạn đã đặt sân.`;
  } else if (expired) {
    title = "Đơn đã hết hạn giữ chỗ";
    body = `Đơn ${result.code} đã huỷ vì quá hạn thanh toán. Bạn có thể đặt lại khung giờ khác.`;
  } else if (cancelled && result) {
    title = "Bạn đã huỷ thanh toán";
    body = `Đơn ${result.code} vẫn được giữ chỗ trong thời gian chờ thanh toán. Bạn có thể thanh toán lại trước khi đơn hết hạn.`;
  } else if (result && result.status === "pending" && result.paid > 0) {
    title = "Đã nhận một phần thanh toán";
    body = `Đơn ${result.code} đã thanh toán ${money(result.paid)} trên tổng ${money(result.total)}.`;
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="text-2xl font-semibold" role="status">
        {title}
      </h1>
      <p className="mt-3 text-muted-foreground">{body}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        {result && !expired ? (
          <Button asChild className="rounded-xl">
            <Link href={routes.accountBooking(result.code)}>Xem đơn của tôi</Link>
          </Button>
        ) : null}
        <Button asChild variant="outline" className="rounded-xl">
          <Link href={routes.account}>Tài khoản</Link>
        </Button>
        <Button asChild variant="outline" className="rounded-xl">
          <Link href={routes.home}>Về trang chủ</Link>
        </Button>
      </div>
    </div>
  );
}
