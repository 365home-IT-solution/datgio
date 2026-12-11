"use client";

import { FolderOpen, LoaderCircle, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveCourtPromotion } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { routes } from "@/constants/routes";
import { formatRange } from "@/features/admin/court-booking";
import { thumbUrl } from "@/features/admin/media";
import type { CourtPromotion, TimeSlotOption } from "@/types/admin";
import { FormSection, SelectField, SwitchRow, TextField } from "./form-fields";
import { RoomPhotoLibrary } from "./room-photo-library";
import { RoomThumb } from "./room-thumb";

type CourtOption = { id: number; name: string; units: { id: number; name: string }[] };

const DAYS = [
  { value: 1, label: "T2" },
  { value: 2, label: "T3" },
  { value: 3, label: "T4" },
  { value: 4, label: "T5" },
  { value: 5, label: "T6" },
  { value: 6, label: "T7" },
  { value: 0, label: "CN" },
];

const TYPES = [
  { value: "percentage", label: "Giảm theo %" },
  { value: "fixed", label: "Giảm theo số tiền" },
  { value: "increase_percentage", label: "Tăng theo %" },
  { value: "increase_fixed", label: "Tăng theo số tiền" },
];

const toLocal = (iso: string | null) => {
  if (!iso) return "";
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const toggle = <T,>(list: T[], item: T) =>
  list.includes(item) ? list.filter((value) => value !== item) : [...list, item];

/**
 * Form tạo và sửa khuyến mãi theo khung giờ (như PromotionForm của 365sport). Khuyến mãi gắn vào các khung giờ của sân chơi
 * trong một sân; bỏ trống sân chơi hoặc khung giờ là áp cho tất cả.
 */
export function CourtPromotionForm({
  promotion,
  courts,
  timeSlots,
}: {
  promotion: CourtPromotion | null;
  courts: CourtOption[];
  timeSlots: TimeSlotOption[];
}) {
  const router = useRouter();
  const [name, setName] = useState(promotion?.name ?? "");
  const [labelClient, setLabelClient] = useState(promotion?.labelClient ?? "");
  const [description, setDescription] = useState(promotion?.description ?? "");
  const [image, setImage] = useState<{ id: number; url: string | null } | null>(
    promotion?.image ?? null,
  );
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [type, setType] = useState<CourtPromotion["type"]>(promotion?.type ?? "percentage");
  const [value, setValue] = useState(String(promotion?.value ?? ""));
  const [startAt, setStartAt] = useState(toLocal(promotion?.startAt ?? new Date().toISOString()));
  const [endAt, setEndAt] = useState(toLocal(promotion?.endAt ?? null));
  const [days, setDays] = useState<number[]>(promotion?.days ?? []);
  const [excluded, setExcluded] = useState((promotion?.excludedDates ?? []).join(", "));
  const [rangeStart, setRangeStart] = useState(promotion?.timeRanges[0]?.start ?? "");
  const [rangeEnd, setRangeEnd] = useState(promotion?.timeRanges[0]?.end ?? "");
  const [courtId, setCourtId] = useState(promotion?.courtId ? String(promotion.courtId) : "");
  const [unitIds, setUnitIds] = useState<number[]>(promotion?.unitIds ?? []);
  const [slotIds, setSlotIds] = useState<number[]>(promotion?.timeSlotIds ?? []);
  const [isActive, setIsActive] = useState(promotion?.isActive ?? true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const court = courts.find((item) => String(item.id) === courtId);

  const submit = async () => {
    const amount = Number(value.replace(/[.,\s]/g, ""));
    if (name.trim() === "") return setError("Nhập tên khuyến mãi.");
    if (!Number.isInteger(amount) || amount < 0) return setError("Nhập mức giá trị là số nguyên.");
    if (type.endsWith("percentage") && amount > 100) return setError("Phần trăm tối đa 100.");
    if (!startAt || !endAt) return setError("Chọn ngày bắt đầu và kết thúc.");
    if (new Date(endAt) <= new Date(startAt))
      return setError("Ngày kết thúc phải sau ngày bắt đầu.");
    if (!courtId) return setError("Chọn sân áp dụng.");
    const dates = excluded
      .split(/[,\s]+/)
      .map((item) => item.trim())
      .filter(Boolean);
    if (dates.some((date) => !/^\d{4}-\d{2}-\d{2}$/.test(date))) {
      return setError("Ngày loại trừ dạng 2026-12-25, cách nhau bằng dấu phẩy.");
    }
    if ((rangeStart && !rangeEnd) || (!rangeStart && rangeEnd)) {
      return setError("Nhập đủ giờ bắt đầu và kết thúc của khung giờ lặp, hoặc để trống cả hai.");
    }
    setSaving(true);
    setError("");
    const result = await saveCourtPromotion(promotion?.id ?? null, {
      name: name.trim(),
      description: description.trim() || null,
      labelClient: labelClient.trim() || null,
      imageId: image?.id ?? null,
      type,
      value: amount,
      startAt: new Date(startAt).toISOString(),
      endAt: new Date(endAt).toISOString(),
      isActive,
      days,
      excludedDates: dates,
      timeRanges: rangeStart && rangeEnd ? [{ start: rangeStart, end: rangeEnd }] : [],
      courtId: Number(courtId),
      unitIds,
      timeSlotIds: slotIds,
    }).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không lưu được khuyến mãi. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    router.replace(routes.adminCourtPromotions);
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
        <FormSection title="Khuyến mãi">
          <TextField
            label="Tên khuyến mãi"
            value={name}
            onChange={setName}
            maxLength={255}
            required
          />
          <TextField
            label="Nhãn hiển thị cho khách"
            value={labelClient}
            onChange={setLabelClient}
            maxLength={100}
            hint="Ví dụ Giờ vàng giảm 20%."
          />
          <TextField label="Mô tả" value={description} onChange={setDescription} maxLength={2000} />
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Ảnh (tuỳ chọn)</span>
            <div className="flex items-center gap-4">
              <RoomThumb name={name || "Khuyến mãi"} color={null} imageUrl={image?.url} size={72} />
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setLibraryOpen(true)}
                  className="h-11 rounded-xl px-4"
                >
                  <FolderOpen aria-hidden />
                  {image ? "Đổi ảnh" : "Chọn từ thư viện"}
                </Button>
                {image && (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setImage(null)}
                    className="h-11 rounded-xl px-4"
                  >
                    <X aria-hidden />
                    Bỏ ảnh
                  </Button>
                )}
              </div>
            </div>
            <RoomPhotoLibrary
              single
              open={libraryOpen}
              onOpenChange={setLibraryOpen}
              existingIds={new Set(image ? [image.id] : [])}
              onPick={(images) => {
                const picked = images[0];
                if (picked) setImage({ id: picked.id, url: thumbUrl(picked) });
              }}
            />
          </div>
          <SelectField
            label="Loại"
            value={type}
            onChange={(next) => setType(next as CourtPromotion["type"])}
            options={TYPES}
          />
          <TextField
            label="Giá trị"
            inputMode="numeric"
            suffix={type.endsWith("percentage") ? "%" : "đ"}
            value={value}
            onChange={setValue}
            required
            hint="Khoản tăng chỉ làm đáy tính phần giảm, không cộng vào tiền đơn (như 365sport)."
          />
          <SwitchRow
            label="Đang bật"
            description="Khuyến mãi tắt không được tính."
            checked={isActive}
            onCheckedChange={setIsActive}
          />
        </FormSection>

        <FormSection title="Thời gian áp dụng">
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
            required
          />
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Thứ áp dụng</span>
            <div className="flex flex-wrap gap-3">
              {DAYS.map((day) => (
                <label key={day.value} className="flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox
                    checked={days.includes(day.value)}
                    onCheckedChange={() => setDays(toggle(days, day.value))}
                  />
                  {day.label}
                </label>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">Không chọn thứ nào là áp mọi ngày.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Từ giờ (mỗi ngày)"
              type="time"
              value={rangeStart}
              onChange={setRangeStart}
            />
            <TextField
              label="Đến giờ (mỗi ngày)"
              type="time"
              value={rangeEnd}
              onChange={setRangeEnd}
            />
          </div>
          <TextField
            label="Ngày loại trừ"
            value={excluded}
            onChange={setExcluded}
            hint="Dạng 2026-12-25, cách nhau bằng dấu phẩy."
          />
        </FormSection>

        <FormSection title="Sân và khung giờ áp dụng">
          <SelectField
            label="Sân"
            value={courtId}
            onChange={(next) => {
              setCourtId(next);
              setUnitIds([]);
            }}
            options={courts.map((item) => ({ value: String(item.id), label: item.name }))}
          />
          {court && (
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">Sân chơi</span>
              <div className="flex flex-wrap gap-3">
                {court.units.map((unit) => (
                  <label key={unit.id} className="flex cursor-pointer items-center gap-2 text-sm">
                    <Checkbox
                      checked={unitIds.includes(unit.id)}
                      onCheckedChange={() => setUnitIds(toggle(unitIds, unit.id))}
                    />
                    {unit.name}
                  </label>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Không chọn là áp mọi sân chơi của sân.
              </p>
            </div>
          )}
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Khung giờ</span>
            <p className="text-xs text-muted-foreground">
              Không chọn khung nào là áp mọi khung giờ.
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              {timeSlots.map((slot) => (
                <label key={slot.id} className="flex cursor-pointer items-center gap-3 text-sm">
                  <Checkbox
                    checked={slotIds.includes(slot.id)}
                    onCheckedChange={() => setSlotIds(toggle(slotIds, slot.id))}
                  />
                  {slot.label || formatRange(slot.startMinute, slot.endMinute)}
                </label>
              ))}
            </div>
          </div>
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
          onClick={() => router.push(routes.adminCourtPromotions)}
        >
          Huỷ
        </Button>
        <Button
          type="submit"
          disabled={saving}
          className="h-12 rounded-full bg-foreground px-8 text-background hover:bg-foreground/90"
        >
          {saving && <LoaderCircle aria-hidden className="animate-spin" />}
          Lưu khuyến mãi
        </Button>
      </div>
    </form>
  );
}
