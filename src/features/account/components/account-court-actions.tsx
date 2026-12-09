"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { removeCourtWaitlist, requestCourtInvoice } from "@/features/account/court-actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function Field({
  id,
  label,
  value,
  onChange,
  type = "text",
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type={type} value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

/** Nút và hộp gửi yêu cầu hoá đơn VAT cho một đơn đã thanh toán; bị từ chối thì gửi lại được */
export function InvoiceRequestButton({ code, resend }: { code: string; resend?: boolean }) {
  const [open, setOpen] = useState(false);
  const [company, setCompany] = useState("");
  const [tax, setTax] = useState("");
  const [address, setAddress] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setPending(true);
    setError("");
    const result = await requestCourtInvoice({
      code,
      companyName: company,
      taxCode: tax,
      address,
      email,
      note: note.trim() || null,
    }).catch(() => null);
    setPending(false);
    if (!result) return setError("Không gửi được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="rounded-lg"
        onClick={() => setOpen(true)}
      >
        {resend ? "Gửi lại yêu cầu hoá đơn" : "Yêu cầu hoá đơn VAT"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Yêu cầu hoá đơn VAT đơn {code}</DialogTitle>
            <DialogDescription>
              Nhập thông tin công ty để xuất hoá đơn. Sân sẽ duyệt và báo lại cho bạn.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Field
              id={`inv-company-${code}`}
              label="Tên công ty"
              value={company}
              onChange={setCompany}
            />
            <Field
              id={`inv-tax-${code}`}
              label="Mã số thuế (10 hoặc 13 số)"
              value={tax}
              onChange={setTax}
            />
            <Field
              id={`inv-address-${code}`}
              label="Địa chỉ"
              value={address}
              onChange={setAddress}
            />
            <Field
              id={`inv-email-${code}`}
              label="Email nhận hoá đơn"
              type="email"
              value={email}
              onChange={setEmail}
            />
            <Field
              id={`inv-note-${code}`}
              label="Ghi chú (không bắt buộc)"
              value={note}
              onChange={setNote}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" className="rounded-xl">
                Đóng
              </Button>
            </DialogClose>
            <Button type="button" className="rounded-xl" disabled={pending} onClick={submit}>
              {pending && <LoaderCircle aria-hidden className="animate-spin" />}
              Gửi yêu cầu
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Nút huỷ một đăng ký báo khi có chỗ trống */
export function WaitlistRemoveButton({ id }: { id: number }) {
  const [pending, setPending] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="rounded-lg"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await removeCourtWaitlist(id).catch(() => null);
        setPending(false);
      }}
    >
      {pending && <LoaderCircle aria-hidden className="animate-spin" />}
      Huỷ đăng ký
    </Button>
  );
}
