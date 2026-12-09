"use client";

import { CalendarDays, LoaderCircle, Minus, Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { listServices, saveBooking } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import {
  formatDateTime,
  formatMoney,
  fromLocalInput,
  toAmount,
  toLocalInput,
  toText,
} from "@/features/admin/format";
import { cn } from "@/lib/utils";
import type {
  CustomerHit,
  OrderInput,
  PaymentStatus,
  ServiceOption,
  StayStage,
} from "@/types/admin";
import { CccdUpload } from "./cccd-upload";
import { CustomerLookup } from "./customer-lookup";
import { ChoiceField, SelectField, TextAreaField, TextField } from "./form-fields";
import { SlotPicker, type PickedSlot } from "./slot-picker";

type RoomOption = {
  id: string;
  name: string;
  branch: string | null;
  branchId: number | null;
  price: number | null;
};

const METHOD_OPTIONS = [
  { value: "cash", label: "Tiền mặt" },
  { value: "transfer", label: "Chuyển khoản" },
];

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

const EMPTY = {
  guestName: "",
  guestPhone: "",
  note: "",
  guestCount: "1",
  paymentMethod: "",
  paymentStatus: "pending" as PaymentStatus,
  stage: "pending" as StayStage,
  roomId: "",
  checkin: "",
  checkout: "",
  amount: "",
  surcharge: "",
};

/** Thẻ từng bước: số thứ tự, tiêu đề, mô tả ngắn, nội dung */
function Step({
  n,
  title,
  description,
  children,
}: {
  n: number;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-3xl bg-background p-5 sm:p-6">
      <header className="mb-5 flex items-start gap-3">
        <span
          aria-hidden
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-foreground text-sm font-semibold text-background"
        >
          {n}
        </span>
        <div className="min-w-0">
          <h2 className="text-lg leading-8 font-semibold">{title}</h2>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
      </header>
      <div className="flex flex-col gap-5">{children}</div>
    </section>
  );
}

/**
 * Form tạo booking thủ công (khách gọi điện, đặt tại quầy), bố cục từng bước: 1 phòng và lịch chọn giờ
 * (cùng kiểu bảng lịch ở trang chủ), 2 khách, 3 CCCD, 4 thanh toán, 5 dịch vụ và tiền. Cột phải là
 * tóm tắt đơn dính theo trang, chứa tổng tiền và các nút Tạo / Tạo & tạo thêm.
 */
export function BookingForm({ rooms }: { rooms: RoomOption[] }) {
  const router = useRouter();
  const [values, setValues] = useState(EMPTY);
  const [slot, setSlot] = useState<{ startAt: string; endAt: string } | null>(null);
  const [customer, setCustomer] = useState<CustomerHit | null>(null);
  const [amountTouched, setAmountTouched] = useState(false);
  const [serviceOptions, setServiceOptions] = useState<ServiceOption[]>([]);
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [cccdFront, setCccdFront] = useState<string | null>(null);
  const [cccdBack, setCccdBack] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState<"create" | "more" | null>(null);

  const set =
    <K extends keyof typeof values>(key: K) =>
    (value: (typeof values)[K]) => {
      setValues((current) => ({ ...current, [key]: value }));
      setNotice("");
    };

  const pickCustomer = (hit: CustomerHit | null) => {
    setCustomer(hit);
    if (hit) setValues((current) => ({ ...current, guestName: hit.name, guestPhone: hit.phone }));
  };

  // Chọn phòng: bỏ khung giờ đã chọn của phòng cũ, tải dịch vụ của chi nhánh, điền giá phòng
  const pickRoom = (roomId: string) => {
    const chosen = rooms.find((item) => item.id === roomId);
    const price = chosen?.price;
    void listServices(chosen?.branchId ?? null).then((options) => {
      setServiceOptions(options);
      setPicked((current) =>
        Object.fromEntries(
          Object.entries(current).filter(([id]) =>
            options.some((option) => option.id === Number(id)),
          ),
        ),
      );
    });
    setSlot(null);
    setValues((current) => ({
      ...current,
      roomId,
      checkin: "",
      checkout: "",
      amount:
        !amountTouched && price !== null && price !== undefined ? String(price) : current.amount,
    }));
    setNotice("");
  };

  // Chọn khung giờ trên lịch: điền giờ nhận / trả và giá của khung (trừ khi đã nhập tiền tay)
  const pickSlot = (pick: PickedSlot | null) => {
    setSlot(pick ? { startAt: pick.slot.startAt, endAt: pick.slot.endAt } : null);
    if (!pick) {
      setValues((current) => ({ ...current, checkin: "", checkout: "" }));
      return;
    }
    setValues((current) => ({
      ...current,
      checkin: toLocalInput(pick.slot.startAt),
      checkout: toLocalInput(pick.slot.endAt),
      amount: !amountTouched && pick.slot.price !== null ? String(pick.slot.price) : current.amount,
    }));
    setNotice("");
  };

  // Nhập tay ngày giờ thì bỏ khung giờ đang chọn trên lịch (hai cách không dùng chung)
  const setManual = (key: "checkin" | "checkout") => (value: string) => {
    setSlot(null);
    set(key)(value);
  };

  const room = rooms.find((item) => item.id === values.roomId);
  const roomPrice = toAmount(values.amount);
  const surchargeValue = toAmount(values.surcharge);
  const base = roomPrice === null ? (room?.price ?? 0) : Number.isNaN(roomPrice) ? 0 : roomPrice;
  const extra = surchargeValue === null || Number.isNaN(surchargeValue) ? 0 : surchargeValue;
  const chosenServices = serviceOptions.filter((option) => picked[option.id]);
  const servicesTotal = chosenServices.reduce(
    (sum, option) => sum + option.price * picked[option.id],
    0,
  );
  const total = base + extra + servicesTotal;
  const checkinIso = values.checkin ? fromLocalInput(values.checkin) : null;
  const checkoutIso = values.checkout ? fromLocalInput(values.checkout) : null;

  const submit = async (again: boolean) => {
    if (pending) return;
    const amount = toAmount(values.amount);
    const surcharge = toAmount(values.surcharge) ?? 0;
    const guestCount = Number(values.guestCount);
    const paid = values.paymentStatus === "paid" || values.paymentStatus === "deposit";

    if (!values.roomId) return setError("Vui lòng chọn phòng.");
    if (!checkinIso || !checkoutIso) return setError("Vui lòng chọn giờ nhận và trả phòng.");
    if (checkoutIso <= checkinIso) return setError("Giờ trả phòng phải sau giờ nhận phòng.");
    if (values.guestName.trim().length < 2) return setError("Vui lòng nhập tên khách hàng.");
    if (!values.guestPhone.trim()) return setError("Vui lòng nhập số điện thoại.");
    if (!Number.isInteger(guestCount) || guestCount < 1) {
      return setError("Số lượng khách phải là số nguyên từ 1.");
    }
    if (!cccdFront) return setError("Vui lòng tải ảnh mặt trước CCCD của khách.");
    if (paid && !values.paymentMethod) return setError("Vui lòng chọn phương thức thanh toán.");
    if ((amount !== null && Number.isNaN(amount)) || Number.isNaN(surcharge)) {
      return setError("Số tiền chưa đúng, ví dụ 350000.");
    }

    const input: OrderInput = {
      roomId: values.roomId,
      guestName: values.guestName.trim(),
      guestPhone: toText(values.guestPhone),
      checkinAt: checkinIso,
      checkoutAt: checkoutIso,
      amount,
      surcharge,
      note: toText(values.note),
      guestCount,
      paymentStatus: values.paymentStatus,
      paymentMethod:
        values.paymentMethod === "cash" || values.paymentMethod === "transfer"
          ? values.paymentMethod
          : null,
      stage: values.stage,
      customerId: customer?.id ?? null,
      services: chosenServices.map((option) => ({
        serviceId: option.id,
        quantity: picked[option.id],
      })),
      cccdFront,
      cccdBack,
    };
    setPending(again ? "more" : "create");
    setError("");
    const result = await saveBooking(input).catch(() => null);
    setPending(null);
    if (!result) return setError("Không tạo được đặt phòng. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    if (!again) return router.replace(routes.adminBookings);
    setValues(EMPTY);
    setSlot(null);
    setCustomer(null);
    setAmountTouched(false);
    setServiceOptions([]);
    setPicked({});
    setCccdFront(null);
    setCccdBack(null);
    setNotice(`Đã tạo booking ${result.data.orderCode}. Nhập đơn tiếp theo.`);
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit(false);
      }}
      noValidate
      className="grid items-start gap-4 @4xl/main:grid-cols-[minmax(0,1fr)_21rem]"
    >
      <div className="flex min-w-0 flex-col gap-4">
        <Step
          n={1}
          title="Phòng và thời gian"
          description="Chọn phòng rồi bấm vào khung giờ còn trống."
        >
          <SelectField
            label="Phòng *"
            value={values.roomId}
            onChange={pickRoom}
            placeholder="Chọn phòng"
            options={rooms.map((item) => ({
              value: item.id,
              label: item.branch ? `${item.name} · ${item.branch}` : item.name,
            }))}
          />
          <SlotPicker roomId={values.roomId} selected={slot} onSelect={pickSlot} />
          <details className="group rounded-2xl border px-4 py-3" open={!slot && !!values.checkin}>
            <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium">
              <CalendarDays aria-hidden className="size-4" />
              Không thấy khung giờ cần chọn? Nhập ngày giờ bằng tay
            </summary>
            <p className="mt-3 text-sm text-muted-foreground">
              Nếu đã bấm chọn khung giờ trên lịch, nhập tay sẽ bỏ khung đó.
            </p>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <TextField
                label="Ngày và giờ nhận phòng"
                type="datetime-local"
                value={values.checkin}
                onChange={setManual("checkin")}
              />
              <TextField
                label="Ngày và giờ trả phòng"
                type="datetime-local"
                value={values.checkout}
                onChange={setManual("checkout")}
              />
            </div>
          </details>
        </Step>

        <Step n={2} title="Khách" description="Tìm thành viên có sẵn hoặc nhập khách vãng lai.">
          <CustomerLookup selected={customer} onSelect={pickCustomer} />
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              label="Tên khách hàng *"
              value={values.guestName}
              onChange={set("guestName")}
              placeholder="VD: Nguyễn Văn An"
            />
            <TextField
              label="Số điện thoại *"
              type="tel"
              inputMode="tel"
              value={values.guestPhone}
              onChange={set("guestPhone")}
              placeholder="VD: 0912345678"
            />
          </div>
          <TextField
            label="Số lượng khách *"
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
            placeholder="VD: Yêu cầu phòng tầng cao, view đẹp…"
          />
        </Step>

        <Step
          n={3}
          title="CCCD khách #1"
          description="Ảnh được lưu riêng tư, chỉ admin xem được. Mặt trước bắt buộc."
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <CccdUpload label="Mặt trước" required value={cccdFront} onChange={setCccdFront} />
            <CccdUpload label="Mặt sau" value={cccdBack} onChange={setCccdBack} />
          </div>
        </Step>

        <Step n={4} title="Thanh toán và trạng thái">
          <ChoiceField
            label="Phương thức thanh toán"
            value={values.paymentMethod}
            onChange={set("paymentMethod")}
            options={METHOD_OPTIONS}
            hint="Bắt buộc khi đơn đã thanh toán hoặc đã đặt cọc."
          />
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
        </Step>

        <Step n={5} title="Dịch vụ thêm và tiền">
          {!values.roomId ? (
            <p className="rounded-2xl bg-muted p-4 text-sm text-muted-foreground">
              Chọn phòng ở bước 1 để xem dịch vụ của chi nhánh.
            </p>
          ) : serviceOptions.length === 0 ? (
            <p className="rounded-2xl bg-muted p-4 text-sm text-muted-foreground">
              Chi nhánh này chưa có dịch vụ thêm.
            </p>
          ) : (
            <>
              <SelectField
                label="Thêm dịch vụ"
                value=""
                onChange={(id) => id && setPicked((current) => ({ ...current, [Number(id)]: 1 }))}
                placeholder="Chọn dịch vụ…"
                options={serviceOptions
                  .filter((option) => !picked[option.id])
                  .map((option) => ({
                    value: String(option.id),
                    label: `${option.name} · ${formatMoney(option.price)}${option.unit ? ` / ${option.unit}` : ""}`,
                  }))}
              />
              {chosenServices.length === 0 ? (
                <p className="text-sm text-muted-foreground">Chưa có dịch vụ nào được thêm.</p>
              ) : (
                <ul className="flex flex-col divide-y rounded-2xl border">
                  {chosenServices.map((option) => (
                    <li key={option.id} className="flex items-center gap-3 px-4 py-3">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{option.name}</span>
                        <span className="block text-xs text-muted-foreground tabular-nums">
                          {formatMoney(option.price)}
                          {option.unit ? ` / ${option.unit}` : ""}
                        </span>
                      </span>
                      <span className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Giảm số lượng ${option.name}`}
                          disabled={picked[option.id] <= 1}
                          onClick={() =>
                            setPicked((current) => ({
                              ...current,
                              [option.id]: current[option.id] - 1,
                            }))
                          }
                          className="flex size-8 items-center justify-center rounded-full border hover:bg-muted disabled:opacity-40"
                        >
                          <Minus aria-hidden className="size-4" />
                        </button>
                        <span className="w-7 text-center text-sm tabular-nums">
                          {picked[option.id]}
                        </span>
                        <button
                          type="button"
                          aria-label={`Tăng số lượng ${option.name}`}
                          disabled={picked[option.id] >= 99}
                          onClick={() =>
                            setPicked((current) => ({
                              ...current,
                              [option.id]: current[option.id] + 1,
                            }))
                          }
                          className="flex size-8 items-center justify-center rounded-full border hover:bg-muted disabled:opacity-40"
                        >
                          <Plus aria-hidden className="size-4" />
                        </button>
                      </span>
                      <span className="w-24 text-right text-sm tabular-nums">
                        {formatMoney(option.price * picked[option.id])}
                      </span>
                      <button
                        type="button"
                        aria-label={`Bỏ ${option.name}`}
                        onClick={() =>
                          setPicked((current) => {
                            const next = { ...current };
                            delete next[option.id];
                            return next;
                          })
                        }
                        className="flex size-8 items-center justify-center rounded-full hover:bg-muted"
                      >
                        <X aria-hidden className="size-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              label="Tiền phòng"
              value={values.amount}
              onChange={(value) => {
                setAmountTouched(true);
                set("amount")(value);
              }}
              inputMode="numeric"
              suffix="đ"
              hint="Tự điền theo giá khung giờ hoặc giá phòng, sửa tay nếu cần."
            />
            <TextField
              label="Phụ thu"
              value={values.surcharge}
              onChange={set("surcharge")}
              inputMode="numeric"
              suffix="đ"
            />
          </div>
        </Step>
      </div>

      <aside className="@4xl/main:sticky @4xl/main:top-20">
        <section className="overflow-hidden rounded-3xl bg-background">
          <div className="bg-primary p-5 text-primary-foreground">
            <p className="text-xs tracking-wide uppercase opacity-80">Tổng thanh toán</p>
            <p className="mt-2 text-4xl leading-none font-medium tabular-nums">
              {formatMoney(total)}
            </p>
          </div>
          <dl className="flex flex-col gap-3 p-5 text-sm">
            <SummaryRow label="Phòng" value={room ? room.name : "Chưa chọn"} />
            <SummaryRow label="Nhận phòng" value={checkinIso ? formatDateTime(checkinIso) : "—"} />
            <SummaryRow label="Trả phòng" value={checkoutIso ? formatDateTime(checkoutIso) : "—"} />
            <SummaryRow
              label="Khách"
              value={`${values.guestName.trim() || "Chưa nhập"} · ${Number(values.guestCount) || 1} người`}
            />
            <div className="my-1 border-t" />
            <SummaryRow label="Tiền phòng" value={formatMoney(base)} />
            <SummaryRow label="Phụ thu" value={formatMoney(extra)} />
            <SummaryRow label="Dịch vụ" value={formatMoney(servicesTotal)} />
          </dl>
          <div className="flex flex-col gap-2 border-t p-5">
            <p
              role={error ? "alert" : "status"}
              className={cn(
                "text-sm empty:hidden",
                error ? "text-destructive" : "text-muted-foreground",
              )}
            >
              {error || notice}
            </p>
            <Button
              type="submit"
              disabled={pending !== null}
              aria-busy={pending === "create"}
              className="h-12 rounded-full text-base"
            >
              {pending === "create" && <LoaderCircle aria-hidden className="animate-spin" />}
              Tạo booking
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={pending !== null}
              onClick={() => void submit(true)}
              className="h-12 rounded-full text-base"
            >
              {pending === "more" && <LoaderCircle aria-hidden className="animate-spin" />}
              Tạo &amp; tạo thêm
            </Button>
            <Button
              asChild
              variant="ghost"
              className="h-11 rounded-full text-sm text-muted-foreground"
            >
              <Link prefetch={false} href={routes.adminBookings}>
                Quay lại
              </Link>
            </Button>
          </div>
        </section>
      </aside>
    </form>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 truncate text-right tabular-nums">{value}</dd>
    </div>
  );
}
