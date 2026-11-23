"use client";

import { CircleCheck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { IdPhotoInput } from "@/features/partner/dashboard/id-photo-input";
import { isIdentityComplete, isIdNumberValid } from "@/features/partner/partner-data";
import { usePartnerStore } from "@/features/partner/partner-store";

/** CCCD của người đại diện ký hợp đồng (một phần thông tin doanh nghiệp). Tự lưu khi nhập. */
export function IdentityForm() {
  const profile = usePartnerStore((state) => state.profile);
  const updateProfile = usePartnerStore((state) => state.updateProfile);
  const badNumber = profile.idNumber !== "" && !isIdNumberValid(profile.idNumber);

  return (
    <div className="flex flex-col gap-6">
      {isIdentityComplete(profile) && (
        <p role="status" className="flex items-center gap-2 rounded-2xl bg-muted p-4 text-sm">
          <CircleCheck aria-hidden className="size-5 shrink-0 text-primary" />
          Đã đủ thông tin CCCD của người đại diện.
        </p>
      )}
      <label className="flex flex-col gap-2">
        <span className="font-medium">Họ và tên (như trên CCCD)</span>
        <Input
          value={profile.fullName}
          maxLength={80}
          autoComplete="name"
          onChange={(event) => updateProfile({ fullName: event.target.value })}
          className="h-12 text-base md:text-base"
        />
      </label>
      <label className="flex flex-col gap-2">
        <span className="font-medium">Số CCCD</span>
        <Input
          value={profile.idNumber}
          inputMode="numeric"
          autoComplete="off"
          maxLength={12}
          aria-invalid={badNumber || undefined}
          aria-describedby="id-number-hint"
          onChange={(event) => updateProfile({ idNumber: event.target.value.replace(/\D/g, "") })}
          className="h-12 text-base tracking-wider tabular-nums md:text-base"
        />
        <span
          id="id-number-hint"
          className={badNumber ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
        >
          Gồm 12 chữ số.
        </span>
      </label>
      <div className="grid gap-6 sm:grid-cols-2">
        <IdPhotoInput
          label="Ảnh mặt trước"
          value={profile.idFront}
          onChange={(idFront) => updateProfile({ idFront })}
        />
        <IdPhotoInput
          label="Ảnh mặt sau"
          value={profile.idBack}
          onChange={(idBack) => updateProfile({ idBack })}
        />
      </div>
    </div>
  );
}
