"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CopyButton } from "@/components/site/copy-button";
import { routes } from "@/constants/routes";
import { Button } from "@/components/ui/button";
import { createPayosLink, loadTransfer, uploadPaymentProof } from "@/features/court/actions";
import type { TransferInfo } from "@/services/backend/court-booking-public";

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;

/** Thanh toán qua PayOS: tạo link rồi chuyển khách tới trang thanh toán; tiền về thì đơn tự xác nhận */
function PayosButton({
  code,
  phone,
  autoStart = false,
  onFailed,
}: {
  code: string;
  phone: string;
  /** Tự chuyển sang PayOS ngay khi hiện (vừa đặt xong, như 365sport) */
  autoStart?: boolean;
  onFailed?: () => void;
}) {
  const [pending, setPending] = useState(autoStart);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  const pay = async () => {
    setPending(true);
    setError(null);
    const result = await createPayosLink(code, phone).catch(() => null);
    if (!result || !result.ok) {
      setPending(false);
      setError(result ? result.message : "Không tạo được link thanh toán. Vui lòng thử lại.");
      return onFailed?.();
    }
    window.location.assign(result.data.checkoutUrl);
  };

  useEffect(() => {
    if (!autoStart || started.current) return;
    started.current = true;
    void pay();
    // chỉ chạy một lần khi hiện
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mt-4">
      <Button
        type="button"
        className="h-11 rounded-xl"
        disabled={pending}
        onClick={() => void pay()}
      >
        {pending ? "Đang chuyển tới PayOS..." : "Thanh toán qua PayOS"}
      </Button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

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
export function TransferPanel({
  code,
  phone,
  autoPay = false,
}: {
  code: string;
  phone: string;
  /** Sân thu bằng PayOS: chuyển khách thẳng sang PayOS (dùng ngay sau khi đặt xong) */
  autoPay?: boolean;
}) {
  const [info, setInfo] = useState<TransferInfo | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [payosFailed, setPayosFailed] = useState(false);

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

  if (!info.qrUrl) {
    return (
      <div className="mt-4 rounded-xl border p-4">
        <h3 className="font-semibold">Thanh toán trực tuyến qua PayOS</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Số tiền cần thanh toán: <strong>{money(info.amount)}</strong>. Thanh toán xong đơn tự
          chuyển sang &quot;Đã xác nhận&quot;.
        </p>
        <PayosButton
          code={code}
          phone={phone}
          autoStart={autoPay}
          onFailed={() => setPayosFailed(true)}
        />
        {payosFailed && info.fallback && (
          <div className="mt-4 border-t pt-4">
            <h3 className="font-semibold">PayOS đang lỗi, bạn có thể chuyển khoản</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Quét mã VietQR hoặc chuyển tay, giữ nguyên nội dung. Sân sẽ xác nhận khi nhận được
              tiền.
            </p>
            <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:items-start">
              <Image
                src={info.fallback.qrUrl}
                alt={`Mã VietQR thanh toán đơn ${info.content}, số tiền ${money(info.amount)}`}
                width={220}
                height={220}
                unoptimized
                className="size-[220px] shrink-0 rounded-lg border bg-white"
              />
              <dl className="w-full space-y-2 text-sm">
                {info.fallback.bankName && <Row label="Ngân hàng" value={info.fallback.bankName} />}
                <Row
                  label="Số tài khoản"
                  value={info.fallback.accountNumber}
                  copy={info.fallback.accountNumber}
                />
                <Row label="Chủ tài khoản" value={info.fallback.accountHolder} />
                <Row label="Số tiền" value={money(info.amount)} copy={String(info.amount)} />
                <Row label="Nội dung" value={info.content} copy={info.content} />
              </dl>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mt-4 rounded-xl border p-4">
      {info.payos && (
        <div className="mb-4 border-b pb-4">
          <h3 className="font-semibold">Thanh toán trực tuyến qua PayOS</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Trả bằng thẻ hoặc ứng dụng ngân hàng, đơn tự xác nhận khi thanh toán xong.
          </p>
          <PayosButton code={code} phone={phone} />
        </div>
      )}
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
      <ProofUpload
        code={code}
        phone={phone}
        status={info.proofStatus}
        onUploaded={setInfo}
        info={info}
      />
      <p className="mt-3 text-xs text-muted-foreground">
        Sau khi chuyển, sân xác nhận thủ công nên đơn có thể mất vài phút để chuyển sang &quot;Đã
        xác nhận&quot;. Chưa nhận được tiền trước hạn giữ chỗ thì đơn tự huỷ.
      </p>
    </div>
  );
}

/**
 * Tải ảnh biên lai sau khi chuyển khoản (như 365sport): đơn chuyển sang "chờ duyệt", hạn giữ chỗ kéo dài để sân kịp đối chiếu;
 * biên lai bị từ chối thì tải lại được.
 */
function ProofUpload({
  code,
  phone,
  status,
  info,
  onUploaded,
}: {
  code: string;
  phone: string;
  status: TransferInfo["proofStatus"];
  info: TransferInfo;
  onUploaded: (next: TransferInfo) => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async (file: File | undefined) => {
    if (!file) return;
    setPending(true);
    setError(null);
    const data = new FormData();
    data.set("code", code);
    data.set("phone", phone);
    data.set("file", file);
    const result = await uploadPaymentProof(data).catch(() => null);
    setPending(false);
    if (!result) return setError("Không tải được ảnh. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    onUploaded({ ...info, proofStatus: "pending" });
  };

  return (
    <div className="mt-4 rounded-xl bg-muted p-3 text-sm">
      {status === "pending" ? (
        <p>Đã gửi biên lai, sân đang đối chiếu. Đơn được giữ chỗ trong lúc chờ duyệt.</p>
      ) : (
        <>
          {status === "rejected" && (
            <p className="mb-2 font-medium text-destructive">
              Biên lai chưa hợp lệ. Vui lòng tải lại ảnh biên lai.
            </p>
          )}
          <label htmlFor={`proof-${code}`} className="font-medium">
            Đã chuyển khoản? Tải ảnh biên lai
          </label>
          <input
            id={`proof-${code}`}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={pending}
            onChange={(event) => void send(event.target.files?.[0])}
            className="mt-2 block w-full text-sm file:mr-3 file:rounded-lg file:border file:bg-background file:px-3 file:py-1.5"
          />
          {pending && <p className="mt-2 text-xs text-muted-foreground">Đang tải ảnh...</p>}
          {error && (
            <p role="alert" className="mt-2 text-xs text-destructive">
              {error}
            </p>
          )}
        </>
      )}
    </div>
  );
}
