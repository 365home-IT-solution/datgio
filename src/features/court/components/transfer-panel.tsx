"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CopyButton } from "@/components/site/copy-button";
import { routes } from "@/constants/routes";
import { loadTransfer } from "@/features/court/actions";
import type { TransferInfo } from "@/services/backend/court-booking-public";

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;

function Row({ label, value, copy }: { label: string; value: string; copy?: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="flex min-w-0 items-center gap-2">
        <span className="truncate font-medium">{value}</span>
        {copy && <CopyButton value={copy} label={label.toLowerCase()} />}
      </dd>
    </div>
  );
}

/**
 * Thanh toán đơn chờ bằng chuyển khoản VietQR: mã QR đã điền sẵn số tiền và nội dung (mã đơn), kèm thông tin tài
 * khoản để chuyển tay. Admin đối chiếu rồi ghi nhận thu tiền, trang tự cập nhật khi đơn được xác nhận. Chưa cấu hình
 * tài khoản nhận tiền thì hướng dẫn liên hệ.
 */
export function TransferPanel({ code, phone }: { code: string; phone: string }) {
  const [info, setInfo] = useState<TransferInfo | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadTransfer(code, phone).then((result) => {
      if (cancelled) return;
      if (result.ok) setInfo(result.data);
      else setError(result.message);
    });
    return () => {
      cancelled = true;
    };
  }, [code, phone]);

  if (error) {
    return (
      <p role="alert" className="mt-4 text-sm text-destructive">
        {error}
      </p>
    );
  }
  if (info === undefined) {
    return <p className="mt-4 text-sm text-muted-foreground">Đang tải thông tin chuyển khoản...</p>;
  }
  if (info === null) {
    return (
      <p className="mt-4 rounded-xl bg-muted p-3 text-sm">
        Chưa bật chuyển khoản trực tuyến cho sân này. Hãy liên hệ để thanh toán trước giờ giữ chỗ,
        kèm mã đơn <span className="font-mono font-semibold">{code}</span>.{" "}
        <Link href={routes.contact} className="font-semibold underline">
          Xem thông tin liên hệ
        </Link>
      </p>
    );
  }

  return (
    <div className="mt-4 rounded-xl border p-4">
      <h3 className="font-semibold">Chuyển khoản qua mã VietQR</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Quét mã bằng ứng dụng ngân hàng. Số tiền và nội dung đã điền sẵn, giữ nguyên nội dung để sân
        đối chiếu.
      </p>
      <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        <Image
          src={info.qrUrl}
          alt={`Mã VietQR thanh toán đơn ${info.content}, số tiền ${money(info.amount)}`}
          width={220}
          height={220}
          unoptimized
          className="size-[220px] shrink-0 rounded-lg border bg-white"
        />
        <dl className="w-full space-y-2 text-sm">
          {info.bankName && <Row label="Ngân hàng" value={info.bankName} />}
          <Row label="Số tài khoản" value={info.accountNumber} copy={info.accountNumber} />
          <Row label="Chủ tài khoản" value={info.accountHolder} />
          <Row label="Số tiền" value={money(info.amount)} copy={String(info.amount)} />
          <Row label="Nội dung" value={info.content} copy={info.content} />
        </dl>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Sau khi chuyển, sân xác nhận thủ công nên đơn có thể mất vài phút để chuyển sang &quot;Đã
        xác nhận&quot;. Chưa nhận được tiền trước hạn giữ chỗ thì đơn tự huỷ.
      </p>
    </div>
  );
}
