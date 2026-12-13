"use client";

import { LoaderCircle, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createPartner } from "@/app/admin/actions";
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
import type { PartnerCreated } from "@/types/admin";
import { TextField } from "./form-fields";

const EMPTY = { name: "", representativeName: "", phone: "", email: "", address: "" };

/**
 * Tạo thẳng một đối tác (không qua đăng ký): duyệt luôn, tạo tài khoản chủ đăng nhập bằng số điện thoại và tặng gói dùng
 * thử nếu đủ điều kiện. Mật khẩu tạm chỉ hiện một lần.
 */
export function PartnerCreateDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [created, setCreated] = useState<PartnerCreated | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (key: keyof typeof EMPTY) => (value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  const submit = async () => {
    setSaving(true);
    setError("");
    const result = await createPartner(form).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không tạo được đối tác. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setCreated(result.data);
    setForm(EMPTY);
    router.refresh();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setError("");
        if (!next) setCreated(null);
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" className="h-11 rounded-full bg-foreground px-5 text-background">
          <Plus aria-hidden />
          Thêm đối tác
        </Button>
      </DialogTrigger>
      <DialogContent className={`${brandFont.className} max-h-[90dvh] overflow-y-auto`}>
        <DialogHeader>
          <DialogTitle>Thêm đối tác</DialogTitle>
          <DialogDescription>
            Đối tác được duyệt ngay, đăng nhập bằng số điện thoại với mật khẩu tạm.
          </DialogDescription>
        </DialogHeader>
        {created ? (
          <dl className="flex flex-col gap-2 rounded-xl border p-4 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Số điện thoại</dt>
              <dd className="font-medium tabular-nums">{created.phone}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Mật khẩu tạm</dt>
              <dd className="font-mono font-medium select-all">{created.password}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Gói</dt>
              <dd>
                {created.trialMonths > 0
                  ? `${created.planName}, dùng thử ${created.trialMonths} tháng`
                  : `${created.planName}: không tặng dùng thử`}
              </dd>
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
            <TextField label="Tên cơ sở" value={form.name} onChange={set("name")} required />
            <TextField
              label="Người đại diện"
              value={form.representativeName}
              onChange={set("representativeName")}
              required
            />
            <TextField
              label="Số điện thoại"
              type="tel"
              value={form.phone}
              onChange={set("phone")}
              required
            />
            <TextField
              label="Email"
              type="email"
              value={form.email}
              onChange={set("email")}
              required
            />
            <TextField label="Địa chỉ" value={form.address} onChange={set("address")} />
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
              <Button type="submit" className="rounded-full" disabled={saving}>
                {saving && <LoaderCircle aria-hidden className="animate-spin" />}
                Tạo đối tác
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
