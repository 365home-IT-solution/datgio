"use client";

import { LoaderCircle, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  loadCourtCalendar,
  holdCourtSlot,
  loadCourtServices,
  loadCourtUnits,
  loadUsablePackages,
  previewCourtBooking,
  releaseCourtHold,
  saveCourtBooking,
} from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { cellKey, formatDay, formatRange } from "@/features/admin/court-booking";
import { loadCoachOptions } from "@/features/coach/actions";
import { loadCorporateOptions } from "@/features/corporate/actions";
import { useCourtEvents } from "@/features/court/use-court-events";
import { formatMoney, toAmount, toText } from "@/features/admin/format";
import { cn } from "@/lib/utils";
import type { Coach } from "@/types/coach";
import type { CorporateAccount } from "@/types/corporate";
import type {
  CourtBookingService,
  CourtBookingSlotInput,
  CourtCalendar,
  CourtCustomerPackage,
  CourtPricePreview,
  CustomerHit,
  Partner,
} from "@/types/admin";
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
      const quoted = calendar.cells[day.date]?.[String(slot.start)];
      // Tiền ước tính theo giá đã trừ khuyến mãi của khung (giống số tiền khi tạo đơn)
      const price = Math.max(0, (quoted?.price ?? 0) - (quoted?.discount ?? 0));
      // Như 365sport: mỗi khung giờ là một mục riêng của đơn, không gộp các khung liền nhau
      groups.push({ date: day.date, start: slot.start, end: slot.end, price });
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
  const [member, setMember] = useState<CustomerHit | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [adminNote, setAdminNote] = useState("");
  const [paid, setPaid] = useState("");
  const [teamName, setTeamName] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<"confirmed" | "pending">("pending");
  const [deposit, setDeposit] = useState("");
  const [method, setMethod] = useState<"cash" | "bank_transfer">("cash");
  const [totalOverride, setTotalOverride] = useState("");
  const [packages, setPackages] = useState<CourtCustomerPackage[]>([]);
  const [packageId, setPackageId] = useState("");
  const [corporates, setCorporates] = useState<CorporateAccount[]>([]);
  const [corporateId, setCorporateId] = useState("");
  const [coaches, setCoaches] = useState<Coach[]>([]);
  const [coachId, setCoachId] = useState("");
  const [courtServices, setCourtServices] = useState<CourtBookingService[]>([]);
  /** Số lượng dịch vụ đã chọn theo mã dịch vụ */
  const [serviceQty, setServiceQty] = useState<Record<number, string>>({});
  const [adjustments, setAdjustments] = useState<
    { kind: "surcharge" | "discount"; label: string; amount: string }[]
  >([]);
  const [preview, setPreview] = useState<CourtPricePreview | null>(null);
  const [previewError, setPreviewError] = useState("");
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

  // Thời gian thực: có đơn mới hoặc huỷ ở sân đang chọn thì tải lại lịch, giữ các ô đang chọn còn trống
  const live = useRef({ courtId, unitId, selected });
  useEffect(() => {
    live.current = { courtId, unitId, selected };
  });
  useCourtEvents(courtId ? Number(courtId) : null, () => {
    const { courtId: court, unitId: unit, selected: picked } = live.current;
    if (!court || !unit) return;
    const id = request.current;
    void loadCourtCalendar(Number(court), Number(unit))
      .then((result) => {
        if (!result || id !== request.current) return;
        setCalendar(result);
        const lost = [...picked].filter((key) => {
          const [day, start] = key.split("|");
          // "held" là chính mình đang giữ chỗ nên không tính là mất
          const state = result.cells[day]?.[start]?.state;
          return (
            state === undefined || state === "booked" || state === "blocked" || state === "past"
          );
        });
        if (lost.length > 0) {
          setSelected((current) => new Set([...current].filter((key) => !lost.includes(key))));
          setError("Có khung giờ bạn chọn vừa được người khác đặt, đã bỏ chọn khung giờ đó.");
        }
      })
      .catch(() => undefined);
  });

  // Giữ chỗ tạm các ô đang chọn (như TimeslotHold của 365sport): khách và admin khác thấy ô bị khoá ngay, không đặt trùng
  // được. Bỏ chọn, đổi sân hoặc rời trang thì bỏ giữ; hết 5 phút tự nhả nên trang tự làm mới hạn khi còn mở.
  const holds = useRef(new Map<string, number>());
  const holding = useRef(new Set<string>());
  const slotOf = (key: string) => {
    const [date, start] = key.split("|");
    const row = calendar?.slots.find((item) => String(item.start) === start);
    return row && unitId
      ? { unitId: Number(unitId), date, startMinute: row.start, endMinute: row.end }
      : null;
  };
  const slotOfRef = useRef(slotOf);
  useEffect(() => {
    slotOfRef.current = slotOf;
    live.current.selected = selected;
    for (const [key, id] of holds.current) {
      if (selected.has(key)) continue;
      holds.current.delete(key);
      void releaseCourtHold(id);
    }
    if (!courtId || !calendar) return;
    for (const key of selected) {
      const slot = slotOf(key);
      if (!slot || holds.current.has(key) || holding.current.has(key)) continue;
      holding.current.add(key);
      void holdCourtSlot(Number(courtId), slot)
        .then((result) => {
          if (result.ok) {
            // Đã bỏ chọn trong lúc chờ: nhả luôn
            if (live.current.selected.has(key)) holds.current.set(key, result.data.id);
            else void releaseCourtHold(result.data.id);
          } else {
            setSelected((current) => new Set([...current].filter((item) => item !== key)));
            setError(result.message);
          }
        })
        .catch(() => undefined)
        .finally(() => holding.current.delete(key));
    }
    // slotOf chỉ phụ thuộc calendar và unitId
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, courtId, unitId, calendar]);

  useEffect(() => {
    const refresh = setInterval(() => {
      for (const key of holds.current.keys()) {
        const slot = slotOfRef.current(key);
        if (slot && live.current.courtId) void holdCourtSlot(Number(live.current.courtId), slot);
      }
    }, 3 * 60_000);
    const held = holds.current;
    return () => {
      clearInterval(refresh);
      for (const id of held.values()) void releaseCourtHold(id);
      held.clear();
    };
  }, []);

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
    setCourtServices([]);
    setServiceQty({});
    void loadCalendar("", "");
    if (!value) return;
    void loadCourtServices(Number(value))
      .then(setCourtServices)
      .catch(() => setCourtServices([]));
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

  /** Khung giờ đã chọn ở dạng gửi cho backend */
  const buildSlots = (): CourtBookingSlotInput[] => {
    if (!calendar || !unitId) return [];
    const slots: CourtBookingSlotInput[] = [];
    for (const day of calendar.dates) {
      for (const slot of calendar.slots) {
        if (!selected.has(cellKey(day.date, slot.start))) continue;
        slots.push({
          unitId: Number(unitId),
          date: day.date,
          startMinute: slot.start,
          endMinute: slot.end,
        });
      }
    }
    return slots;
  };

  const buildServices = () =>
    courtServices
      .map((service) => ({ serviceId: service.id, quantity: Number(serviceQty[service.id] ?? 0) }))
      .filter((item) => Number.isInteger(item.quantity) && item.quantity > 0);

  /** Phụ thu / giảm giá đã nhập đủ nội dung và số tiền hợp lệ */
  const buildAdjustments = () =>
    adjustments.flatMap((item) => {
      const amount = toAmount(item.amount);
      if (item.label.trim().length < 2 || amount === null || !Number.isInteger(amount)) return [];
      return amount > 0 ? [{ kind: item.kind, label: item.label.trim(), amount }] : [];
    });

  const overrideValue = totalOverride.trim() === "" ? undefined : toAmount(totalOverride);

  // Giá chính thức do backend tính: hỏi lại sau khi người dùng dừng thao tác 0,4 giây
  const pricingKey = JSON.stringify([
    courtId,
    unitId,
    [...selected].sort(),
    serviceQty,
    adjustments,
    totalOverride,
    packageId,
    coachId,
  ]);
  // Gói nhiều buổi còn dùng được của khách (theo số điện thoại) cho sân đang chọn
  const phoneKey = phone.trim();
  useEffect(() => {
    let cancelled = false;
    if (!courtId || !/^(0|\+?84)\d{9}$/.test(phoneKey)) {
      void Promise.resolve([] as CourtCustomerPackage[]).then((items) => {
        if (cancelled) return;
        setPackages(items);
        setPackageId("");
      });
      return () => {
        cancelled = true;
      };
    }
    void loadUsablePackages(phoneKey, Number(courtId), []).then((items) => {
      if (cancelled) return;
      setPackages(items);
      setPackageId((current) => (items.some((item) => String(item.id) === current) ? current : ""));
    });
    return () => {
      cancelled = true;
    };
  }, [courtId, phoneKey]);

  // Công ty còn hoạt động để đặt bằng hạn mức giờ
  useEffect(() => {
    let cancelled = false;
    void loadCorporateOptions().then((items) => {
      if (!cancelled) setCorporates(items);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // HLV của chi nhánh, bỏ HLV đang bận ở các khung giờ đã chọn
  const coachSlotsKey = JSON.stringify([courtId, [...selected].sort(), unitId]);
  useEffect(() => {
    let cancelled = false;
    if (!courtId) {
      void Promise.resolve([] as Coach[]).then((items) => {
        if (cancelled) return;
        setCoaches(items);
        setCoachId("");
      });
      return () => {
        cancelled = true;
      };
    }
    void loadCoachOptions(Number(courtId), buildSlots()).then((items) => {
      if (cancelled) return;
      setCoaches(items);
      setCoachId((current) => (items.some((item) => String(item.id) === current) ? current : ""));
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coachSlotsKey]);

  const previewRequest = useRef(0);
  useEffect(() => {
    const id = ++previewRequest.current;
    const slots = buildSlots();
    if (!courtId || slots.length === 0) return;
    const timer = setTimeout(async () => {
      const result = await previewCourtBooking({
        courtId: Number(courtId),
        slots,
        services: buildServices(),
        adjustments: buildAdjustments(),
        ...(overrideValue !== undefined && overrideValue !== null
          ? { totalOverride: overrideValue }
          : {}),
        ...(packageId ? { customerPackageId: Number(packageId) } : {}),
        ...(coachId ? { coachId: Number(coachId) } : {}),
      }).catch(() => null);
      if (id !== previewRequest.current) return;
      if (result?.ok) {
        setPreview(result.data);
        setPreviewError("");
      } else {
        setPreview(null);
        setPreviewError(result ? result.message : "Không tính được giá. Vui lòng thử lại.");
      }
    }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pricingKey]);

  // Chưa chọn khung giờ thì bỏ kết quả xem trước cũ
  const shownPreview = selected.size > 0 ? preview : null;
  const grandTotal = shownPreview?.total ?? total;

  const submit = async () => {
    if (!partnerId) return setError("Vui lòng chọn đối tác.");
    if (!courtId) return setError("Vui lòng chọn chi nhánh.");
    if (!unitId || !calendar) return setError("Vui lòng chọn sân.");
    if (selected.size === 0) return setError("Vui lòng chọn ít nhất một khung giờ.");
    if (name.trim().length < 2) return setError("Vui lòng nhập tên khách hàng.");
    if (!/^(0|\+?84)\d{9}$/.test(phone.trim())) return setError("Số điện thoại chưa đúng.");
    if (corporateId && packageId) {
      return setError("Không dùng cùng lúc gói nhiều buổi và hạn mức doanh nghiệp.");
    }
    const paidAmount = corporateId ? 0 : (toAmount(paid) ?? 0);
    if (!Number.isInteger(paidAmount) || paidAmount < 0) {
      return setError("Số tiền đã thu chưa đúng, ví dụ 350000.");
    }
    const depositAmount = status === "pending" && !corporateId ? (toAmount(deposit) ?? 0) : 0;
    if (!Number.isInteger(depositAmount) || depositAmount < 0) {
      return setError("Tiền cọc chưa đúng, ví dụ 100000.");
    }
    if (overrideValue === null || (overrideValue !== undefined && overrideValue < 0)) {
      return setError("Tổng tiền sửa tay chưa đúng, ví dụ 350000.");
    }
    if (adjustments.some((item) => item.label.trim() !== "" || item.amount.trim() !== "")) {
      if (buildAdjustments().length !== adjustments.length) {
        return setError("Phụ thu / giảm giá cần nội dung và số tiền hợp lệ, hoặc bỏ dòng đó đi.");
      }
    }

    setSaving(true);
    setError("");
    const result = await saveCourtBooking({
      courtId: Number(courtId),
      slots: buildSlots(),
      services: buildServices(),
      adjustments: buildAdjustments(),
      ...(overrideValue !== undefined ? { totalOverride: overrideValue } : {}),
      ...(packageId ? { customerPackageId: Number(packageId) } : {}),
      ...(corporateId ? { corporateAccountId: Number(corporateId) } : {}),
      ...(coachId ? { coachId: Number(coachId) } : {}),
      buyer: { name: name.trim(), phone: phone.trim(), email: toText(email) },
      note: toText(note),
      adminNote: toText(adminNote),
      teamName: toText(teamName),
      description: toText(description),
      status,
      depositAmount,
      paidAmount,
      paymentMethod: method,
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
            {packages.length > 0 && (
              <SelectField
                label="Dùng gói nhiều buổi"
                value={packageId}
                onChange={setPackageId}
                placeholder="Không dùng gói"
                clearLabel="Không dùng gói"
                options={packages.map((item) => ({
                  value: String(item.id),
                  label: `${item.name} · còn ${item.sessionsRemaining}/${item.sessionsTotal} buổi`,
                }))}
                hint="Các khung giờ sớm nhất do gói chi trả (giá 0), mỗi khung trừ một buổi; huỷ đơn thì trả lại buổi."
              />
            )}
            {coaches.length > 0 && (
              <SelectField
                label="Huấn luyện viên"
                value={coachId}
                onChange={setCoachId}
                placeholder="Không thuê huấn luyện viên"
                clearLabel="Không thuê huấn luyện viên"
                options={coaches.map((item) => ({
                  value: String(item.id),
                  label: `${item.name} · ${formatMoney(item.hourlyRate)}/giờ`,
                }))}
                hint="Tiền thuê tính theo số phút của từng khung giờ và cộng vào tổng đơn. Chỉ hiện huấn luyện viên còn rảnh ở các khung giờ đã chọn."
              />
            )}
            {corporates.length > 0 && (
              <SelectField
                label="Đặt bằng hạn mức doanh nghiệp"
                value={corporateId}
                onChange={setCorporateId}
                placeholder="Không dùng hạn mức"
                clearLabel="Không dùng hạn mức"
                options={corporates.map((item) => ({
                  value: String(item.id),
                  label: `${item.companyName} · còn ${item.hoursRemaining} giờ`,
                }))}
                hint="Người đặt phải là nhân viên của công ty. Đơn xác nhận ngay, không thu tiền, trừ giờ vào kỳ hiện tại; huỷ đơn thì trả lại giờ."
              />
            )}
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

        <FormSection title="Thông tin đơn" description="Không bắt buộc.">
          <div className="grid gap-5 md:grid-cols-2">
            <TextField
              label="Tên đội nhóm"
              value={teamName}
              onChange={setTeamName}
              maxLength={255}
            />
          </div>
          <TextAreaField
            label="Mô tả"
            rows={2}
            maxLength={2000}
            value={description}
            onChange={setDescription}
          />
        </FormSection>

        <FormSection
          title="Dịch vụ và phụ thu"
          description="Dịch vụ của chi nhánh, phụ thu hoặc giảm giá cộng vào tổng tiền của đơn."
        >
          {courtServices.length > 0 ? (
            <ul className="flex flex-col divide-y">
              {courtServices.map((service) => (
                <li key={service.id} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{service.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {formatMoney(service.price)}
                      {service.unit ? ` / ${service.unit}` : ""}
                    </span>
                  </span>
                  <TextField
                    label="Số lượng"
                    inputMode="numeric"
                    className="w-28"
                    value={serviceQty[service.id] ?? ""}
                    onChange={(value) =>
                      setServiceQty((current) => ({ ...current, [service.id]: value }))
                    }
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              {courtId ? "Chi nhánh này chưa có dịch vụ nào." : "Chọn chi nhánh để xem dịch vụ."}
            </p>
          )}
          {adjustments.map((item, index) => (
            <div key={index} className="grid items-start gap-3 md:grid-cols-[9rem_1fr_10rem_auto]">
              <SelectField
                label="Loại"
                value={item.kind}
                onChange={(value) =>
                  setAdjustments((current) =>
                    current.map((row, at) =>
                      at === index
                        ? { ...row, kind: value === "discount" ? "discount" : "surcharge" }
                        : row,
                    ),
                  )
                }
                options={[
                  { value: "surcharge", label: "Phụ thu" },
                  { value: "discount", label: "Giảm giá" },
                ]}
              />
              <TextField
                label="Nội dung"
                value={item.label}
                maxLength={255}
                onChange={(value) =>
                  setAdjustments((current) =>
                    current.map((row, at) => (at === index ? { ...row, label: value } : row)),
                  )
                }
              />
              <TextField
                label="Số tiền"
                suffix="đ"
                inputMode="numeric"
                value={item.amount}
                onChange={(value) =>
                  setAdjustments((current) =>
                    current.map((row, at) => (at === index ? { ...row, amount: value } : row)),
                  )
                }
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Bỏ dòng này"
                onClick={() => setAdjustments((current) => current.filter((_, at) => at !== index))}
                className="mt-2 size-10 rounded-full"
              >
                <X aria-hidden />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              setAdjustments((current) => [
                ...current,
                { kind: "surcharge", label: "", amount: "" },
              ])
            }
            className="h-10 self-start rounded-full text-sm"
          >
            <Plus aria-hidden />
            Thêm phụ thu / giảm giá
          </Button>
        </FormSection>
      </div>

      <aside className="flex flex-col gap-4 @4xl/main:sticky @4xl/main:top-20">
        <section className="rounded-3xl bg-primary p-5 text-primary-foreground">
          <p className="text-xs tracking-wide uppercase opacity-80">
            {shownPreview ? "Tổng tiền" : "Tạm tính"}
          </p>
          <p className="mt-2 text-4xl leading-none font-medium tabular-nums">
            {formatMoney(grandTotal)}
          </p>
          <p className="mt-3 text-sm opacity-80">
            {selected.size} khung giờ
            {shownPreview && shownPreview.extras.length > 0
              ? `, ${shownPreview.extras.length} khoản phát sinh (${shownPreview.extraTotal < 0 ? "-" : "+"}${formatMoney(Math.abs(shownPreview.extraTotal))})`
              : ""}
            . Giá do hệ thống tính từ bảng giá.
          </p>
          {selected.size > 0 && previewError && (
            <p role="alert" className="mt-2 text-sm">
              {previewError}
            </p>
          )}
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

          <TextField
            label="Sửa tay tổng tiền"
            suffix="đ"
            inputMode="numeric"
            hint="Để trống để dùng giá tính được. Phần chênh ghi thành một khoản điều chỉnh."
            value={totalOverride}
            onChange={setTotalOverride}
          />

          {corporateId ? (
            <p className="text-sm text-muted-foreground">
              Đơn đặt bằng hạn mức doanh nghiệp: xác nhận ngay, không thu tiền từng đơn. Công ty
              thanh toán theo bảng kê cuối kỳ.
            </p>
          ) : (
            <>
              <ChoiceField
                label="Trạng thái đơn"
                value={status}
                onChange={(value) =>
                  value && setStatus(value === "pending" ? "pending" : "confirmed")
                }
                options={[
                  { value: "pending", label: "Chờ thanh toán" },
                  { value: "confirmed", label: "Đã thanh toán" },
                ]}
              />
              {status === "pending" && (
                <TextField
                  label="Tiền cọc (không bắt buộc)"
                  suffix="đ"
                  inputMode="numeric"
                  hint="Thu đủ cọc thì đơn tự xác nhận."
                  value={deposit}
                  onChange={setDeposit}
                />
              )}

              <ChoiceField
                label="Hình thức thu"
                value={method}
                onChange={(value) =>
                  value && setMethod(value === "bank_transfer" ? "bank_transfer" : "cash")
                }
                options={[
                  { value: "cash", label: "Tiền mặt" },
                  { value: "bank_transfer", label: "Chuyển khoản" },
                ]}
              />
              <TextField
                label="Đã thu"
                suffix="đ"
                inputMode="numeric"
                hint="Số tiền thu ngay. Để trống nếu chưa thu."
                value={paid}
                onChange={setPaid}
              />
              <Button
                type="button"
                variant="outline"
                disabled={grandTotal === 0}
                onClick={() => setPaid(String(Math.round(grandTotal)))}
                className="h-10 rounded-full text-sm"
              >
                Thu đủ {formatMoney(Math.round(grandTotal))}
              </Button>
            </>
          )}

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
