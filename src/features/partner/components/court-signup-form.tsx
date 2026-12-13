"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LocationFields } from "@/features/admin/components/location-fields";
import type { SearchOption } from "@/features/admin/components/search-select";
import { routes } from "@/constants/routes";
import { submitPartnerSignup } from "@/features/partner/subscription-actions";

function Field({
  label,
  value,
  onChange,
  ...props
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
} & Omit<React.ComponentProps<"input">, "value" | "onChange">) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="flex flex-col items-start gap-1.5">
        {label}
        <Input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-12 w-full rounded-xl px-4 text-base font-normal md:text-base"
          {...props}
        />
      </Label>
    </div>
  );
}

export function CourtSignupForm() {
  const [name, setName] = useState("");
  const [representativeName, setRepresentativeName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [street, setStreet] = useState("");
  const [location, setLocation] = useState<{
    province: SearchOption | null;
    ward: SearchOption | null;
  }>({ province: null, ward: null });
  const [token, setToken] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async () => {
    if (!email.trim()) return setError("Vui lòng nhập email để nhận tài khoản đăng nhập.");
    // Ghép địa chỉ đầy đủ: số nhà đường, phường/xã, tỉnh/thành phố (như `composeAddress` của 365sport)
    const address = [street.trim(), location.ward?.name, location.province?.name]
      .filter(Boolean)
      .join(", ");
    setPending(true);
    setError("");
    const result = await submitPartnerSignup({
      name,
      partnerType: "court",
      representativeName,
      phone,
      email: email.trim(),
      address: address || null,
      note: note.trim() || null,
    }).catch(() => null);
    setPending(false);
    if (!result) return setError("Không gửi được đăng ký. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setToken(result.data.token);
    setDone(true);
  };

  if (done) {
    return (
      <p role="status" className="mt-8 rounded-2xl bg-muted p-5">
        Đã nhận đăng ký của bạn. Chúng tôi sẽ duyệt, gửi tài khoản đăng nhập về email {email} và
        liên hệ qua số điện thoại {phone}.{" "}
        <a href={routes.partnerSignupStatus(token)} className="font-medium underline">
          Theo dõi trạng thái đăng ký
        </a>
        . Hãy lưu đường dẫn này để xem lại sau.
      </p>
    );
  }

  return (
    <form
      className="mt-8 flex max-w-xl flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <Field label="Tên cơ sở / sân" value={name} onChange={setName} maxLength={255} required />
      <Field
        label="Người đại diện"
        value={representativeName}
        onChange={setRepresentativeName}
        maxLength={255}
        required
      />
      <Field
        label="Số điện thoại"
        value={phone}
        onChange={setPhone}
        inputMode="tel"
        autoComplete="tel"
        required
      />
      <Field
        label="Email"
        value={email}
        onChange={setEmail}
        type="email"
        autoComplete="email"
        required
      />
      <LocationFields
        apiBase="/api/locations"
        province={location.province}
        ward={location.ward}
        onChange={setLocation}
      />
      <Field label="Số nhà, tên đường" value={street} onChange={setStreet} maxLength={150} />
      <Field label="Ghi chú" value={note} onChange={setNote} maxLength={1000} />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="h-12 rounded-xl text-base">
        {pending && <LoaderCircle aria-hidden className="animate-spin" />}
        Gửi đăng ký
      </Button>
    </form>
  );
}
