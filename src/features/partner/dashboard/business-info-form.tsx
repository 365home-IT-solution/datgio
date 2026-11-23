"use client";

import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CHOICE_CARD } from "@/features/partner/components/step-heading";
import {
  BUSINESS_TYPES,
  isBankAccountValid,
  isTaxCodeValid,
  type BusinessType,
} from "@/features/partner/partner-data";
import { usePartnerStore } from "@/features/partner/partner-store";
import { cn } from "@/lib/utils";

const FIELD = "h-12 text-base md:text-base";

/**
 * Thông tin doanh nghiệp: loại hình; tên, mã số thuế, địa chỉ đăng ký (hộ kinh doanh, doanh nghiệp);
 * tài khoản ngân hàng nhận tiền. Phần người đại diện (CCCD) ở `IdentityForm`. Tự lưu khi nhập.
 */
export function BusinessInfoForm({ part }: { part: "business" | "bank" }) {
  const profile = usePartnerStore((state) => state.profile);
  const updateProfile = usePartnerStore((state) => state.updateProfile);
  const registered = profile.businessType === "household" || profile.businessType === "company";
  const badTax = profile.taxCode !== "" && !isTaxCodeValid(profile.taxCode);
  const badAccount = profile.bankAccount !== "" && !isBankAccountValid(profile.bankAccount);

  if (part === "bank") {
    return (
      <div className="flex flex-col gap-5">
        <label className="flex flex-col gap-2">
          <span className="font-medium">Ngân hàng</span>
          <Input
            value={profile.bankName}
            maxLength={80}
            placeholder="vd Vietcombank, chi nhánh Cần Thơ"
            onChange={(event) => updateProfile({ bankName: event.target.value })}
            className={FIELD}
          />
        </label>
        <label className="flex flex-col gap-2">
          <span className="font-medium">Số tài khoản</span>
          <Input
            value={profile.bankAccount}
            inputMode="numeric"
            autoComplete="off"
            maxLength={19}
            aria-invalid={badAccount || undefined}
            aria-describedby="bank-account-hint"
            onChange={(event) =>
              updateProfile({ bankAccount: event.target.value.replace(/\D/g, "") })
            }
            className={cn(FIELD, "tracking-wider tabular-nums")}
          />
          <span
            id="bank-account-hint"
            className={badAccount ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
          >
            Từ 6 đến 19 chữ số.
          </span>
        </label>
        <label className="flex flex-col gap-2">
          <span className="font-medium">Tên chủ tài khoản</span>
          <Input
            value={profile.bankHolder}
            maxLength={80}
            autoComplete="off"
            onChange={(event) => updateProfile({ bankHolder: event.target.value.toUpperCase() })}
            className={FIELD}
          />
        </label>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <ToggleGroup
        type="single"
        spacing={3}
        value={profile.businessType ?? ""}
        onValueChange={(value) => value && updateProfile({ businessType: value as BusinessType })}
        aria-label="Loại hình kinh doanh"
        className="grid w-full grid-cols-1 items-stretch sm:grid-cols-3"
      >
        {BUSINESS_TYPES.map((type) => (
          <ToggleGroupItem key={type.id} value={type.id} className={CHOICE_CARD}>
            <span className="flex flex-col gap-0.5">
              <span className="text-base font-medium">{type.label}</span>
              <span className="text-sm font-normal text-muted-foreground">{type.description}</span>
            </span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      {registered && (
        <>
          <label className="flex flex-col gap-2">
            <span className="font-medium">
              {profile.businessType === "company" ? "Tên doanh nghiệp" : "Tên hộ kinh doanh"}
            </span>
            <Input
              value={profile.businessName}
              maxLength={120}
              autoComplete="organization"
              onChange={(event) => updateProfile({ businessName: event.target.value })}
              className={FIELD}
            />
          </label>
          <label className="flex flex-col gap-2">
            <span className="font-medium">Mã số thuế</span>
            <Input
              value={profile.taxCode}
              inputMode="numeric"
              autoComplete="off"
              maxLength={14}
              aria-invalid={badTax || undefined}
              aria-describedby="tax-code-hint"
              onChange={(event) =>
                updateProfile({ taxCode: event.target.value.replace(/[^\d-]/g, "") })
              }
              className={cn(FIELD, "tracking-wider tabular-nums")}
            />
            <span
              id="tax-code-hint"
              className={badTax ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
            >
              10 chữ số, hoặc 10 chữ số + &quot;-&quot; + 3 chữ số với chi nhánh.
            </span>
          </label>
          <label className="flex flex-col gap-2">
            <span className="font-medium">Địa chỉ đăng ký kinh doanh</span>
            <Input
              value={profile.businessAddress}
              maxLength={200}
              autoComplete="street-address"
              onChange={(event) => updateProfile({ businessAddress: event.target.value })}
              className={FIELD}
            />
          </label>
        </>
      )}
    </div>
  );
}
