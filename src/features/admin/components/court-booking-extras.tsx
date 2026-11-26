"use client";

import { LoaderCircle, Plus, X } from "lucide-react";
import { useState } from "react";
import {
  addCourtBookingExtra,
  addCourtBookingSlot,
  removeCourtBookingExtra,
} from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { formatMinute } from "@/features/admin/court-booking";
import { formatMoney, toAmount } from "@/features/admin/format";
import type { CourtBookingExtra, CourtBookingService } from "@/types/admin";
import { ChoiceField, SelectField, TextField } from "./form-fields";

type Result = { ok: true } | { ok: false; message: string };

/** Chạy một thao tác, giữ trạng thái đang xử lý và thông báo lỗi tiếng Việt */
function useAction() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const run = async (call: () => Promise<Result>) => {
    setPending(true);
    setError("");
    const result = await call().catch(() => null);
    setPending(false);
    if (!result) {
      setError("Không thực hiện được. Vui lòng thử lại.");
      return false;
    }
    if (!result.ok) {
      setError(result.message);
      return false;
    }
    return true;
  };
  return { pending, error, setError, run };
}

const Alert = ({ children }: { children: string }) =>
  children ? (
    <p role="alert" className="text-sm text-destructive">
      {children}
    </p>
  ) : null;

const KIND_LABEL: Record<CourtBookingExtra["kind"], string> = {
  service: "Dịch vụ",
  surcharge: "Phụ thu",
  discount: "Giảm giá",
};

const START_OPTIONS = Array.from({ length: 48 }, (_, index) => ({
  value: String(index * 30),
  label: formatMinute(index * 30),
}));

const LENGTH_OPTIONS = [1, 2, 3, 4, 6].map((half) => ({
  value: String(half * 30),
  label: half === 1 ? "30 phút" : `${(half * 30) / 60} giờ`,
}));

/**
 * Khoản phát sinh của đơn (dịch vụ, phụ thu, giảm giá) và nút thêm khung giờ. Mọi khoản cộng vào tổng tiền; phần còn
 * phải thu hiện ở khối Thu tiền bên cạnh. Gỡ được khoản chưa thu; khoản đã thu thì hoàn tiền cho khách trước.
 */
export function CourtBookingExtras({
  id,
  extras,
  services,
  units,
  editable,
  today,
}: {
  id: number;
  extras: CourtBookingExtra[];
  services: CourtBookingService[];
  units: { id: number; name: string }[];
  /** Đơn còn mở (chờ thanh toán hoặc đã xác nhận) */
  editable: boolean;
  today: string;
}) {
  const [mode, setMode] = useState<"" | "service" | "surcharge" | "discount" | "slot">("");
  const [serviceId, setServiceId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [unitId, setUnitId] = useState(units.length === 1 ? String(units[0].id) : "");
  const [date, setDate] = useState(today);
  const [start, setStart] = useState("360");
  const [length, setLength] = useState("60");
  const { pending, error, setError, run } = useAction();

  const active = extras.filter((extra) => !extra.voided);

  const reset = () => {
    setMode("");
    setServiceId("");
    setQuantity("1");
    setLabel("");
    setAmount("");
    setError("");
  };

  const submit = async () => {
    if (mode === "service") {
      const qty = Number(quantity);
      if (!serviceId) return setError("Chọn dịch vụ.");
      if (!Number.isInteger(qty) || qty < 1) return setError("Số lượng chưa đúng.");
      if (
        await run(() =>
          addCourtBookingExtra(id, {
            kind: "service",
            serviceId: Number(serviceId),
            quantity: qty,
          }),
        )
      ) {
        reset();
      }
    } else if (mode === "surcharge" || mode === "discount") {
      const value = toAmount(amount);
      if (label.trim().length < 2) return setError("Nhập nội dung khoản này.");
      if (value === null || !Number.isInteger(value) || value <= 0) {
        return setError("Nhập số tiền hợp lệ, ví dụ 50000.");
      }
      if (
        await run(() =>
          addCourtBookingExtra(id, { kind: mode, label: label.trim(), amount: value }),
        )
      ) {
        reset();
      }
    } else if (mode === "slot") {
      if (!unitId) return setError("Chọn sân.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError("Chọn ngày.");
      const from = Number(start);
      const to = from + Number(length);
      if (to > 1440) return setError("Khung giờ vượt quá 24 giờ.");
      if (
        await run(() =>
          addCourtBookingSlot(id, {
            unitId: Number(unitId),
            date,
            startMinute: from,
            endMinute: to,
          }),
        )
      ) {
        reset();
      }
    }
  };

  const remove = (extraId: number) => run(() => removeCourtBookingExtra(id, extraId));

  return (
    <section className="rounded-3xl bg-background p-5" aria-labelledby="extras-heading">
      <h2 id="extras-heading" className="text-base font-semibold">
        Phát sinh
      </h2>
      {active.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Chưa có dịch vụ, phụ thu hay giảm giá nào.
        </p>
      ) : (
        <ul className="mt-3 flex flex-col divide-y">
          {active.map((extra) => (
            <li key={extra.id} className="flex items-center gap-3 py-3">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">
                  {extra.label}
                  {extra.quantity > 1 ? ` × ${extra.quantity}` : ""}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {KIND_LABEL[extra.kind]}
                  {extra.note ? ` · ${extra.note}` : ""}
                </span>
              </span>
              <span className="shrink-0 text-sm tabular-nums">
                {extra.amount < 0 ? "-" : ""}
                {formatMoney(Math.abs(extra.amount))}
              </span>
              {editable && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Gỡ ${extra.label}`}
                  disabled={pending}
                  onClick={() => void remove(extra.id)}
                  className="size-8 rounded-full"
                >
                  <X aria-hidden />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {editable && mode === "" && (
        <div className="mt-4 flex flex-wrap gap-2">
          {(
            [
              ["service", "Thêm dịch vụ"],
              ["surcharge", "Phụ thu"],
              ["discount", "Giảm giá"],
              ["slot", "Thêm khung giờ"],
            ] as const
          ).map(([value, text]) => (
            <Button
              key={value}
              type="button"
              variant="outline"
              onClick={() => setMode(value)}
              className="h-10 rounded-full text-sm"
              disabled={value === "service" && services.length === 0}
            >
              <Plus aria-hidden />
              {text}
            </Button>
          ))}
        </div>
      )}
      {editable && mode === "service" && services.length === 0 && (
        <p className="mt-3 text-sm text-muted-foreground">Sân này chưa có dịch vụ nào.</p>
      )}

      {editable && mode !== "" && (
        <form
          className="mt-4 flex flex-col gap-4 rounded-2xl bg-muted p-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          {mode === "service" && (
            <>
              <SelectField
                label="Dịch vụ"
                value={serviceId}
                placeholder="Chọn dịch vụ"
                onChange={setServiceId}
                options={services.map((service) => ({
                  value: String(service.id),
                  label: `${service.name} (${formatMoney(service.price)}${service.unit ? `/${service.unit}` : ""})`,
                }))}
              />
              <TextField
                label="Số lượng"
                inputMode="numeric"
                value={quantity}
                onChange={setQuantity}
              />
            </>
          )}
          {(mode === "surcharge" || mode === "discount") && (
            <>
              <TextField
                label={mode === "surcharge" ? "Nội dung phụ thu" : "Nội dung giảm giá"}
                value={label}
                onChange={setLabel}
                maxLength={255}
              />
              <TextField
                label="Số tiền"
                suffix="đ"
                inputMode="numeric"
                value={amount}
                onChange={setAmount}
              />
            </>
          )}
          {mode === "slot" && (
            <>
              {units.length > 1 && (
                <ChoiceField
                  label="Sân"
                  value={unitId}
                  onChange={(value) => value && setUnitId(value)}
                  options={units.map((unit) => ({ value: String(unit.id), label: unit.name }))}
                />
              )}
              <TextField
                label="Ngày"
                type="date"
                value={date}
                onChange={setDate}
                hint="Giá theo bảng giá của sân; giờ đã có người đặt hoặc đang khoá bị từ chối."
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <SelectField
                  label="Giờ bắt đầu"
                  value={start}
                  onChange={setStart}
                  options={START_OPTIONS}
                />
                <SelectField
                  label="Thời lượng"
                  value={length}
                  onChange={setLength}
                  options={LENGTH_OPTIONS}
                />
              </div>
            </>
          )}
          <Alert>{error}</Alert>
          <div className="flex gap-2">
            <Button type="submit" disabled={pending} className="h-10 rounded-full text-sm">
              {pending && <LoaderCircle aria-hidden className="animate-spin" />}
              Thêm vào đơn
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              onClick={reset}
              className="h-10 rounded-full text-sm"
            >
              Bỏ qua
            </Button>
          </div>
        </form>
      )}
      {mode === "" && <Alert>{error}</Alert>}
    </section>
  );
}
