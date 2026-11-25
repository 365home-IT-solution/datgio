"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { loadCourtCalendar, loadCourtUnits, saveCourtBooking } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { cellKey, formatDay, formatRange } from "@/features/admin/court-booking";
import { formatMoney, toAmount, toText } from "@/features/admin/format";
import { cn } from "@/lib/utils";
import type { CourtBookingSlotInput, CourtCalendar, CustomerHit, Partner } from "@/types/admin";
import { CourtSlotGrid } from "./court-slot-grid";
import { CustomerLookup } from "./customer-lookup";
import { ChoiceField, FormSection, SelectField, TextAreaField, TextField } from "./form-fields";

/** Giá trị của ô "Đối tác" cho các chi nhánh chưa gán đối tác */
const NO_PARTNER = "none";

export type BookingCourt = {
  id: number;
  name: string;
  /** null = chưa gán đối tác */
  partnerId: string | null;
  category: string;
};

type Unit = { id: number; name: string };

type Picked = { date: string; start: number; end: number; price: number };

/** Gộp các ô giờ liền nhau trong cùng một ngày thành một khung để hiển thị */
function toGroups(calendar: CourtCalendar | null, selected: Set<string>) {
  if (!calendar) return [] as Picked[];
  const groups: Picked[] = [];
  for (const day of calendar.dates) {
    for (const slot of calendar.slots) {
      if (!selected.has(cellKey(day.date, slot.start))) continue;
      const price = calendar.cells[day.date]?.[String(slot.start)]?.price ?? 0;
      const last = groups.at(-1);
      if (last && last.date === day.date && last.end === slot.start) {
        last.end = slot.end;
        last.price += price;
      } else {
        groups.push({ date: day.date, start: slot.start, end: slot.end, price });
      }
    }
  }
  return groups;
}

/**
 * Tạo đơn đặt sân tại quầy, theo luồng của 365sport: chọn Đối tác, rồi Chi nhánh, rồi Sân, rồi bấm các ô trong lưới
 * Ngày × Khung giờ (nhiều ô, nhiều ngày; mỗi đơn chỉ một sân), sau đó nhập thông tin khách và tiền đã thu.
 * Đổi sân thì xoá các khung giờ đã chọn. Giá chính thức do backend tính từ bảng giá của sân.
 */
export function CourtBookingForm({
  partners,
  courts,
  initial,
}: {
  partners: Partner[];
  courts: BookingCourt[];
  initial: {
    partnerId: string;
    courtId: string;
    unitId: string;
    units: Unit[];
    calendar: CourtCalendar | null;
    /** Ô chọn sẵn (từ lịch sân), dạng `<ngày>|<phút bắt đầu>` */
    cells: string[];
  };
}) {
  const router = useRouter();
  const [partnerId, setPartnerId] = useState(initial.partnerId);
  const [courtId, setCourtId] = useState(initial.courtId);
  const [units, setUnits] = useState<Unit[]>(initial.units);
  const [unitId, setUnitId] = useState(initial.unitId);
  const [calendar, setCalendar] = useState(initial.calendar);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(() => new Set(initial.cells));
  const [priceType, setPriceType] = useState("");
  const [member, setMember] = useState<CustomerHit | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [adminNote, setAdminNote] = useState("");
  const [paid, setPaid] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const request = useRef(0);

  const hasUnassigned = courts.some((court) => court.partnerId === null);
  const partnerOptions = [
    ...partners.map((partner) => ({ value: partner.id, label: partner.name })),
    ...(hasUnassigned ? [{ value: NO_PARTNER, label: "Chưa gán đối tác" }] : []),
  ];
  const courtOptions = courts
    .filter((court) =>
      partnerId === NO_PARTNER ? court.partnerId === null : court.partnerId === partnerId,
    )
    .map((court) => ({ value: String(court.id), label: `${court.name} (${court.category})` }));

  const loadCalendar = async (nextCourt: string, nextUnit: string) => {
    const id = ++request.current;
    setSelected(new Set());
    setError("");
    if (!nextCourt || !nextUnit) return setCalendar(null);
    setLoading(true);
    const result = await loadCourtCalendar(Number(nextCourt), Number(nextUnit)).catch(() => null);
    if (id !== request.current) return; // đã có lần chọn mới hơn
    setLoading(false);
    setCalendar(result);
    if (!result) setError("Không tải được lịch của sân này. Vui lòng thử lại.");
  };

  const pickPartner = (value: string) => {
    request.current += 1;
    setPartnerId(value);
    setCourtId("");
    setUnits([]);
    setUnitId("");
    setCalendar(null);
    setSelected(new Set());
  };

  const pickCourt = async (value: string) => {
    setCourtId(value);
    setUnitId("");
    setUnits([]);
    void loadCalendar("", "");
    if (!value) return;
    const list = await loadCourtUnits(Number(value)).catch(() => []);
    setUnits(list);
    // Chi nhánh chỉ có một sân thì chọn luôn
    if (list.length === 1) {
      setUnitId(String(list[0].id));
      void loadCalendar(value, String(list[0].id));
    }
  };

  const pickUnit = (value: string) => {
    setUnitId(value);
    void loadCalendar(courtId, value);
  };

  const toggle = (date: string, start: number) =>
    setSelected((current) => {
      const key = cellKey(date, start);
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const groups = toGroups(calendar, selected);
  const total = groups.reduce((sum, group) => sum + group.price, 0);
  const columnNames = calendar?.columns.map((column) => column.name) ?? [];
  const baseName = columnNames[0] ?? "";
  const chosenType = priceType || baseName;

  const submit = async () => {
    if (!partnerId) return setError("Vui lòng chọn đối tác.");
    if (!courtId) return setError("Vui lòng chọn chi nhánh.");
    if (!unitId || !calendar) return setError("Vui lòng chọn sân.");
    if (selected.size === 0) return setError("Vui lòng chọn ít nhất một khung giờ.");
    if (name.trim().length < 2) return setError("Vui lòng nhập tên khách hàng.");
    if (!/^(0|\+?84)\d{9}$/.test(phone.trim())) return setError("Số điện thoại chưa đúng.");
    const paidAmount = toAmount(paid) ?? 0;
    if (!Number.isInteger(paidAmount) || paidAmount < 0) {
      return setError("Số tiền đã thu chưa đúng, ví dụ 350000.");
    }

    const column = calendar.columns.find((candidate) => candidate.name === chosenType);
    const slots: CourtBookingSlotInput[] = [];
    for (const day of calendar.dates) {
      for (const slot of calendar.slots) {
        if (!selected.has(cellKey(day.date, slot.start))) continue;
        slots.push({
          unitId: Number(unitId),
          date: day.date,
          startMinute: slot.start,
          endMinute: slot.end,
          // Cột gốc để backend tự chọn; chỉ gửi id khi chọn loại giá khác
          ...(column && column.name !== baseName ? { columnId: column.id } : {}),
        });
      }
    }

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
      if (/đã có người|người khác/.test(result.message)) void loadCalendar(courtId, unitId);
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
        <FormSection title="Chọn sân">
          <div className="grid gap-5 md:grid-cols-2">
            <SelectField
              label="Đối tác"
              value={partnerId}
              placeholder="Chọn đối tác"
              onChange={pickPartner}
              options={partnerOptions}
              hint={partnerOptions.length === 0 ? "Chưa có đối tác nào." : undefined}
            />
            <SelectField
              label="Chi nhánh"
              value={courtId}
              placeholder={partnerId ? "Chọn chi nhánh" : "Chọn đối tác trước"}
              onChange={(value) => void pickCourt(value)}
              options={courtOptions}
              hint={
                partnerId && courtOptions.length === 0
                  ? "Đối tác này chưa có chi nhánh."
                  : undefined
              }
            />
          </div>
          {courtId && units.length > 0 && (
            <ChoiceField
              label="Chọn sân"
              value={unitId}
              onChange={(value) => value && pickUnit(value)}
              options={units.map((unit) => ({ value: String(unit.id), label: unit.name }))}
              hint="Mỗi đơn đặt một sân. Đổi sân thì các khung giờ đã chọn được bỏ."
            />
          )}
        </FormSection>

        <FormSection
          title="Chọn ngày và khung giờ"
          description="Bấm các ô còn trống (chọn được nhiều ô, nhiều ngày). Giá hiển thị là giá của từng khung giờ."
        >
          {loading ? (
            <p className="flex items-center gap-2 text-muted-foreground">
              <LoaderCircle aria-hidden className="size-4 animate-spin" />
              Đang tải lịch…
            </p>
          ) : !calendar ? (
            <p className="rounded-2xl border border-dashed p-6 text-center text-muted-foreground">
              Chọn đối tác, chi nhánh và sân để xem lưới khung giờ.
            </p>
          ) : (
            <CourtSlotGrid
              key={`${calendar.unit.id}-${calendar.today}`}
              calendar={calendar}
              selected={selected}
              onToggle={toggle}
            />
          )}
        </FormSection>

        <FormSection title="Khách hàng" description="Khách gọi điện hoặc đặt trực tiếp tại quầy.">
          <CustomerLookup
            selected={member}
            onSelect={(customer) => {
              setMember(customer);
              if (customer) {
                setName(customer.name);
                setPhone(customer.phone);
              }
            }}
          />
          <div className="grid gap-5 md:grid-cols-2">
            <TextField label="Tên khách hàng" value={name} onChange={setName} maxLength={255} />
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
            {selected.size} khung giờ. Giá chính thức do hệ thống tính từ bảng giá khi tạo đơn.
          </p>
        </section>

        <section className="flex flex-col gap-4 rounded-3xl bg-background p-5">
          <h2 className="text-base font-semibold">Khung giờ đã chọn</h2>
          {groups.length === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa chọn ô giờ nào.</p>
          ) : (
            <ul className="flex flex-col divide-y">
              {groups.map((group) => (
                <li key={`${group.date}-${group.start}`} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium tabular-nums">
                      {formatRange(group.start, group.end)}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {formatDay(group.date)} · {calendar?.unit.name}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm tabular-nums">{formatMoney(group.price)}</span>
                </li>
              ))}
            </ul>
          )}

          {columnNames.length > 1 && (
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
            <p role="alert" className={cn("text-sm text-destructive")}>
              {error}
            </p>
          )}
          <Button
            type="submit"
            disabled={saving || selected.size === 0}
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
