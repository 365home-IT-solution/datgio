"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { QuantityStepper } from "@/components/form/quantity-stepper";
import { addGuestExtra, loadCourtServices, renewGuestExtraQr } from "@/features/court/actions";
import { TransferPanel } from "@/features/court/components/transfer-panel";

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;

type Service = { id: number; name: string; unit: string | null; price: number };

/**
 * Khách vãng lai tự đặt thêm dịch vụ vào đơn đã thanh toán (như 365sport): chọn dịch vụ của sân, khoản phát sinh hiện ra kèm
 * QR chuyển khoản có hạn 15 phút; tiền về đúng số thì hệ thống tự ghi nhận. QR hết hạn thì tạo lại.
 */
export function OrderExtraPanel({
  code,
  phone,
  courtSlug,
}: {
  code: string;
  phone: string;
  courtSlug: string;
}) {
  const [services, setServices] = useState<Service[] | null>(null);
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [diff, setDiff] = useState<number | null>(null);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    void loadCourtServices(courtSlug).then((result) => {
      if (cancelled) return;
      if (result.ok) setServices(result.data);
      else setError(result.message);
    });
    return () => {
      cancelled = true;
    };
  }, [courtSlug]);

  const picked = Object.entries(quantities)
    .filter(([, quantity]) => quantity > 0)
    .map(([id, quantity]) => ({ serviceId: Number(id), quantity }));
  const preview = picked.reduce(
    (sum, item) =>
      sum +
      item.quantity * (services?.find((service) => service.id === item.serviceId)?.price ?? 0),
    0,
  );

  const submit = () => {
    setError(null);
    startTransition(async () => {
      const result = await addGuestExtra(code, phone, picked);
      if (!result.ok) return setError(result.message);
      setDiff(result.data.diff);
      setQuantities({});
      setVersion((value) => value + 1);
    });
  };

  const renew = () => {
    setError(null);
    startTransition(async () => {
      const result = await renewGuestExtraQr(code, phone);
      if (!result.ok) return setError(result.message);
      setDiff(result.data.diff);
      setVersion((value) => value + 1);
    });
  };

  if (services && services.length === 0 && diff === null) return null;

  return (
    <div className="mt-3 rounded-xl border p-3">
      <p className="text-sm font-medium">Đặt thêm dịch vụ</p>
      {services === null && !error && (
        <p className="mt-2 text-sm text-muted-foreground">Đang tải dịch vụ...</p>
      )}
      {services && services.length > 0 && (
        <ul className="mt-2 flex flex-col gap-2">
          {services.map((service) => (
            <li key={service.id} className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0">
                <span className="block truncate">{service.name}</span>
                <span className="text-xs text-muted-foreground">
                  {money(service.price)}
                  {service.unit ? ` / ${service.unit}` : ""}
                </span>
              </span>
              <QuantityStepper
                value={quantities[service.id] ?? 0}
                min={0}
                max={100}
                label={service.name}
                onChange={(next) => setQuantities((prev) => ({ ...prev, [service.id]: next }))}
              />
            </li>
          ))}
        </ul>
      )}
      {picked.length > 0 && (
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="text-sm tabular-nums">Tạm tính: {money(preview)}</span>
          <Button
            type="button"
            size="sm"
            className="rounded-lg"
            disabled={pending}
            onClick={submit}
          >
            {pending && <LoaderCircle aria-hidden className="animate-spin" />}
            Đặt thêm
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
      {diff !== null && diff > 0 && (
        <div className="mt-3">
          <p className="text-sm">
            Khoản phát sinh còn phải chuyển: <strong className="tabular-nums">{money(diff)}</strong>
            . Mã QR có hạn 15 phút.
          </p>
          <TransferPanel key={version} code={code} phone={phone} />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-2 rounded-lg"
            disabled={pending}
            onClick={renew}
          >
            Tạo lại mã QR
          </Button>
        </div>
      )}
    </div>
  );
}
