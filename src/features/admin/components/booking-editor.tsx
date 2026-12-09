"use client";

import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { saveOrder } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { formatMoney, fromNumber, toAmount, toText } from "@/features/admin/format";
import { cn } from "@/lib/utils";
import type { OrderDetail, OrderPatch, PaymentStatus, StayStage } from "@/types/admin";
import { ChoiceField, SelectField, TextAreaField, TextField } from "./form-fields";

type RoomOption = { id: string; name: string; branch: string | null };

const PAYMENT_OPTIONS: { value: PaymentStatus; label: string }[] = [
  { value: "pending", label: "Đang xử lý" },
  { value: "paid", label: "Đã thanh toán" },
  { value: "deposit", label: "Đã đặt cọc" },
  { value: "failed", label: "Thất bại" },
  { value: "refunded", label: "Hoàn tiền" },
];

const STAGE_OPTIONS: { value: StayStage; label: string }[] = [
  { value: "pending", label: "Chờ nhận phòng" },
  { value: "checked_in", label: "Đã nhận phòng" },
  { value: "staying", label: "Đang ở" },
  { value: "checked_out", label: "Đã trả phòng" },
];

/** ISO → giá trị ô `datetime-local` theo giờ Việt Nam ("2026-11-17T23:50") */
const toLocal = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat("sv-SE", {
        timeZone: "Asia/Ho_Chi_Minh",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
        .format(new Date(iso))
        .replace(" ", "T")
    : "";

/** Giờ nhập ở ô `datetime-local` là giờ Việt Nam: gắn múi +07:00 rồi đổi sang ISO */
const toIso = (local: string) => new Date(`${local}:00+07:00`).toISOString();

const section = "flex flex-col gap-5 rounded-3xl bg-background p-5 sm:p-6";

/**
 * Form sửa đơn đặt phòng, các mục theo trang sửa booking cũ của 365home: khách, trạng thái thanh toán
 * và nhận/trả phòng, phòng và giờ ở, tiền phòng + phụ thu. Lưu qua Server Action `saveOrder`.
 */
export function BookingEditor({ order, rooms }: { order: OrderDetail; rooms: RoomOption[] }) {
  const [values, setValues] = useState({
    guestName: order.guestName,
    guestPhone: order.guestPhone ?? "",
    note: order.note ?? "",
    guestCount: fromNumber(order.guestCount),
    paymentStatus: (order.paymentStatus ?? "pending") as PaymentStatus,
    stage: order.stage,
    roomId: order.room?.id ?? "",
    checkin: toLocal(order.checkinAt),
    checkout: toLocal(order.checkoutAt),
    amount: String(order.amount),
    surcharge: String(order.surcharge),
  });
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  const set =
    <K extends keyof typeof values>(key: K) =>
    (value: (typeof values)[K]) => {
      setValues((current) => ({ ...current, [key]: value }));
      setSaved(false);
    };

  const amount = toAmount(values.amount) ?? 0;
  const surcharge = toAmount(values.surcharge) ?? 0;
  const total = (Number.isNaN(amount) ? 0 : amount) + (Number.isNaN(surcharge) ? 0 : surcharge);
  const locked = order.cancelled;

  // Phòng hiện tại có thể đã bị ẩn khỏi danh sách phòng đang hiển thị: vẫn giữ trong lựa chọn
  const roomOptions =
    order.room && !rooms.some((room) => room.id === order.room?.id)
      ? [...rooms, { id: order.room.id, name: order.room.name, branch: order.branch?.name ?? null }]
      : rooms;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pending || locked) return;
    const guestCount = values.guestCount ? Number(values.guestCount) : null;
    if (values.guestName.trim().length < 2) return setError("Vui lòng nhập tên khách.");
    if (!values.roomId) return setError("Vui lòng chọn phòng.");
    if (!values.checkin || !values.checkout)
      return setError("Vui lòng chọn giờ nhận và trả phòng.");
    if (toIso(values.checkout) <= toIso(values.checkin)) {
      return setError("Giờ trả phòng phải sau giờ nhận phòng.");
    }
    if (Number.isNaN(amount) || Number.isNaN(surcharge) || amount < 0 || surcharge < 0) {
      return setError("Số tiền chưa đúng, ví dụ 350000.");
    }
    if (guestCount !== null && (!Number.isInteger(guestCount) || guestCount < 1)) {
      return setError("Số khách phải là số nguyên từ 1.");
    }

    const input: OrderPatch = {
      guestName: values.guestName.trim(),
      guestPhone: toText(values.guestPhone),
      note: toText(values.note),
      guestCount,
      paymentStatus: values.paymentStatus,
      stage: values.stage,
      roomId: values.roomId,
      checkinAt: toIso(values.checkin),
      checkoutAt: toIso(values.checkout),
      amount,
      surcharge,
    };
    setPending(true);
    setError("");
    const result = await saveOrder(order.id, input).catch(() => null);
    setPending(false);
    if (!result) return setError("Không lưu được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setSaved(true);
  };

  return (
    <form onSubmit={submit} noValidate className="flex min-w-0 flex-col gap-4 pb-24">
      <fieldset disabled={locked} className="contents">
        <section className={section}>
          <h2 className="text-lg font-semibold">Khách</h2>
          {order.customerName && (
            <p className="text-sm text-muted-foreground">Thành viên: {order.customerName}</p>
          )}
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              label="Tên khách hàng"
              value={values.guestName}
              onChange={set("guestName")}
            />
            <TextField
              label="Số điện thoại"
              type="tel"
              inputMode="tel"
              value={values.guestPhone}
              onChange={set("guestPhone")}
            />
          </div>
          <TextField
            label="Số khách"
            value={values.guestCount}
            onChange={set("guestCount")}
            inputMode="numeric"
            className="sm:max-w-48"
          />
          <TextAreaField
            label="Ghi chú dành cho đơn hàng"
            value={values.note}
            onChange={set("note")}
            rows={3}
          />
        </section>

        <section className={section}>
          <h2 className="text-lg font-semibold">Trạng thái</h2>
          <ChoiceField
            label="Trạng thái thanh toán"
            value={values.paymentStatus}
            onChange={(value) => value && set("paymentStatus")(value as PaymentStatus)}
            options={PAYMENT_OPTIONS}
          />
          <ChoiceField
            label="Trạng thái nhận / trả phòng"
            value={values.stage}
            onChange={(value) => value && set("stage")(value as StayStage)}
            options={STAGE_OPTIONS}
          />
        </section>

        <section className={section}>
          <h2 className="text-lg font-semibold">Phòng và thời gian</h2>
          <SelectField
            label="Phòng"
            value={values.roomId}
            onChange={set("roomId")}
            placeholder="Chọn phòng"
            options={roomOptions.map((room) => ({
              value: room.id,
              label: room.branch ? `${room.name} · ${room.branch}` : room.name,
            }))}
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              label="Ngày và giờ nhận phòng"
              type="datetime-local"
              value={values.checkin}
              onChange={set("checkin")}
            />
            <TextField
              label="Ngày và giờ trả phòng"
              type="datetime-local"
              value={values.checkout}
              onChange={set("checkout")}
            />
          </div>
        </section>

        <section className={section}>
          <h2 className="text-lg font-semibold">Thanh toán</h2>
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              label="Tiền phòng"
              value={values.amount}
              onChange={set("amount")}
              inputMode="numeric"
              suffix="đ"
            />
            <TextField
              label="Phụ thu"
              value={values.surcharge}
              onChange={set("surcharge")}
              inputMode="numeric"
              suffix="đ"
            />
          </div>
          <p className="flex items-baseline justify-between rounded-2xl bg-muted p-4">
            <span className="text-sm text-muted-foreground">Tổng thanh toán</span>
            <span className="text-2xl font-medium tabular-nums">{formatMoney(total)}</span>
          </p>
        </section>
      </fieldset>

      <div className="fixed inset-x-0 bottom-16 z-30 border-t bg-background/95 backdrop-blur md:bottom-0">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-10">
          <p
            role={error ? "alert" : "status"}
            className={cn("min-w-0 text-sm", error ? "text-destructive" : "text-muted-foreground")}
          >
            {error || (saved ? "Đã lưu thay đổi." : locked ? "Đơn đã huỷ, không thể sửa." : "")}
          </p>
          <div className="flex shrink-0 gap-2">
            <Button asChild variant="ghost" className="h-12 rounded-xl px-5 text-base underline">
              <Link prefetch={false} href={routes.adminBookings}>
                Quay lại
              </Link>
            </Button>
            <Button
              type="submit"
              disabled={pending || locked}
              aria-busy={pending}
              className="h-12 rounded-xl px-6 text-base"
            >
              {pending && <LoaderCircle aria-hidden className="animate-spin" />}
              Lưu thay đổi
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
