"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { loadCourtUnits, saveCourtSeries } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { brandFont } from "@/config/fonts";
import { routes } from "@/constants/routes";
import { formatDay, formatMinute } from "@/features/admin/court-booking";
import { formatMoney, toText } from "@/features/admin/format";
import { Checkbox } from "@/components/ui/checkbox";
import type { CourtSeriesPlan } from "@/types/admin";
import { SelectField, SwitchRow, TextField } from "./form-fields";

const TIME_OPTIONS = Array.from({ length: 48 }, (_, index) => ({
  value: String(index * 30),
  label: formatMinute(index * 30),
}));

const Alert = ({ children }: { children: string }) =>
  children ? (
    <p role="alert" className="text-sm text-destructive">
      {children}
    </p>
  ) : null;

/**
 * Tạo chuỗi đặt định kỳ: chọn sân, sân chơi, ngày bắt đầu (các buổi sau cách nhau đúng 7 ngày), khung giờ, số tuần và
 * người đặt. "Xem trước" cho biết ngày nào đặt được (kèm giá) và ngày nào không (kèm lý do) rồi mới tạo; mỗi buổi thành
 * một đơn đã xác nhận, thu tiền từng đơn như thường.
 */
export function CourtSeriesForm({
  courts,
  services,
  today,
}: {
  courts: { id: number; name: string }[];
  services: { id: number; name: string; price: number }[];
  today: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [courtId, setCourtId] = useState("");
  const [units, setUnits] = useState<{ id: number; name: string }[]>([]);
  const [unitId, setUnitId] = useState("");
  const [startDate, setStartDate] = useState(today);
  const [start, setStart] = useState("1080");
  const [end, setEnd] = useState("1140");
  const [weeks, setWeeks] = useState("8");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [skip, setSkip] = useState(true);
  const [picked, setPicked] = useState<number[]>([]);
  const [paidNow, setPaidNow] = useState(false);
  const [method, setMethod] = useState("cash");
  const [plan, setPlan] = useState<CourtSeriesPlan | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!courtId) return;
    let cancelled = false;
    loadCourtUnits(Number(courtId)).then((list) => {
      if (!cancelled) setUnits(list);
    });
    return () => {
      cancelled = true;
    };
  }, [courtId]);

  const change = (apply: () => void) => {
    apply();
    setPlan(null);
    setError("");
  };

  const reset = (next: boolean) => {
    setOpen(next);
    if (next) {
      setPlan(null);
      setError("");
      setStartDate(today);
    }
  };

  const call = async (dryRun: boolean) => {
    if (!courtId || !unitId) return setError("Chọn sân và sân chơi.");
    if (name.trim().length < 2) return setError("Nhập họ tên người đặt.");
    if (!/^(0|\+?84)\d{9}$/.test(phone.trim())) return setError("Số điện thoại chưa đúng.");
    if (Number(start) >= Number(end)) return setError("Giờ kết thúc phải sau giờ bắt đầu.");
    const count = Number(weeks);
    if (!Number.isInteger(count) || count < 1 || count > 26) {
      return setError("Số tuần từ 1 đến 26.");
    }
    setPending(true);
    setError("");
    const result = await saveCourtSeries({
      courtId: Number(courtId),
      unitId: Number(unitId),
      startDate,
      weeks: count,
      startMinute: Number(start),
      endMinute: Number(end),
      buyer: { name: name.trim(), phone: phone.trim(), email: null },
      note: toText(note),
      skipUnavailable: skip,
      dryRun,
      services: picked.map((serviceId) => ({ serviceId, quantity: 1 })),
      paidNow,
      paymentMethod: method === "bank_transfer" ? "bank_transfer" : "cash",
    }).catch(() => null);
    setPending(false);
    if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    if (dryRun) return setPlan(result.data);
    setOpen(false);
    if (result.data.series) router.push(routes.adminCourtSeriesDetail(result.data.series.id));
  };

  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogTrigger asChild>
        <Button type="button" className="h-10 rounded-full px-5 text-sm">
          Tạo đặt định kỳ
        </Button>
      </DialogTrigger>
      <DialogContent className={`${brandFont.className} max-h-[90vh] overflow-y-auto rounded-3xl`}>
        <DialogHeader>
          <DialogTitle>Tạo đặt định kỳ</DialogTitle>
          <DialogDescription>
            Đặt lặp mỗi tuần (cùng thứ với ngày bắt đầu) cho một sân chơi và khung giờ. Mỗi buổi là
            một đơn đã xác nhận; chọn thu đủ tiền ngay hoặc thu từng đơn sau.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField
            label="Sân"
            value={courtId}
            onChange={(value) =>
              change(() => {
                setCourtId(value);
                setUnitId("");
                setUnits([]);
              })
            }
            options={courts.map((court) => ({ value: String(court.id), label: court.name }))}
          />
          <SelectField
            label="Sân chơi"
            value={unitId}
            onChange={(value) => change(() => setUnitId(value))}
            options={units.map((unit) => ({ value: String(unit.id), label: unit.name }))}
          />
          <TextField
            label="Ngày buổi đầu"
            type="date"
            min={today}
            value={startDate}
            onChange={(value) => change(() => setStartDate(value))}
          />
          <TextField
            label="Số tuần"
            type="number"
            inputMode="numeric"
            min={2}
            max={26}
            value={weeks}
            onChange={(value) => change(() => setWeeks(value))}
          />
          <SelectField
            label="Từ giờ"
            value={start}
            onChange={(value) => change(() => setStart(value))}
            options={TIME_OPTIONS}
          />
          <SelectField
            label="Đến giờ"
            hint="Khoảng giờ phải trùng đúng một khung giờ của sân (thường là 1 giờ)."
            value={end}
            onChange={(value) => change(() => setEnd(value))}
            options={TIME_OPTIONS}
          />
          <TextField
            label="Họ tên người đặt"
            value={name}
            onChange={(value) => change(() => setName(value))}
            maxLength={255}
          />
          <TextField
            label="Số điện thoại"
            inputMode="tel"
            value={phone}
            onChange={(value) => change(() => setPhone(value))}
            maxLength={20}
          />
        </div>
        <TextField
          label="Ghi chú (không bắt buộc)"
          value={note}
          onChange={setNote}
          maxLength={1000}
        />
        {services.length > 0 && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium">Dịch vụ thêm cho mỗi buổi</legend>
            {services.map((service) => (
              <label key={service.id} className="flex items-center gap-3 text-sm">
                <Checkbox
                  checked={picked.includes(service.id)}
                  onCheckedChange={(on) =>
                    change(() =>
                      setPicked((current) =>
                        on === true
                          ? [...current, service.id]
                          : current.filter((id) => id !== service.id),
                      ),
                    )
                  }
                />
                <span className="flex-1">{service.name}</span>
                <span className="text-muted-foreground tabular-nums">
                  {formatMoney(service.price)}
                </span>
              </label>
            ))}
            <p className="text-xs text-muted-foreground">
              Dịch vụ phải có ở sân đã chọn; giá theo bảng dịch vụ của sân.
            </p>
          </fieldset>
        )}
        <SwitchRow
          label="Thu đủ tiền ngay cho mọi buổi"
          description="Ghi nhận khoản thu đủ cho từng buổi (kể cả dịch vụ). Tắt thì thu từng đơn như thường."
          checked={paidNow}
          onCheckedChange={(value) => change(() => setPaidNow(value))}
        />
        {paidNow && (
          <SelectField
            label="Phương thức thu"
            value={method}
            onChange={(value) => change(() => setMethod(value))}
            options={[
              { value: "cash", label: "Tiền mặt" },
              { value: "bank_transfer", label: "Chuyển khoản" },
            ]}
          />
        )}
        <SwitchRow
          label="Bỏ qua ngày không đặt được"
          description="Ngày đã có đơn, đang giữ chỗ hoặc bị khoá sẽ được bỏ qua thay vì từ chối cả chuỗi."
          checked={skip}
          onCheckedChange={(value) => change(() => setSkip(value))}
        />
        {plan && (
          <div className="flex flex-col gap-2 rounded-2xl bg-muted p-4 text-sm">
            <ul className="flex max-h-56 flex-col gap-1 overflow-y-auto">
              {plan.dates.map((item) => (
                <li
                  key={item.date}
                  className="flex items-center justify-between gap-3 tabular-nums"
                >
                  <span>{formatDay(item.date)}</span>
                  {item.issue ? (
                    <span className="text-right text-destructive">{item.issue.message}</span>
                  ) : (
                    <span>{formatMoney(item.price)}</span>
                  )}
                </li>
              ))}
            </ul>
            <p>
              Đặt được <strong>{plan.available}</strong> trên {plan.weeks} buổi, tổng{" "}
              <strong>{formatMoney(plan.total)}</strong>.
            </p>
            {plan.unavailable > 0 && !skip && (
              <p className="text-destructive">
                Có {plan.unavailable} ngày không đặt được. Bật &quot;Bỏ qua ngày không đặt
                được&quot; để tạo các buổi còn lại.
              </p>
            )}
          </div>
        )}
        <Alert>{error}</Alert>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" className="rounded-full">
              Đóng
            </Button>
          </DialogClose>
          <Button
            type="button"
            variant={plan ? "outline" : "default"}
            className="rounded-full"
            disabled={pending}
            onClick={() => call(true)}
          >
            {pending && !plan && <LoaderCircle aria-hidden className="animate-spin" />}
            Xem trước
          </Button>
          {plan && (
            <Button
              type="button"
              className="rounded-full"
              disabled={pending || plan.available === 0 || (plan.unavailable > 0 && !skip)}
              onClick={() => call(false)}
            >
              {pending && <LoaderCircle aria-hidden className="animate-spin" />}
              Tạo {plan.available} buổi
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
