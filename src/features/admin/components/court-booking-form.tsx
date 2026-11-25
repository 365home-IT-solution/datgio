"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { loadCourtAvailability, saveCourtBooking } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { formatMinute, formatRange } from "@/features/admin/court-booking";
import { formatMoney, toAmount, toText } from "@/features/admin/format";
import { cn } from "@/lib/utils";
import type { CourtAvailability, CourtBookingSlotInput } from "@/types/admin";
import { ChoiceField, FormSection, SelectField, TextAreaField, TextField } from "./form-fields";

type CourtOption = { id: number; name: string; category: string };

const MIN_MINUTES = 60;
const MAX_MINUTES = 8 * 60;

type Range = { unitId: number; unitName: string; start: number; end: number; price: number };

/** Gộp các ô 30 phút đã chọn thành khung giờ liền nhau theo từng sân chơi */
function toRanges(availability: CourtAvailability | null, selected: Set<string>): Range[] {
  if (!availability) return [];
  const ranges: Range[] = [];
  for (const unit of availability.units) {
    const cells = unit.cells
      .filter((cell) => selected.has(`${unit.id}:${cell.start}`))
      .sort((a, b) => a.start - b.start);
    for (const cell of cells) {
      // Tiền một ô = giá một giờ × số giờ của ô (giá chính thức do backend tính khi tạo đơn)
      const price = ((cell.price ?? 0) * (cell.end - cell.start)) / 60;
      const last = ranges.at(-1);
      if (last && last.unitId === unit.id && last.end === cell.start) {
        last.end = cell.end;
        last.price += price;
      } else {
        ranges.push({
          unitId: unit.id,
          unitName: unit.name,
          start: cell.start,
          end: cell.end,
          price,
        });
      }
    }
  }
  return ranges;
}

const toNumber = (value: string) => {
  const amount = toAmount(value);
  return amount === null ? 0 : amount;
};

/**
 * Tạo đơn đặt sân tại quầy: chọn sân và ngày, bấm các ô giờ trống của từng sân chơi (các ô liền nhau gộp thành một
 * khung giờ), nhập người đặt và số tiền đã thu. Giá chính thức do backend tính từ bảng giá của sân.
 */
export function CourtBookingForm({
  courts,
  initialCourtId,
  initialDate,
  initialAvailability,
  initialCells,
  today,
}: {
  courts: CourtOption[];
  initialCourtId: number | null;
  initialDate: string;
  initialAvailability: CourtAvailability | null;
  /** Ô chọn sẵn, dạng `<sân chơi>:<phút bắt đầu>` (từ lịch sân) */
  initialCells: string[];
  today: string;
}) {
  const router = useRouter();
  const [courtId, setCourtId] = useState(initialCourtId ? String(initialCourtId) : "");
  const [date, setDate] = useState(initialDate);
  const [availability, setAvailability] = useState(initialAvailability);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(() => new Set(initialCells));
  const [priceType, setPriceType] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [adminNote, setAdminNote] = useState("");
  const [paid, setPaid] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const request = useRef(0);

  const reload = async (nextCourt: string, nextDate: string) => {
    const id = ++request.current;
    setSelected(new Set());
    setError("");
    if (!nextCourt || !nextDate) return setAvailability(null);
    setLoading(true);
    const result = await loadCourtAvailability(Number(nextCourt), nextDate).catch(() => null);
    if (id !== request.current) return; // đã có lần chọn mới hơn
    setLoading(false);
    setAvailability(result);
    if (!result) setError("Không tải được giờ trống của sân. Vui lòng thử lại.");
  };

  const toggle = (key: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const ranges = toRanges(availability, selected);
  const total = ranges.reduce((sum, range) => sum + range.price, 0);
  const columnNames = availability?.units[0]?.columns.map((column) => column.name) ?? [];
  const baseName = columnNames[0] ?? "";
  const chosenType = priceType || baseName;
  const hasPriceTypes = columnNames.length > 1;

  const submit = async () => {
    if (!courtId || !availability) return setError("Vui lòng chọn sân và ngày.");
    if (ranges.length === 0) return setError("Vui lòng chọn ít nhất một khung giờ.");
    const short = ranges.find((range) => range.end - range.start < MIN_MINUTES);
    if (short) {
      return setError(`${short.unitName}: mỗi khung giờ tối thiểu ${MIN_MINUTES / 60} giờ.`);
    }
    const long = ranges.find((range) => range.end - range.start > MAX_MINUTES);
    if (long) return setError(`${long.unitName}: mỗi khung giờ tối đa ${MAX_MINUTES / 60} giờ.`);
    if (name.trim().length < 2) return setError("Vui lòng nhập họ tên người đặt.");
    if (!/^(0|\+?84)\d{9}$/.test(phone.trim())) return setError("Số điện thoại chưa đúng.");
    const paidAmount = toAmount(paid) ?? 0;
    if (!Number.isInteger(paidAmount) || paidAmount < 0) {
      return setError("Số tiền đã thu chưa đúng, ví dụ 350000.");
    }

    const slots: CourtBookingSlotInput[] = ranges.map((range) => {
      const unit = availability.units.find((candidate) => candidate.id === range.unitId);
      const column = unit?.columns.find((candidate) => candidate.name === chosenType);
      return {
        unitId: range.unitId,
        date,
        startMinute: range.start,
        endMinute: range.end,
        // Cột gốc để backend tự chọn; chỉ gửi id khi chọn loại giá khác
        ...(column && column.name !== baseName ? { columnId: column.id } : {}),
      };
    });

    setSaving(true);
    setError("");
    const result = await saveCourtBooking({
      courtId: Number(courtId),
      slots,
      buyer: { name: name.trim(), phone: phone.trim(), email: toText(email) },
      note: toText(note),
      adminNote: toText(adminNote),
      paidAmount,
    }).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không tạo được đơn. Vui lòng thử lại.");
    if (!result.ok) {
      // Giờ vừa có người khác đặt: tải lại lưới để thấy ô đã kín
      if (/đã có người|người khác/.test(result.message)) void reload(courtId, date);
      return setError(result.message);
    }
    router.replace(routes.adminCourtBooking(result.data.id));
  };

  return (
    <form
      className="grid items-start gap-4 @4xl/main:grid-cols-[minmax(0,1fr)_20rem]"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="rounded-3xl bg-background p-5 md:p-8">
        <FormSection title="Sân và ngày chơi">
          <div className="grid gap-5 md:grid-cols-2">
            <SelectField
              label="Sân thể thao"
              value={courtId}
              placeholder="Chọn sân"
              onChange={(value) => {
                setCourtId(value);
                void reload(value, date);
              }}
              options={courts.map((court) => ({
                value: String(court.id),
                label: `${court.name} (${court.category})`,
              }))}
            />
            <TextField
              label="Ngày chơi"
              type="date"
              min={today}
              value={date}
              onChange={(value) => {
                setDate(value);
                void reload(courtId, value);
              }}
            />
          </div>
        </FormSection>

        <FormSection
          title="Chọn giờ"
          description="Bấm các ô giờ trống của từng sân chơi; các ô liền nhau gộp thành một khung giờ (tối thiểu 1 giờ)."
        >
          {loading ? (
            <p className="flex items-center gap-2 text-muted-foreground">
              <LoaderCircle aria-hidden className="size-4 animate-spin" />
              Đang tải giờ trống…
            </p>
          ) : !availability ? (
            <p className="text-muted-foreground">Chọn sân và ngày để xem giờ trống.</p>
          ) : availability.units.length === 0 ? (
            <p className="text-muted-foreground">Sân này chưa có sân chơi nào đang bật.</p>
          ) : (
            <div className="flex flex-col gap-6">
              {availability.units.map((unit) => (
                <div key={unit.id} className="flex flex-col gap-3">
                  <h3 className="text-base font-semibold">{unit.name}</h3>
                  {unit.cells.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Không có giờ mở cửa vào ngày này hoặc chưa có bảng giá.
                    </p>
                  ) : (
                    <ul className="flex flex-wrap gap-2">
                      {unit.cells.map((cell) => {
                        const key = `${unit.id}:${cell.start}`;
                        const on = selected.has(key);
                        const free = cell.state === "free";
                        return (
                          <li key={key}>
                            <Button
                              type="button"
                              variant="outline"
                              disabled={!free}
                              aria-pressed={on}
                              aria-label={`${unit.name} ${formatRange(cell.start, cell.end)}${
                                free ? "" : `, ${STATE_LABEL[cell.state]}`
                              }`}
                              onClick={() => toggle(key)}
                              className={cn(
                                "h-14 min-w-20 flex-col gap-0 rounded-xl px-3 text-sm tabular-nums",
                                on &&
                                  "border-foreground bg-foreground text-background hover:bg-foreground/90 hover:text-background",
                                cell.state === "booked" && "bg-muted line-through",
                                cell.state === "held" && "bg-warning/20",
                              )}
                            >
                              <span className="font-medium">{formatMinute(cell.start)}</span>
                              <span
                                className={cn(
                                  "text-[11px] font-normal",
                                  on ? "text-background/70" : "text-muted-foreground",
                                )}
                              >
                                {free
                                  ? `${Math.round((cell.price ?? 0) / 1000)}k/giờ`
                                  : STATE_LABEL[cell.state]}
                              </span>
                            </Button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
        </FormSection>

        <FormSection title="Người đặt" description="Khách gọi điện hoặc đặt trực tiếp tại quầy.">
          <div className="grid gap-5 md:grid-cols-2">
            <TextField label="Họ tên" value={name} onChange={setName} maxLength={255} />
            <TextField
              label="Số điện thoại"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={setPhone}
              maxLength={20}
            />
            <TextField
              label="Email (không bắt buộc)"
              type="email"
              value={email}
              onChange={setEmail}
              maxLength={255}
              className="md:col-span-2"
            />
          </div>
          <TextAreaField
            label="Ghi chú của khách"
            rows={2}
            maxLength={1000}
            value={note}
            onChange={setNote}
          />
          <TextAreaField
            label="Ghi chú nội bộ"
            hint="Chỉ nhân viên thấy."
            rows={2}
            maxLength={1000}
            value={adminNote}
            onChange={setAdminNote}
          />
        </FormSection>
      </div>

      <aside className="flex flex-col gap-4 @4xl/main:sticky @4xl/main:top-20">
        <section className="rounded-3xl bg-primary p-5 text-primary-foreground">
          <p className="text-xs tracking-wide uppercase opacity-80">Tạm tính</p>
          <p className="mt-2 text-4xl leading-none font-medium tabular-nums">
            {formatMoney(total)}
          </p>
          <p className="mt-3 text-sm opacity-80">
            {ranges.length} khung giờ. Giá chính thức do hệ thống tính từ bảng giá khi tạo đơn.
          </p>
        </section>

        <section className="flex flex-col gap-4 rounded-3xl bg-background p-5">
          <h2 className="text-base font-semibold">Khung giờ đã chọn</h2>
          {ranges.length === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa chọn ô giờ nào.</p>
          ) : (
            <ul className="flex flex-col divide-y">
              {ranges.map((range) => {
                const bad =
                  range.end - range.start < MIN_MINUTES || range.end - range.start > MAX_MINUTES;
                return (
                  <li
                    key={`${range.unitId}-${range.start}`}
                    className="flex items-center gap-3 py-2.5"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium tabular-nums">
                        {formatRange(range.start, range.end)}
                      </span>
                      <span
                        className={cn(
                          "block text-xs",
                          bad ? "text-destructive" : "text-muted-foreground",
                        )}
                      >
                        {range.unitName}
                        {bad ? ` · cần từ ${MIN_MINUTES / 60} đến ${MAX_MINUTES / 60} giờ` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm tabular-nums">
                      {formatMoney(range.price)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          {hasPriceTypes && (
            <ChoiceField
              label="Loại giá"
              hint={
                chosenType !== baseName
                  ? `Tạm tính theo "${baseName}"; giá "${chosenType}" tính khi tạo đơn.`
                  : undefined
              }
              value={chosenType}
              onChange={(value) => value && setPriceType(value)}
              options={columnNames.map((column) => ({ value: column, label: column }))}
            />
          )}

          <TextField
            label="Đã thu"
            suffix="đ"
            inputMode="numeric"
            hint="Tiền mặt thu ngay. Để trống nếu chưa thu."
            value={paid}
            onChange={setPaid}
          />
          <Button
            type="button"
            variant="outline"
            disabled={total === 0}
            onClick={() => setPaid(String(Math.round(total)))}
            className="h-10 rounded-full text-sm"
          >
            Thu đủ {formatMoney(Math.round(total))}
          </Button>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button
            type="submit"
            disabled={saving || ranges.length === 0 || toNumber(paid) < 0}
            className="h-12 rounded-xl text-base"
          >
            {saving && <LoaderCircle aria-hidden className="animate-spin" />}
            Tạo đơn
          </Button>
        </section>
      </aside>
    </form>
  );
}

const STATE_LABEL = {
  free: "Trống",
  booked: "Đã đặt",
  held: "Đang giữ",
  past: "Đã qua",
} as const;
