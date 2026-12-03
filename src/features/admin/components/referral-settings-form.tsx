"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { saveReferralSettings } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import type { ReferralSettings } from "@/types/admin";
import { SelectField, SwitchRow, TextField } from "./form-fields";

const digits = (text: string) => text.replace(/\D/g, "");

/**
 * Cấu hình giới thiệu bạn bè (như tab "Giới thiệu bạn bè" của Cài đặt chung ở 365sport): người được giới thiệu nhận mã ngay
 * khi đăng ký, người giới thiệu nhận mã sau đơn đầu tiên đã thanh toán của bạn.
 */
export function ReferralSettingsForm({ settings }: { settings: ReferralSettings }) {
  const [enabled, setEnabled] = useState(settings.enabled);
  const [type, setType] = useState(settings.couponType);
  const [referee, setReferee] = useState(String(settings.refereeValue));
  const [referrer, setReferrer] = useState(String(settings.referrerValue));
  const [maxDiscount, setMaxDiscount] = useState(String(settings.maxDiscount ?? ""));
  const [minOrder, setMinOrder] = useState(String(settings.minOrderValue ?? ""));
  const [days, setDays] = useState(String(settings.validityDays));
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    setMessage(null);
    const result = await saveReferralSettings({
      enabled,
      couponType: type,
      refereeValue: Number(referee) || 0,
      referrerValue: Number(referrer) || 0,
      maxDiscount: maxDiscount ? Number(maxDiscount) : null,
      minOrderValue: minOrder ? Number(minOrder) : null,
      validityDays: Number(days) || 0,
    }).catch(() => null);
    setSaving(false);
    if (!result) return setMessage({ ok: false, text: "Không lưu được. Vui lòng thử lại." });
    setMessage(
      result.ok ? { ok: true, text: "Đã lưu cấu hình." } : { ok: false, text: result.message },
    );
  };

  const unit = type === "percentage" ? "%" : "₫";
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <SwitchRow
        label="Bật chương trình giới thiệu bạn bè"
        description="Khi tắt, mã giới thiệu nhập lúc đăng ký bị bỏ qua và không cấp thưởng."
        checked={enabled}
        onCheckedChange={setEnabled}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Loại giảm"
          value={type}
          onChange={(next) => setType(next === "fixed" ? "fixed" : "percentage")}
          options={[
            { value: "percentage", label: "Phần trăm (%)" },
            { value: "fixed", label: "Số tiền (₫)" },
          ]}
        />
        <TextField
          label="Hạn dùng của mã (ngày)"
          inputMode="numeric"
          value={days}
          onChange={(next) => setDays(digits(next))}
        />
        <TextField
          label={`Thưởng người được giới thiệu (${unit})`}
          inputMode="numeric"
          value={referee}
          onChange={(next) => setReferee(digits(next))}
          hint="Cấp ngay khi bạn đăng ký kèm mã."
        />
        <TextField
          label={`Thưởng người giới thiệu (${unit})`}
          inputMode="numeric"
          value={referrer}
          onChange={(next) => setReferrer(digits(next))}
          hint="Cấp sau đơn đầu tiên đã thanh toán của bạn."
        />
        <TextField
          label="Giảm tối đa (₫)"
          inputMode="numeric"
          value={maxDiscount}
          onChange={(next) => setMaxDiscount(digits(next))}
          hint="Bỏ trống là không giới hạn."
        />
        <TextField
          label="Đơn tối thiểu (₫)"
          inputMode="numeric"
          value={minOrder}
          onChange={(next) => setMinOrder(digits(next))}
          hint="Bỏ trống là không yêu cầu."
        />
      </div>
      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={message.ok ? "text-sm text-muted-foreground" : "text-sm text-destructive"}
        >
          {message.text}
        </p>
      )}
      <div>
        <Button type="submit" disabled={saving} className="h-11 rounded-full px-6">
          {saving && <LoaderCircle aria-hidden className="animate-spin" />}
          Lưu cấu hình
        </Button>
      </div>
    </form>
  );
}
