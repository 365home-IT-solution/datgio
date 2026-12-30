"use client";

import { LoaderCircle } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CopyButton } from "@/components/site/copy-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  buyPackage,
  loadPackageOrder,
  uploadPackageProof,
} from "@/features/account/package-actions";
import { uploadPackageOrderProof } from "@/features/court/actions";
import type { PackageOrder } from "@/services/backend/account";

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;

/** Chu kỳ hỏi lại trạng thái đơn trong lúc chờ tiền về */
const POLL_MS = 5000;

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
 * Khách tự mua gói nhiều buổi bằng QR (như 365sport): bấm Mua tạo đơn và hiện mã VietQR đã điền sẵn số tiền, nội dung là
 * mã đơn. Khi tiền về đúng số tiền gói tự kích hoạt (trang hỏi lại mỗi 5 giây); có thể tải ảnh biên lai để sân duyệt tay.
 */
export function PackagePurchase({ planId, name }: { planId: number; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [order, setOrder] = useState<PackageOrder | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const start = async () => {
    setBusy(true);
    setError("");
    const result = await buyPackage(planId).catch(() => null);
    setBusy(false);
    if (!result) return setError("Không tạo được đơn. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOrder(result.order);
    setOpen(true);
  };

  // Hỏi lại trạng thái đơn tới khi hết chờ; đã thanh toán thì tải lại trang để hiện gói mới
  const code = order?.status === "pending" ? order.code : null;
  useEffect(() => {
    if (!open || !code) return;
    const timer = setInterval(() => {
      void loadPackageOrder(code).then((result) => {
        if (!result.ok) return;
        setOrder(result.order);
        if (result.order.status === "paid") router.refresh();
      });
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [open, code, router]);

  return (
    <>
      <div className="flex flex-col items-end gap-1">
        <Button
          type="button"
          size="sm"
          className="rounded-lg"
          disabled={busy}
          onClick={() => void start()}
        >
          {busy && <LoaderCircle aria-hidden className="animate-spin" />}
          Mua gói
        </Button>
        {error && (
          <p role="alert" className="max-w-56 text-right text-xs text-destructive">
            {error}
          </p>
        )}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Mua gói {name}</DialogTitle>
            <DialogDescription>
              Quét mã bằng ứng dụng ngân hàng. Gói tự kích hoạt khi tiền về đúng số tiền.
            </DialogDescription>
          </DialogHeader>
          {order && <OrderBody order={order} onChange={setOrder} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function OrderBody({
  order,
  onChange,
  guestPhone,
}: {
  order: PackageOrder;
  onChange: (next: PackageOrder) => void;
  /** Khách vãng lai: số điện thoại của đơn, để tải biên lai */
  guestPhone?: string;
}) {
  if (order.status === "paid") {
    return (
      <p role="status" className="rounded-xl bg-muted p-4 text-sm">
        Đã kích hoạt gói <strong>{order.name}</strong> ({order.sessionsCount} buổi). Bạn dùng được
        ngay khi đặt sân.
      </p>
    );
  }
  if (order.status !== "pending") {
    return (
      <p role="alert" className="rounded-xl bg-muted p-4 text-sm">
        Đơn mua gói này {order.status === "expired" ? "đã hết hạn" : "đã huỷ"}. Hãy bấm Mua gói để
        tạo đơn mới.
      </p>
    );
  }
  const info = order.transfer;
  if (!info) {
    return (
      <p className="rounded-xl bg-muted p-4 text-sm">
        Sân chưa bật chuyển khoản trực tuyến. Hãy liên hệ sân để mua gói, kèm mã đơn{" "}
        <span className="font-mono font-semibold">{order.code}</span>.
      </p>
    );
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        <Image
          src={info.qrUrl}
          alt={`Mã VietQR mua gói ${order.name}, số tiền ${money(info.amount)}`}
          width={200}
          height={200}
          unoptimized
          className="size-[200px] shrink-0 rounded-lg border bg-white"
        />
        <dl className="w-full min-w-0 space-y-2 text-sm">
          {info.bankName && <Row label="Ngân hàng" value={info.bankName} />}
          <Row label="Số tài khoản" value={info.accountNumber} copy={info.accountNumber} />
          <Row label="Chủ tài khoản" value={info.accountHolder} />
          <Row label="Số tiền" value={money(info.amount)} copy={String(info.amount)} />
          <Row label="Nội dung" value={info.content} copy={info.content} />
        </dl>
      </div>
      <ProofUpload order={order} onChange={onChange} guestPhone={guestPhone} />
      <p className="text-xs text-muted-foreground">
        Giữ nguyên nội dung chuyển khoản. Đơn giữ đến{" "}
        {new Date(order.expiresAt).toLocaleTimeString("vi-VN", {
          timeZone: "Asia/Ho_Chi_Minh",
          hour: "2-digit",
          minute: "2-digit",
        })}
        ; quá hạn thì phải tạo đơn mới.
      </p>
    </div>
  );
}

function ProofUpload({
  order,
  onChange,
  guestPhone,
}: {
  order: PackageOrder;
  onChange: (next: PackageOrder) => void;
  guestPhone?: string;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const send = async (file: File | undefined) => {
    if (!file) return;
    setPending(true);
    setError("");
    const data = new FormData();
    data.set("code", order.code);
    data.set("file", file);
    if (guestPhone) data.set("phone", guestPhone);
    const result = await (
      guestPhone ? uploadPackageOrderProof(data) : uploadPackageProof(data)
    ).catch(() => null);
    setPending(false);
    if (!result) return setError("Không tải được ảnh. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    onChange("order" in result ? result.order : result.data);
  };

  if (order.bankTransferStatus === "pending") {
    return (
      <p className="rounded-xl bg-muted p-3 text-sm">
        Đã gửi biên lai, sân đang đối chiếu. Gói sẽ được kích hoạt sau khi sân xác nhận.
      </p>
    );
  }
  return (
    <div className="rounded-xl bg-muted p-3 text-sm">
      {order.bankTransferStatus === "rejected" && (
        <p className="mb-2 font-medium text-destructive">
          Biên lai chưa hợp lệ. Vui lòng tải lại ảnh biên lai.
        </p>
      )}
      <label htmlFor={`pkg-proof-${order.code}`} className="font-medium">
        Đã chuyển khoản? Tải ảnh biên lai
      </label>
      <input
        id={`pkg-proof-${order.code}`}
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
    </div>
  );
}
