"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { savePriceTemplate } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { emptySlot, fromDrafts, toDrafts } from "@/features/admin/unit-slots";
import type { Partner, PriceTemplate } from "@/types/admin";
import { FormSection, SelectField, SwitchRow, TextAreaField, TextField } from "./form-fields";
import { UnitSlotsEditor } from "./unit-slots-editor";

/**
 * Form tạo và sửa mẫu giá. Mẫu để trống đối tác là mẫu hệ thống dùng chung. Sửa mẫu không đổi bảng giá của sân đã áp.
 */
export function PriceTemplateForm({
  template,
  partners,
}: {
  template: PriceTemplate | null;
  partners: Partner[];
}) {
  const router = useRouter();
  const [name, setName] = useState(template?.name ?? "");
  const [note, setNote] = useState(template?.note ?? "");
  const [partnerId, setPartnerId] = useState(template?.partner?.id ?? "");
  const [sortOrder, setSortOrder] = useState(String(template?.sortOrder ?? 0));
  const [isActive, setIsActive] = useState(template?.isActive ?? true);
  const [table, setTable] = useState(() => (template ? toDrafts(template.slots) : [emptySlot()]));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (name.trim().length < 2) return setError("Nhập tên mẫu giá.");
    const order = Number(sortOrder);
    if (!Number.isInteger(order) || order < 0) {
      return setError("Thứ tự hiển thị là số nguyên từ 0.");
    }
    const built = fromDrafts(table, "Mẫu giá");
    if ("error" in built) return setError(built.error);
    setSaving(true);
    setError("");
    const result = await savePriceTemplate(template?.id ?? null, {
      name: name.trim(),
      note: note.trim() || null,
      isActive,
      sortOrder: order,
      partnerId: partnerId || null,
      slots: built.slots,
    }).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không lưu được mẫu giá. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    router.replace(routes.adminPriceTemplates);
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
        <FormSection title="Thông tin mẫu">
          <TextField label="Tên mẫu giá" value={name} onChange={setName} maxLength={255} required />
          <TextAreaField
            label="Ghi chú"
            value={note}
            onChange={setNote}
            maxLength={2000}
            hint="Mô tả ngắn khi nào nên dùng mẫu này."
          />
          <SelectField
            label="Đối tác sở hữu"
            value={partnerId}
            placeholder="Mẫu hệ thống (dùng chung)"
            clearLabel="Mẫu hệ thống (dùng chung)"
            onChange={setPartnerId}
            options={partners.map((partner) => ({ value: partner.id, label: partner.name }))}
            hint="Để trống là mẫu hệ thống mọi đối tác đều dùng được."
          />
          <TextField
            label="Thứ tự hiển thị"
            inputMode="numeric"
            value={sortOrder}
            onChange={setSortOrder}
          />
          <SwitchRow
            label="Đang bật"
            description="Mẫu tắt không áp được vào sân."
            checked={isActive}
            onCheckedChange={setIsActive}
          />
        </FormSection>

        <FormSection
          title="Khung giờ và giá của mẫu"
          description="Các khung giờ và giá sẽ được chép vào sân chơi khi áp mẫu. Sửa mẫu về sau không đổi sân đã áp."
        >
          <UnitSlotsEditor label="Khung giờ của mẫu" value={table} onChange={setTable} />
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
          onClick={() => router.push(routes.adminPriceTemplates)}
        >
          Huỷ
        </Button>
        <Button
          type="submit"
          disabled={saving}
          className="h-12 rounded-full bg-foreground px-8 text-background hover:bg-foreground/90"
        >
          {saving && <LoaderCircle aria-hidden className="animate-spin" />}
          Lưu mẫu giá
        </Button>
      </div>
    </form>
  );
}
