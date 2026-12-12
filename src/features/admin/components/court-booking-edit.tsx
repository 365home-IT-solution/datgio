"use client";

import { LoaderCircle, Pencil } from "lucide-react";
import { useState } from "react";
import { changeCourtBooking } from "@/app/admin/actions";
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
import { toText } from "@/features/admin/format";
import { TextAreaField, TextField } from "./form-fields";

type Initial = {
  buyerName: string;
  buyerPhone: string;
  buyerEmail: string | null;
  teamName: string | null;
  description: string | null;
  note: string | null;
};

/**
 * Sửa thông tin đơn đã tạo (như form sửa đơn của 365sport): người đặt, số điện thoại, email, tên đội, mô tả và ghi chú của
 * khách. Khung giờ đổi bằng &ldquo;Đổi giờ&rdquo;, dịch vụ và phụ thu ở khối &ldquo;Phát sinh&rdquo;, thu tiền ở "Thu tiền".
 */
export function CourtBookingEdit({ id, initial }: { id: number; initial: Initial }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    buyerName: initial.buyerName,
    buyerPhone: initial.buyerPhone,
    buyerEmail: initial.buyerEmail ?? "",
    teamName: initial.teamName ?? "",
    description: initial.description ?? "",
    note: initial.note ?? "",
  });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const set = (key: keyof typeof form) => (value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  const save = async () => {
    if (form.buyerName.trim().length < 2) return setError("Nhập họ tên người đặt.");
    setPending(true);
    setError("");
    const result = await changeCourtBooking(id, {
      buyerName: form.buyerName.trim(),
      buyerPhone: form.buyerPhone.trim(),
      buyerEmail: form.buyerEmail.trim() || null,
      teamName: toText(form.teamName),
      description: toText(form.description),
      note: toText(form.note),
    }).catch(() => null);
    setPending(false);
    if (!result) return setError("Không lưu được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="h-10 rounded-full px-5 text-sm">
          <Pencil aria-hidden />
          Sửa thông tin
        </Button>
      </DialogTrigger>
      <DialogContent className={`${brandFont.className} max-h-[90dvh] overflow-y-auto rounded-3xl`}>
        <DialogHeader>
          <DialogTitle>Sửa thông tin đơn</DialogTitle>
          <DialogDescription>
            Đổi số điện thoại thì đơn nối lại với tài khoản khách có số mới. Muốn đổi khung giờ dùng
            &ldquo;Đổi giờ&rdquo;; dịch vụ ở khối &ldquo;Phát sinh&rdquo;.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <TextField
            label="Họ tên người đặt"
            value={form.buyerName}
            onChange={set("buyerName")}
            maxLength={255}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Số điện thoại"
              type="tel"
              value={form.buyerPhone}
              onChange={set("buyerPhone")}
              maxLength={20}
            />
            <TextField
              label="Email"
              type="email"
              value={form.buyerEmail}
              onChange={set("buyerEmail")}
              maxLength={255}
            />
          </div>
          <TextField
            label="Tên đội"
            value={form.teamName}
            onChange={set("teamName")}
            maxLength={255}
          />
          <TextAreaField
            label="Mô tả"
            value={form.description}
            onChange={set("description")}
            rows={2}
            maxLength={2000}
          />
          <TextAreaField
            label="Ghi chú của khách"
            value={form.note}
            onChange={set("note")}
            rows={2}
            maxLength={1000}
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" className="rounded-full">
                Huỷ
              </Button>
            </DialogClose>
            <Button type="submit" className="rounded-full" disabled={pending}>
              {pending && <LoaderCircle aria-hidden className="animate-spin" />}
              Lưu
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
