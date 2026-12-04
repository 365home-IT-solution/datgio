"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import {
  FormSection,
  SelectField,
  TextAreaField,
  TextField,
} from "@/features/admin/components/form-fields";
import { removeCorporate, saveCorporate } from "@/features/corporate/actions";
import { parseQty } from "@/features/warehouse/format";
import type { CorporateAccount } from "@/types/corporate";

/**
 * Form thêm và sửa tài khoản doanh nghiệp (như CorporateAccountForm của 365sport): thông tin công ty, người liên hệ
 * và hạn mức giờ sân mỗi kỳ dùng chung cho nhân viên.
 */
export function CorporateForm({ account }: { account: CorporateAccount | null }) {
  const router = useRouter();
  const [companyName, setCompanyName] = useState(account?.companyName ?? "");
  const [taxCode, setTaxCode] = useState(account?.taxCode ?? "");
  const [contactName, setContactName] = useState(account?.contactName ?? "");
  const [contactPhone, setContactPhone] = useState(account?.contactPhone ?? "");
  const [contactEmail, setContactEmail] = useState(account?.contactEmail ?? "");
  const [billingAddress, setBillingAddress] = useState(account?.billingAddress ?? "");
  const [quota, setQuota] = useState(String(account?.monthlyHourQuota ?? ""));
  const [status, setStatus] = useState<string>(account?.status ?? "active");
  const [notes, setNotes] = useState(account?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    const hours = parseQty(quota);
    if (companyName.trim() === "") return setError("Nhập tên công ty.");
    if (contactName.trim() === "") return setError("Nhập người liên hệ.");
    if (contactPhone.trim() === "") return setError("Nhập số điện thoại liên hệ.");
    if (hours === null || Number.isNaN(hours)) {
      return setError("Hạn mức giờ mỗi kỳ là số không âm, ví dụ 40.");
    }
    setSaving(true);
    setError("");
    const result = await saveCorporate(account?.id ?? null, {
      companyName: companyName.trim(),
      taxCode: taxCode.trim() || null,
      contactName: contactName.trim(),
      contactPhone: contactPhone.trim(),
      contactEmail: contactEmail.trim() || null,
      billingAddress: billingAddress.trim() || null,
      monthlyHourQuota: hours,
      status: status === "suspended" ? "suspended" : "active",
      notes: notes.trim() || null,
    }).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không lưu được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    router.replace(routes.adminCourtCorporate(result.data.id));
  };

  const remove = async () => {
    if (!account) return;
    setSaving(true);
    const result = await removeCorporate(account.id).catch(() => null);
    setSaving(false);
    setConfirmDelete(false);
    if (!result) return setError("Không xoá được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    router.replace(routes.adminCourtCorporates);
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
        <FormSection title="Công ty">
          <TextField
            label="Tên công ty"
            value={companyName}
            onChange={setCompanyName}
            maxLength={255}
            required
          />
          <TextField label="Mã số thuế" value={taxCode} onChange={setTaxCode} maxLength={50} />
          <TextAreaField
            label="Địa chỉ xuất hoá đơn"
            value={billingAddress}
            onChange={setBillingAddress}
            rows={2}
          />
        </FormSection>

        <FormSection title="Người liên hệ">
          <TextField
            label="Họ tên"
            value={contactName}
            onChange={setContactName}
            maxLength={255}
            required
          />
          <TextField
            label="Số điện thoại"
            type="tel"
            inputMode="tel"
            value={contactPhone}
            onChange={setContactPhone}
            maxLength={20}
            required
          />
          <TextField
            label="Email"
            type="email"
            value={contactEmail}
            onChange={setContactEmail}
            maxLength={255}
          />
        </FormSection>

        <FormSection
          title="Hạn mức"
          description="Giờ sân nhân viên được dùng trong mỗi kỳ, đặt tại quầy là xác nhận ngay và không thu tiền từng đơn."
        >
          <TextField
            label="Hạn mức giờ mỗi kỳ"
            inputMode="decimal"
            suffix="giờ"
            value={quota}
            onChange={setQuota}
            hint="Hết hạn mức thì không đặt thêm được cho tới khi chốt kỳ."
          />
          <SelectField
            label="Trạng thái"
            value={status}
            onChange={setStatus}
            options={[
              { value: "active", label: "Đang hoạt động" },
              { value: "suspended", label: "Tạm ngưng" },
            ]}
          />
          <TextAreaField label="Ghi chú" value={notes} onChange={setNotes} rows={3} />
        </FormSection>
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        {account &&
          (confirmDelete ? (
            <Button
              type="button"
              variant="destructive"
              className="h-12 rounded-full px-6"
              disabled={saving}
              onClick={() => void remove()}
            >
              Xác nhận xoá công ty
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
          onClick={() => router.push(routes.adminCourtCorporates)}
        >
          Huỷ
        </Button>
        <Button
          type="submit"
          disabled={saving}
          className="h-12 rounded-full bg-foreground px-8 text-background hover:bg-foreground/90"
        >
          {saving && <LoaderCircle aria-hidden className="animate-spin" />}
          {account ? "Lưu thay đổi" : "Thêm công ty"}
        </Button>
      </div>
    </form>
  );
}
