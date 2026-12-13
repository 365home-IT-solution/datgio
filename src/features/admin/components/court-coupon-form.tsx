"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveCourtCoupon } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { routes } from "@/constants/routes";
import { formatRange } from "@/features/admin/court-booking";
import type { CourtCoupon, TimeSlotOption } from "@/types/admin";
import { ChoiceField, FormSection, SelectField, SwitchRow, TextField } from "./form-fields";

/** Giá trị cho ô `datetime-local` theo giờ máy từ một mốc ISO */
const toLocal = (iso: string | null) => {
  if (!iso) return "";
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const toNumber = (text: string): number | null | undefined => {
  if (text.trim() === "") return null;
  const value = Number(text.replace(/[.,\s]/g, ""));
  return Number.isInteger(value) && value >= 0 ? value : undefined;
};

/**
 * Form tạo và sửa mã giảm giá đặt sân (như CouponForm của 365sport). Phạm vi: mọi sân, một sân, hoặc một số khung giờ của
 * một sân. Mã có khách được gán chỉ khách đó dùng được.
 */
export function CourtCouponForm({
  coupon,
  courts,
  timeSlots,
}: {
  coupon: CourtCoupon | null;
  courts: { id: number; name: string }[];
  timeSlots: TimeSlotOption[];
}) {
  const router = useRouter();
  const [code, setCode] = useState(coupon?.code ?? "");
  const [name, setName] = useState(coupon?.name ?? "");
  const [description, setDescription] = useState(coupon?.description ?? "");
  const [type, setType] = useState<"percentage" | "fixed">(coupon?.type ?? "percentage");
  const [value, setValue] = useState(String(coupon?.value ?? ""));
  const [applyType, setApplyType] = useState<CourtCoupon["applyType"]>(
    coupon?.applyType ?? "all_courts",
  );
  const [courtId, setCourtId] = useState(coupon?.courtId ? String(coupon.courtId) : "");
  const [slotIds, setSlotIds] = useState<number[]>(coupon?.timeSlotIds ?? []);
  const [minOrder, setMinOrder] = useState(coupon?.minOrderValue?.toString() ?? "");
  const [maxDiscount, setMaxDiscount] = useState(coupon?.maxDiscount?.toString() ?? "");
  const [usageLimit, setUsageLimit] = useState(coupon?.usageLimit?.toString() ?? "");
  const [startAt, setStartAt] = useState(toLocal(coupon?.startAt ?? new Date().toISOString()));
  const [endAt, setEndAt] = useState(toLocal(coupon?.endAt ?? null));
  const [customerId, setCustomerId] = useState(coupon?.customerId ?? "");
  const [isActive, setIsActive] = useState(coupon?.isActive ?? true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const toggleSlot = (id: number) =>
    setSlotIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );

  const submit = async () => {
    const amount = toNumber(value);
    if (code.trim().length < 2) return setError("Nhập mã giảm giá (chữ và số).");
    if (name.trim() === "") return setError("Nhập tên mã.");
    if (amount === null || amount === undefined) return setError("Nhập mức giảm là số nguyên.");
    if (type === "percentage" && amount > 100) return setError("Phần trăm tối đa 100.");
    const min = toNumber(minOrder);
    // Mã giảm theo số tiền không có mức giảm tối đa
    const max = type === "percentage" ? toNumber(maxDiscount) : null;
    const limit = toNumber(usageLimit);
    if (min === undefined || max === undefined || limit === undefined || limit === 0) {
      return setError("Đơn tối thiểu, giảm tối đa và số lượt dùng là số nguyên dương.");
    }
    if (applyType !== "all_courts" && !courtId) return setError("Chọn sân áp dụng.");
    if (applyType === "specific_slot" && slotIds.length === 0) {
      return setError("Chọn ít nhất một khung giờ áp dụng.");
    }
    if (!startAt) return setError("Chọn ngày bắt đầu.");
    if (endAt && new Date(endAt) <= new Date(startAt)) {
      return setError("Ngày kết thúc phải sau ngày bắt đầu.");
    }
    setSaving(true);
    setError("");
    const result = await saveCourtCoupon(coupon?.id ?? null, {
      code: code.trim().toUpperCase(),
      name: name.trim(),
      description: description.trim() || null,
      type,
      value: amount,
      applyType,
      courtId: applyType === "all_courts" ? null : Number(courtId),
      timeSlotIds: applyType === "specific_slot" ? slotIds : [],
      minOrderValue: min,
      maxDiscount: max,
      usageLimit: limit,
      startAt: new Date(startAt).toISOString(),
      endAt: endAt ? new Date(endAt).toISOString() : null,
      isActive,
      customerId: customerId.trim() || null,
    }).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không lưu được mã. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    router.replace(routes.adminCourtCoupons);
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="rounded-3xl bg-background p-5 md:p-8">
        <FormSection title="Mã và mức giảm">
          <TextField
            label="Mã giảm giá"
            value={code}
            onChange={(next) => setCode(next.toUpperCase())}
            maxLength={50}
            required
            hint="Chỉ chữ và số, khách nhập không phân biệt hoa thường."
          />
          <TextField label="Tên mã" value={name} onChange={setName} maxLength={255} required />
          <TextField label="Mô tả" value={description} onChange={setDescription} maxLength={500} />
          <ChoiceField
            label="Loại giảm"
            value={type}
            onChange={(next) => setType(next as "percentage" | "fixed")}
            options={[
              { value: "percentage", label: "Theo phần trăm" },
              { value: "fixed", label: "Theo số tiền" },
            ]}
          />
          <TextField
            label="Mức giảm"
            inputMode="numeric"
            suffix={type === "percentage" ? "%" : "đ"}
            value={value}
            onChange={setValue}
            required
          />
          <TextField
            label="Giảm tối đa"
            inputMode="numeric"
            suffix="đ"
            value={type === "percentage" ? maxDiscount : ""}
            onChange={setMaxDiscount}
            disabled={type !== "percentage"}
            hint={
              type === "percentage"
                ? "Để trống là không giới hạn."
                : "Chỉ dùng khi giảm theo phần trăm."
            }
          />
          <TextField
            label="Đơn tối thiểu"
            inputMode="numeric"
            suffix="đ"
            value={minOrder}
            onChange={setMinOrder}
            hint="Tiền khung giờ phải đạt mức này mới dùng được mã."
          />
        </FormSection>

        <FormSection title="Phạm vi áp dụng">
          <ChoiceField
            label="Áp dụng cho"
            value={applyType}
            onChange={(next) => setApplyType(next as CourtCoupon["applyType"])}
            options={[
              { value: "all_courts", label: "Mọi sân" },
              { value: "specific_court", label: "Một sân" },
              { value: "specific_slot", label: "Khung giờ của một sân" },
            ]}
          />
          {applyType !== "all_courts" && (
            <SelectField
              label="Sân"
              value={courtId}
              onChange={setCourtId}
              options={courts.map((court) => ({ value: String(court.id), label: court.name }))}
            />
          )}
          {applyType === "specific_slot" && (
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">Khung giờ áp dụng</span>
              <div className="grid gap-2 sm:grid-cols-3">
                {timeSlots.map((slot) => (
                  <label key={slot.id} className="flex cursor-pointer items-center gap-3 text-sm">
                    <Checkbox
                      checked={slotIds.includes(slot.id)}
                      onCheckedChange={() => toggleSlot(slot.id)}
                    />
                    {slot.label || formatRange(slot.startMinute, slot.endMinute)}
                  </label>
                ))}
              </div>
            </div>
          )}
          <TextField
            label="Mã khách hàng được dùng"
            value={customerId}
            onChange={setCustomerId}
            hint="Để trống là ai cũng dùng được. Nhập mã khách (lấy ở trang khách hàng) để chỉ khách đó dùng được."
          />
        </FormSection>

        <FormSection title="Thời hạn và lượt dùng">
          <TextField
            label="Bắt đầu"
            type="datetime-local"
            value={startAt}
            onChange={setStartAt}
            required
          />
          <TextField
            label="Kết thúc"
            type="datetime-local"
            value={endAt}
            onChange={setEndAt}
            hint="Để trống là không hết hạn."
          />
          <TextField
            label="Số lượt dùng tối đa"
            inputMode="numeric"
            value={usageLimit}
            onChange={setUsageLimit}
            hint="Để trống là không giới hạn."
          />
          <SwitchRow
            label="Đang bật"
            description="Mã tắt khách không dùng được."
            checked={isActive}
            onCheckedChange={setIsActive}
          />
        </FormSection>
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-3">
        <Button
          type="button"
          variant="outline"
          className="h-12 rounded-full px-6"
          onClick={() => router.push(routes.adminCourtCoupons)}
        >
          Huỷ
        </Button>
        <Button
          type="submit"
          disabled={saving}
          className="h-12 rounded-full bg-foreground px-8 text-background hover:bg-foreground/90"
        >
          {saving && <LoaderCircle aria-hidden className="animate-spin" />}
          Lưu mã giảm giá
        </Button>
      </div>
    </form>
  );
}
