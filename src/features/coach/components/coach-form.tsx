"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import {
  FormSection,
  SelectField,
  SwitchRow,
  TextAreaField,
  TextField,
} from "@/features/admin/components/form-fields";
import { removeCoach, saveCoach } from "@/features/coach/actions";
import { parseMoney } from "@/features/warehouse/format";
import type { Coach, CourtOption } from "@/types/coach";

/**
 * Form thêm và sửa huấn luyện viên (như CoachResource của 365sport): chi nhánh, hồ sơ, giá thuê theo giờ. Đã có đơn
 * thì không xoá được, chuyển sang ngừng hoạt động.
 */
export function CoachForm({ coach, courts }: { coach: Coach | null; courts: CourtOption[] }) {
  const router = useRouter();
  const [courtId, setCourtId] = useState(String(coach?.courtId ?? courts[0]?.id ?? ""));
  const [name, setName] = useState(coach?.name ?? "");
  const [phone, setPhone] = useState(coach?.phone ?? "");
  const [email, setEmail] = useState(coach?.email ?? "");
  const [photo, setPhoto] = useState(coach?.photo ?? "");
  const [specialties, setSpecialties] = useState(coach?.specialties ?? "");
  const [certifications, setCertifications] = useState(coach?.certifications ?? "");
  const [bio, setBio] = useState(coach?.bio ?? "");
  const [years, setYears] = useState(String(coach?.yearsExperience ?? 0));
  const [rate, setRate] = useState(coach ? String(coach.hourlyRate) : "");
  const [active, setActive] = useState(coach?.isActive ?? true);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    const hourly = parseMoney(rate);
    const experience = Number(years);
    if (!courtId) return setError("Chọn chi nhánh.");
    if (name.trim().length < 2) return setError("Nhập tên huấn luyện viên.");
    if (hourly === null || Number.isNaN(hourly)) return setError("Giá thuê theo giờ là số tiền.");
    if (!Number.isInteger(experience) || experience < 0) {
      return setError("Số năm kinh nghiệm là số nguyên không âm.");
    }
    setSaving(true);
    setError("");
    const result = await saveCoach(coach?.id ?? null, {
      courtId: Number(courtId),
      name: name.trim(),
      phone: phone.trim() || null,
      email: email.trim() || null,
      photo: photo.trim() || null,
      specialties: specialties.trim() || null,
      certifications: certifications.trim() || null,
      bio: bio.trim() || null,
      yearsExperience: experience,
      hourlyRate: hourly,
      isActive: active,
    }).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không lưu được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    router.replace(routes.adminCoaches);
  };

  const remove = async () => {
    if (!coach) return;
    setSaving(true);
    const result = await removeCoach(coach.id).catch(() => null);
    setSaving(false);
    setConfirmDelete(false);
    if (!result) return setError("Không xoá được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    router.replace(routes.adminCoaches);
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
        <FormSection title="Hồ sơ">
          <SelectField
            label="Chi nhánh"
            value={courtId}
            onChange={setCourtId}
            options={courts.map((court) => ({ value: String(court.id), label: court.name }))}
          />
          <TextField label="Họ tên" value={name} onChange={setName} maxLength={255} required />
          <TextField
            label="Số điện thoại"
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={setPhone}
            maxLength={20}
          />
          <TextField label="Email" type="email" value={email} onChange={setEmail} maxLength={255} />
          <TextField
            label="Ảnh (đường dẫn)"
            value={photo}
            onChange={setPhoto}
            maxLength={500}
            hint="Dán đường dẫn ảnh đại diện của huấn luyện viên."
          />
          <TextField
            label="Chuyên môn"
            value={specialties}
            onChange={setSpecialties}
            maxLength={500}
            hint="Ví dụ: Cầu lông cơ bản, thể lực."
          />
          <TextField
            label="Chứng chỉ"
            value={certifications}
            onChange={setCertifications}
            maxLength={500}
          />
          <TextField
            label="Số năm kinh nghiệm"
            inputMode="numeric"
            suffix="năm"
            value={years}
            onChange={setYears}
          />
          <TextAreaField label="Giới thiệu" value={bio} onChange={setBio} rows={4} />
        </FormSection>

        <FormSection
          title="Giá thuê"
          description="Tính theo số phút của từng khung giờ khách đặt, làm tròn lên đồng."
        >
          <TextField
            label="Giá theo giờ"
            inputMode="numeric"
            suffix="đ"
            value={rate}
            onChange={setRate}
          />
          <SwitchRow
            label="Đang hoạt động"
            description="Tắt thì khách không chọn được huấn luyện viên này khi đặt sân."
            checked={active}
            onCheckedChange={setActive}
          />
        </FormSection>
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        {coach &&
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
          onClick={() => router.push(routes.adminCoaches)}
        >
          Huỷ
        </Button>
        <Button
          type="submit"
          disabled={saving}
          className="h-12 rounded-full bg-foreground px-8 text-background hover:bg-foreground/90"
        >
          {saving && <LoaderCircle aria-hidden className="animate-spin" />}
          {coach ? "Lưu thay đổi" : "Thêm huấn luyện viên"}
        </Button>
      </div>
    </form>
  );
}
