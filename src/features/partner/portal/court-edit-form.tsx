"use client";

import { LoaderCircle } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  CourtUnitsEditor,
  newUnitKey,
  type UnitDraft,
} from "@/features/admin/components/court-units-editor";
import {
  FormSection,
  SwitchRow,
  TextAreaField,
  TextField,
} from "@/features/admin/components/form-fields";
import { fromDrafts, toDrafts } from "@/features/admin/unit-slots";
import { portalSaveCourt } from "@/features/partner/portal/actions";
import type { Court } from "@/types/admin";

/** Form sửa sân của chủ sân: thông tin hiển thị, ẩn hiện, các sân chơi cùng khung giờ và giá */
export function CourtEditForm({ court }: { court: Court }) {
  const [name, setName] = useState(court.name);
  const [shortDescription, setShort] = useState(court.shortDescription ?? "");
  const [description, setDescription] = useState(court.description ?? "");
  const [address, setAddress] = useState(court.address ?? "");
  const [isActive, setActive] = useState(court.isActive);
  const [units, setUnits] = useState<UnitDraft[]>(() =>
    court.units.map((unit) => ({
      key: newUnitKey(),
      id: unit.id,
      name: unit.name,
      slots: toDrafts(unit.slots),
      fullDiscount: unit.fullBookingDiscount ?? "",
      bulk: (unit.bulkDiscountRules ?? []).map((rule) => ({
        slots: String(rule.slots),
        discount: String(rule.discount),
      })),
    })),
  );
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (pending) return;
    const fail = (text: string) => setMessage({ ok: false, text });
    if (name.trim().length < 2) return fail("Nhập tên sân.");
    const names = units.map((unit) => unit.name.trim().toLowerCase());
    if (names.some((item) => !item)) return fail("Nhập tên cho từng sân chơi.");
    if (new Set(names).size !== names.length) return fail("Tên sân chơi bị trùng.");
    const payload: unknown[] = [];
    for (const unit of units) {
      const result = fromDrafts(unit.slots, `Khung giờ của ${unit.name.trim()}`);
      if ("error" in result) return fail(result.error);
      const full = unit.fullDiscount.trim();
      if (full && !/^(\d{1,3}(\.\d+)?%|\d{1,10})$/.test(full)) {
        return fail(`Giảm cả ngày của ${unit.name.trim()}: nhập 10% hoặc số tiền như 50000.`);
      }
      const bulk: { slots: number; discount: number }[] = [];
      for (const row of unit.bulk) {
        const count = Number(row.slots);
        const percent = Number(row.discount);
        if (!Number.isInteger(count) || count < 2 || !(percent >= 1 && percent <= 100)) {
          return fail(
            `Giảm theo số khung của ${unit.name.trim()}: từ 2 khung trở lên và giảm 1 đến 100%.`,
          );
        }
        bulk.push({ slots: count, discount: percent });
      }
      payload.push({
        ...(unit.id ? { id: unit.id } : {}),
        name: unit.name.trim(),
        slots: result.slots,
        fullBookingDiscount: full || null,
        bulkDiscountRules: bulk,
      });
    }
    setMessage(null);
    start(async () => {
      const result = await portalSaveCourt(court.id, {
        name: name.trim(),
        shortDescription: shortDescription.trim() || null,
        description: description.trim() || null,
        address: address.trim() || null,
        isActive,
        units: payload,
      }).catch(() => null);
      if (!result) setMessage({ ok: false, text: "Không lưu được, vui lòng thử lại." });
      else if (!result.ok) setMessage({ ok: false, text: result.message });
      else setMessage({ ok: true, text: "Đã lưu." });
    });
  };

  return (
    <form onSubmit={submit} noValidate className="flex max-w-3xl flex-col">
      <FormSection title="Thông tin sân">
        <TextField label="Tên sân" value={name} onChange={setName} maxLength={255} />
        <TextField label="Địa chỉ" value={address} onChange={setAddress} maxLength={255} />
        <TextAreaField
          label="Mô tả ngắn"
          value={shortDescription}
          onChange={setShort}
          rows={2}
          maxLength={500}
        />
        <TextAreaField
          label="Mô tả chi tiết"
          value={description}
          onChange={setDescription}
          rows={6}
        />
        <SwitchRow
          label="Hiển thị trên website"
          description="Tắt thì khách không thấy và không đặt được sân này."
          checked={isActive}
          onCheckedChange={setActive}
        />
      </FormSection>
      <FormSection
        title="Sân chơi, khung giờ và giá"
        description="Mỗi sân chơi có khung giờ và giá riêng. Khung giờ đã có khách đặt vẫn giữ nguyên đơn."
      >
        <CourtUnitsEditor units={units} onChange={setUnits} />
      </FormSection>
      <div className="sticky bottom-16 flex items-center gap-4 border-t bg-background py-4 md:bottom-0">
        <Button
          type="submit"
          disabled={pending}
          aria-busy={pending}
          className="h-12 rounded-xl px-6 text-base"
        >
          {pending && <LoaderCircle aria-hidden className="animate-spin" />}
          Lưu thay đổi
        </Button>
        {message && (
          <p
            role={message.ok ? "status" : "alert"}
            className={message.ok ? "text-sm text-primary" : "text-sm text-destructive"}
          >
            {message.text}
          </p>
        )}
      </div>
    </form>
  );
}
