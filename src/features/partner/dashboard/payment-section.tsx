"use client";

import { CircleCheck, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldErrors } from "@/components/form/field-errors";
import { FieldGroup, FloatingField } from "@/components/form/floating-field";
import { BANKS, bankKey, OTHER_BANK } from "@/features/admin/banks";
import { loadPartnerBankAccount, savePartnerBankAccount } from "@/features/partner/payment-actions";

/**
 * Đối tác tự khai báo tài khoản nhận tiền chuyển khoản. Lưu xong có hiệu lực ngay: mã VietQR của các sân thuộc đối tác
 * dùng tài khoản này, không cần admin duyệt.
 */
export function PaymentSection() {
  const [loaded, setLoaded] = useState(false);
  const [bank, setBank] = useState("");
  const [bankCode, setBankCode] = useState("");
  const [bankBin, setBankBin] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [holder, setHolder] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void loadPartnerBankAccount().then((result) => {
      if (result.ok && result.account) {
        const a = result.account;
        setBank(bankKey(a.bankCode, a.bankBin));
        setBankCode(a.bankCode);
        setBankBin(a.bankBin);
        setAccountNumber(a.accountNumber);
        setHolder(a.accountHolder);
        setSaved(true);
      }
      setLoaded(true);
    });
  }, []);

  const pickBank = (value: string) => {
    setBank(value);
    setSaved(false);
    const found = BANKS.find((item) => item.code === value);
    setBankCode(found?.code ?? "");
    setBankBin(found?.bin ?? "");
  };

  const submit = async () => {
    setSaving(true);
    setError("");
    const result = await savePartnerBankAccount({
      bankCode,
      bankBin,
      accountNumber,
      accountHolder: holder.toUpperCase(),
      note: null,
    }).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không lưu được tài khoản. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setSaved(true);
  };

  const edit = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setSaved(false);
  };

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-semibold tracking-tight">Nhận tiền chuyển khoản</h2>
        <p className="text-muted-foreground">
          Khách đặt sân của bạn quét mã VietQR và tiền về tài khoản này. Lưu xong là dùng ngay.
        </p>
      </div>
      <label htmlFor="partner-bank" className="text-sm font-medium">
        Ngân hàng
      </label>
      <select
        id="partner-bank"
        value={bank}
        disabled={!loaded}
        onChange={(event) => pickBank(event.target.value)}
        className="h-12 rounded-xl border bg-background px-3 text-base"
      >
        <option value="">Chọn ngân hàng</option>
        {BANKS.map((item) => (
          <option key={item.code} value={item.code}>
            {item.name}
          </option>
        ))}
        <option value={OTHER_BANK}>Ngân hàng khác</option>
      </select>
      <FieldGroup>
        {bank === OTHER_BANK && (
          <>
            <FloatingField
              id="partner-bank-code"
              label="Mã ngân hàng (vd VCB)"
              value={bankCode}
              onChange={edit(setBankCode)}
            />
            <FloatingField
              id="partner-bank-bin"
              label="BIN ngân hàng (6 số)"
              value={bankBin}
              inputMode="numeric"
              onChange={edit(setBankBin)}
            />
          </>
        )}
        <FloatingField
          id="partner-account-number"
          label="Số tài khoản"
          value={accountNumber}
          inputMode="numeric"
          onChange={edit(setAccountNumber)}
        />
        <FloatingField
          id="partner-account-holder"
          label="Tên chủ tài khoản"
          value={holder}
          onChange={edit(setHolder)}
        />
      </FieldGroup>
      {error && <FieldErrors errors={[error]} />}
      {saved && !error && (
        <p role="status" className="flex items-center gap-2 rounded-2xl bg-muted p-4 text-sm">
          <CircleCheck aria-hidden className="size-5 shrink-0 text-primary" />
          Đã lưu. Mã VietQR của sân dùng tài khoản này.
        </p>
      )}
      <Button
        type="button"
        className="h-12 self-start rounded-xl px-6"
        disabled={saving || !bank || saved}
        onClick={() => void submit()}
      >
        {saving && <LoaderCircle aria-hidden className="animate-spin" />}
        Lưu tài khoản
      </Button>
    </section>
  );
}
