"use client";

import { KeyRound, LoaderCircle, Pencil } from "lucide-react";
import { useState } from "react";
import { resetPartnerPassword, savePartnerProfile } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { brandFont } from "@/config/fonts";
import type { PartnerPasswordReset, PartnerProfile } from "@/types/admin";
import { CccdUpload } from "./cccd-upload";
import { ChoiceField, SwitchRow, TextField } from "./form-fields";

type Form = Omit<
  PartnerProfile,
  | "id"
  | "partnerType"
  | "phone"
  | "verifiedAt"
  | "planName"
  | "expiresAt"
  | "loyaltyDiscountRate2ndOrder"
  | "loyaltyDiscountRate3rdPlus"
  | "representativeIdFront"
  | "representativeIdBack"
>;

const blank = (value: string | null) => value ?? "";

/** Sửa hồ sơ đối tác đã duyệt và cấp lại mật khẩu tạm cho tài khoản chủ (như PartnerResource của 365sport) */
export function PartnerProfileDialog({ partner }: { partner: PartnerProfile }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(() => ({ ...partner }));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [reset, setReset] = useState<PartnerPasswordReset | null>(null);
  // Phần trăm nhập dạng chuỗi để gõ được dấu thập phân; trống = theo cài đặt chung
  const [idImages, setIdImages] = useState({
    front: partner.representativeIdFront,
    back: partner.representativeIdBack,
  });
  const [rates, setRates] = useState({
    second: partner.loyaltyDiscountRate2ndOrder?.toString() ?? "",
    third: partner.loyaltyDiscountRate3rdPlus?.toString() ?? "",
  });

  const text = (key: keyof Form, label: string, props: { type?: string; hint?: string } = {}) => (
    <TextField
      label={label}
      type={props.type}
      hint={props.hint}
      value={blank(form[key] as string | null)}
      onChange={(next) => setForm((current) => ({ ...current, [key]: next }))}
    />
  );

  const submit = async () => {
    setSaving(true);
    setError("");
    const { isActive, ...rest } = form;
    const rate = (value: string) => (value.trim() === "" ? "" : Number(value.replace(",", ".")));
    const result = await savePartnerProfile(partner.id, {
      ...Object.fromEntries(Object.entries(rest).map(([key, value]) => [key, value ?? ""])),
      representativeIdFront: idImages.front,
      representativeIdBack: idImages.back,
      loyaltyDiscountRate2ndOrder: rate(rates.second),
      loyaltyDiscountRate3rdPlus: rate(rates.third),
      isActive,
    }).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không lưu được hồ sơ. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
  };

  const issuePassword = async () => {
    if (
      !window.confirm(
        `Cấp lại mật khẩu cho ${partner.name}? Mật khẩu cũ của chủ tài khoản sẽ không dùng được nữa.`,
      )
    ) {
      return;
    }
    setSaving(true);
    setError("");
    const result = await resetPartnerPassword(partner.id).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không cấp lại được mật khẩu. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setReset(result.data);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setError("");
        if (!next) setReset(null);
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="h-9 rounded-full px-3 text-sm"
          aria-label={`Sửa hồ sơ ${partner.name}`}
        >
          <Pencil aria-hidden />
          Hồ sơ
        </Button>
      </DialogTrigger>
      <DialogContent
        className={`${brandFont.className} max-h-[90dvh] overflow-y-auto sm:max-w-2xl`}
      >
        <DialogHeader>
          <DialogTitle>Hồ sơ đối tác</DialogTitle>
          <DialogDescription>
            {partner.name} · đăng nhập bằng số điện thoại {partner.phone ?? "chưa có"}
          </DialogDescription>
        </DialogHeader>
        {reset ? (
          <dl className="flex flex-col gap-2 rounded-xl border p-4 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Số điện thoại</dt>
              <dd className="font-medium tabular-nums">{reset.phone}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Mật khẩu tạm mới</dt>
              <dd className="font-mono font-medium select-all">{reset.password}</dd>
            </div>
            <p className="text-xs text-muted-foreground">
              Chỉ hiện lần này. Gửi cho đối tác và nhắc đổi mật khẩu sau khi đăng nhập.
            </p>
          </dl>
        ) : (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            {text("name", "Tên cơ sở")}
            <div className="grid gap-4 sm:grid-cols-2">
              {text("representativeName", "Người đại diện")}
              {text("representativePosition", "Chức vụ")}
              {text("representativeDob", "Ngày sinh", { type: "date" })}
              {text("email", "Email", { type: "email" })}
              {text("representativePhoneSecondary", "SĐT phụ của người đại diện")}
              {text("representativeIdNumber", "Số CCCD")}
              {text("representativeIdIssuedAt", "Ngày cấp CCCD", { type: "date" })}
            </div>
            {text("representativeIdIssuedPlace", "Nơi cấp CCCD")}
            <div className="grid gap-4 sm:grid-cols-2">
              {(
                [
                  ["front", "Mặt trước CCCD"],
                  ["back", "Mặt sau CCCD"],
                ] as const
              ).map(([side, label]) => (
                <div key={side} className="flex flex-col gap-1">
                  <CccdUpload
                    label={label}
                    value={idImages[side]}
                    onChange={(path) => setIdImages((current) => ({ ...current, [side]: path }))}
                  />
                  {idImages[side] &&
                    partner[side === "front" ? "representativeIdFront" : "representativeIdBack"] ===
                      idImages[side] && (
                      <a
                        href={`/api/admin/cccd?path=${encodeURIComponent(idImages[side])}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm underline"
                      >
                        Xem ảnh đã lưu
                      </a>
                    )}
                </div>
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {text("legalName", "Tên pháp lý")}
              {text("taxCode", "Mã số thuế")}
              {text("businessLicenseDate", "Ngày cấp giấy phép", { type: "date" })}
              {text("businessLicenseIssuer", "Nơi cấp giấy phép")}
            </div>
            {text("address", "Địa chỉ")}
            <div className="grid gap-4 sm:grid-cols-2">
              {text("bankName", "Ngân hàng")}
              {text("bankBranch", "Chi nhánh")}
              {text("bankAccountNumber", "Số tài khoản")}
              {text("bankAccountHolder", "Chủ tài khoản")}
            </div>
            <ChoiceField
              label="Cách thu tiền khi khách đặt sân"
              hint="Khách chỉ thấy đúng một cách. PayOS giữ chỗ 15 phút và chuyển khách thẳng sang PayOS; chuyển khoản giữ chỗ 60 phút. Bỏ chọn nếu chưa quyết: dùng chuyển khoản khi sân đã có tài khoản ngân hàng, không thì PayOS."
              value={form.paymentMethodPreference ?? ""}
              onChange={(next) =>
                setForm((current) => ({ ...current, paymentMethodPreference: next || null }))
              }
              options={[
                { value: "payos", label: "PayOS" },
                { value: "bank_transfer_sepay", label: "Chuyển khoản tự động (Sepay)" },
                { value: "bank_transfer_manual", label: "Chuyển khoản, xác nhận bằng ảnh" },
              ]}
            />
            <ChoiceField
              label="Giảm giá khách quen"
              hint="Giảm cho khách đặt lại (đếm theo số điện thoại đã có đơn thanh toán). Bỏ chọn = theo cài đặt chung ở Cài đặt > Giảm giá khách quen (mặc định tắt). Không áp dụng cho đơn đặt cả ngày."
              value={
                form.loyaltyDiscountEnabled === null ? "" : String(form.loyaltyDiscountEnabled)
              }
              onChange={(next) =>
                setForm((current) => ({
                  ...current,
                  loyaltyDiscountEnabled: next === "" ? null : next === "true",
                }))
              }
              options={[
                { value: "true", label: "Bật" },
                { value: "false", label: "Tắt" },
              ]}
            />
            {form.loyaltyDiscountEnabled !== false && (
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  label="% giảm cho đơn thanh toán thứ 2"
                  hint="Trống = theo cài đặt chung."
                  value={rates.second}
                  onChange={(next) => setRates((current) => ({ ...current, second: next }))}
                />
                <TextField
                  label="% giảm cho đơn thứ 3 trở đi"
                  hint="Trống = theo cài đặt chung."
                  value={rates.third}
                  onChange={(next) => setRates((current) => ({ ...current, third: next }))}
                />
              </div>
            )}
            <SwitchRow
              label="Đang hoạt động"
              description="Tắt thì đối tác không đăng nhập và không nhận đặt sân."
              checked={form.isActive}
              onCheckedChange={(next) => setForm((current) => ({ ...current, isActive: next }))}
            />
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter className="sm:justify-between">
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                className="h-11 rounded-full"
                onClick={() => void issuePassword()}
              >
                <KeyRound aria-hidden />
                Cấp lại mật khẩu
              </Button>
              <span className="flex gap-2">
                <DialogClose asChild>
                  <Button type="button" variant="outline" className="h-11 rounded-full">
                    Đóng
                  </Button>
                </DialogClose>
                <Button
                  type="submit"
                  disabled={saving}
                  className="h-11 rounded-full bg-foreground text-background hover:bg-foreground/90"
                >
                  {saving && <LoaderCircle aria-hidden className="animate-spin" />}
                  Lưu hồ sơ
                </Button>
              </span>
            </DialogFooter>
          </form>
        )}
        {reset && error === "" && (
          <DialogFooter>
            <Button type="button" className="h-11 rounded-full" onClick={() => setReset(null)}>
              Đã ghi lại
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
