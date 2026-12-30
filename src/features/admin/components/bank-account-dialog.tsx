"use client";

import { LoaderCircle, Pencil, Plus, Power, Trash2 } from "lucide-react";
import { useState } from "react";
import { deleteBankAccount, saveBankAccount } from "@/app/admin/actions";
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
import { BANKS, bankKey, OTHER_BANK } from "@/features/admin/banks";
import type { BankAccount, Partner } from "@/types/admin";
import { SelectField, SwitchRow, TextField } from "./form-fields";

/**
 * Hộp thoại thêm hoặc sửa tài khoản ngân hàng nhận tiền của đối tác. Chọn ngân hàng trong danh sách thì tự điền mã và
 * BIN; ngân hàng khác thì nhập tay. Số tài khoản không được trùng với tài khoản đã khai báo.
 */
export function BankAccountDialog({
  account,
  partners,
}: {
  account: BankAccount | null;
  partners: Partner[];
}) {
  const [open, setOpen] = useState(false);
  const [partnerId, setPartnerId] = useState(account?.partner.id ?? "");
  const [bank, setBank] = useState(account ? bankKey(account.bankCode, account.bankBin) : "");
  const [bankCode, setBankCode] = useState(account?.bankCode ?? "");
  const [bankBin, setBankBin] = useState(account?.bankBin ?? "");
  const [accountNumber, setAccountNumber] = useState(account?.accountNumber ?? "");
  const [holder, setHolder] = useState(account?.accountHolder ?? "");
  const [note, setNote] = useState(account?.note ?? "");
  const [isActive, setIsActive] = useState(account?.isActive ?? true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const pickBank = (value: string) => {
    setBank(value);
    const found = BANKS.find((item) => item.code === value);
    if (found) {
      setBankCode(found.code);
      setBankBin(found.bin);
    } else {
      setBankCode("");
      setBankBin("");
    }
  };

  const submit = async () => {
    if (!partnerId) return setError("Chọn đối tác.");
    if (!bank) return setError("Chọn ngân hàng.");
    if (!/^\d{6}$/.test(bankBin.trim())) return setError("BIN ngân hàng gồm 6 chữ số.");
    if (bankCode.trim().length < 2) return setError("Nhập mã ngân hàng.");
    if (!/^\d{6,20}$/.test(accountNumber.trim())) {
      return setError("Số tài khoản gồm 6 đến 20 chữ số.");
    }
    if (holder.trim().length < 2) return setError("Nhập tên chủ tài khoản.");
    setSaving(true);
    setError("");
    const result = await saveBankAccount(account?.id ?? null, {
      partnerId,
      bankCode: bankCode.trim(),
      bankBin: bankBin.trim(),
      accountNumber: accountNumber.trim(),
      accountHolder: holder.trim(),
      note: note.trim() || null,
      isActive,
    }).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không lưu được tài khoản. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setPartnerId(account?.partner.id ?? "");
          setBank(account ? bankKey(account.bankCode, account.bankBin) : "");
          setBankCode(account?.bankCode ?? "");
          setBankBin(account?.bankBin ?? "");
          setAccountNumber(account?.accountNumber ?? "");
          setHolder(account?.accountHolder ?? "");
          setNote(account?.note ?? "");
          setIsActive(account?.isActive ?? true);
        }
        setOpen(next);
        setError("");
      }}
    >
      <DialogTrigger asChild>
        {account ? (
          <Button
            type="button"
            variant="outline"
            className="h-9 rounded-full px-3 text-sm"
            aria-label={`Sửa tài khoản ${account.accountNumber}`}
          >
            <Pencil aria-hidden />
            Sửa
          </Button>
        ) : (
          <Button
            type="button"
            className="h-10 rounded-full bg-foreground px-4 text-background hover:bg-foreground/90"
          >
            <Plus aria-hidden />
            Thêm tài khoản
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className={brandFont.className}>
        <DialogHeader>
          <DialogTitle>
            {account ? "Sửa tài khoản ngân hàng" : "Thêm tài khoản ngân hàng"}
          </DialogTitle>
          <DialogDescription>
            Tiền khách chuyển khoản đặt sân của đối tác này về tài khoản đang bật. Mã VietQR và việc
            đối chiếu giao dịch tự động dùng đúng tài khoản này.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <SelectField
            label="Đối tác"
            value={partnerId}
            placeholder="Chọn đối tác"
            onChange={setPartnerId}
            options={partners.map((partner) => ({ value: partner.id, label: partner.name }))}
          />
          <SelectField
            label="Ngân hàng"
            value={bank}
            placeholder="Chọn ngân hàng"
            onChange={pickBank}
            options={[
              ...BANKS.map((item) => ({ value: item.code, label: `${item.name} (${item.code})` })),
              { value: OTHER_BANK, label: "Khác (nhập mã và BIN)" },
            ]}
          />
          {bank === OTHER_BANK && (
            <div className="grid grid-cols-2 gap-4">
              <TextField
                label="Mã ngân hàng"
                value={bankCode}
                onChange={setBankCode}
                maxLength={20}
              />
              <TextField
                label="BIN (6 số)"
                value={bankBin}
                onChange={setBankBin}
                inputMode="numeric"
                maxLength={6}
              />
            </div>
          )}
          <TextField
            label="Số tài khoản"
            value={accountNumber}
            onChange={setAccountNumber}
            inputMode="numeric"
            maxLength={20}
          />
          <TextField
            label="Tên chủ tài khoản"
            value={holder}
            onChange={setHolder}
            maxLength={255}
            hint="Nên viết hoa không dấu, đúng như tên trên ngân hàng."
          />
          <TextField label="Ghi chú" value={note} onChange={setNote} maxLength={255} />
          <SwitchRow
            label="Đang dùng"
            description="Tắt để tạm không nhận tiền vào tài khoản này."
            checked={isActive}
            onCheckedChange={setIsActive}
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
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
              Lưu
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Bật tắt và xoá một tài khoản ngân hàng ngay trên dòng danh sách */
export function BankAccountToggles({ account }: { account: BankAccount }) {
  const [pending, setPending] = useState<"" | "toggle" | "delete">("");
  const [error, setError] = useState("");

  const toggle = async () => {
    setPending("toggle");
    setError("");
    const result = await saveBankAccount(account.id, {
      partnerId: account.partner.id,
      bankCode: account.bankCode,
      bankBin: account.bankBin,
      accountNumber: account.accountNumber,
      accountHolder: account.accountHolder,
      note: account.note,
      isActive: !account.isActive,
    }).catch(() => null);
    setPending("");
    if (!result) setError("Không thực hiện được. Vui lòng thử lại.");
    else if (!result.ok) setError(result.message);
  };

  const remove = async () => {
    if (!window.confirm(`Xoá tài khoản ${account.accountNumber}?`)) return;
    setPending("delete");
    setError("");
    const result = await deleteBankAccount(account.id).catch(() => null);
    setPending("");
    if (!result) setError("Không thực hiện được. Vui lòng thử lại.");
    else if (!result.ok) setError(result.message);
  };

  return (
    <span className="flex flex-col items-end gap-1">
      <span className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={pending !== ""}
          onClick={() => void toggle()}
          className="h-9 rounded-full px-3 text-sm"
          aria-label={`${account.isActive ? "Tắt" : "Bật"} tài khoản ${account.accountNumber}`}
        >
          {pending === "toggle" ? (
            <LoaderCircle aria-hidden className="animate-spin" />
          ) : (
            <Power aria-hidden />
          )}
          {account.isActive ? "Tắt" : "Bật"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending !== ""}
          onClick={() => void remove()}
          className="h-9 rounded-full px-3 text-sm text-destructive"
          aria-label={`Xoá tài khoản ${account.accountNumber}`}
        >
          {pending === "delete" ? (
            <LoaderCircle aria-hidden className="animate-spin" />
          ) : (
            <Trash2 aria-hidden />
          )}
          Xoá
        </Button>
      </span>
      {error && (
        <span role="alert" className="max-w-64 text-right text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
