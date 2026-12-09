"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { CustomerLookup } from "@/features/admin/components/customer-lookup";
import { FormSection, SelectField, TextAreaField } from "@/features/admin/components/form-fields";
import {
  adminAssessSkill,
  adminRemoveSkill,
  adminUpdateSkill,
} from "@/features/player-skill/actions";
import type { CustomerHit } from "@/types/admin";
import type { AdminSkill, SkillLevelOption, SportOption } from "@/types/player-skill";

/**
 * Form nhân viên đánh giá và xác nhận trình độ (như PlayerSkillLevelResource của 365sport). Thêm mới thì chọn khách và môn;
 * sửa thì chỉ đổi trình độ và ghi chú. Lưu là trình độ thành "đã xác nhận" và xoá yêu cầu đánh giá lại của khách.
 */
export function SkillAssessForm({
  skill,
  levels,
  sports,
}: {
  skill: AdminSkill | null;
  levels: SkillLevelOption[];
  sports: SportOption[];
}) {
  const router = useRouter();
  const [customer, setCustomer] = useState<CustomerHit | null>(null);
  const [sportType, setSportType] = useState(skill?.sportType ?? "general");
  const [level, setLevel] = useState(skill?.level ?? "");
  const [note, setNote] = useState(skill?.note ?? "");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    if (!skill && !customer) return setError("Chọn khách hàng cần đánh giá.");
    if (!level) return setError("Chọn trình độ.");
    setSaving(true);
    setError("");
    const body = { level, note: note.trim() || null };
    const result = await (
      skill
        ? adminUpdateSkill(skill.id, body)
        : adminAssessSkill({ customerId: customer!.id, sportType, ...body })
    ).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không lưu được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    router.replace(routes.adminPlayerSkills);
  };

  const remove = async () => {
    if (!skill) return;
    setSaving(true);
    const result = await adminRemoveSkill(skill.id).catch(() => null);
    setSaving(false);
    setConfirmDelete(false);
    if (!result) return setError("Không xoá được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    router.replace(routes.adminPlayerSkills);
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
        <FormSection title="Đánh giá trình độ">
          {!skill && (
            <>
              <CustomerLookup selected={customer} onSelect={setCustomer} />
              <SelectField
                label="Môn"
                value={sportType}
                onChange={setSportType}
                options={sports.map((item) => ({ value: item.sportType, label: item.name }))}
              />
            </>
          )}
          <SelectField
            label="Trình độ"
            value={level}
            onChange={setLevel}
            options={levels.map((item) => ({ value: item.value, label: item.label }))}
            hint={levels.find((item) => item.value === level)?.description}
          />
          <TextAreaField label="Ghi chú" value={note} onChange={setNote} rows={3} maxLength={500} />
        </FormSection>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        {skill &&
          (confirmDelete ? (
            <Button
              type="button"
              variant="destructive"
              className="h-12 rounded-full px-6"
              disabled={saving}
              onClick={() => void remove()}
            >
              Xác nhận xoá
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="h-12 rounded-full px-6"
              onClick={() => setConfirmDelete(true)}
            >
              Xoá
            </Button>
          ))}
        <Button
          type="button"
          variant="outline"
          className="h-12 rounded-full px-6"
          onClick={() => router.push(routes.adminPlayerSkills)}
        >
          Huỷ
        </Button>
        <Button
          type="submit"
          disabled={saving}
          className="h-12 rounded-full bg-foreground px-8 text-background hover:bg-foreground/90"
        >
          {saving && <LoaderCircle aria-hidden className="animate-spin" />}
          Xác nhận trình độ
        </Button>
      </div>
    </form>
  );
}
