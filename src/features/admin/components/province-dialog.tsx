"use client";

import { LoaderCircle, Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveProvince } from "@/app/admin/actions";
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
import { brandFont } from "@/config/fonts";
import type { ProvinceRow } from "@/features/admin/insight-types";
import { TextField } from "./form-fields";

const num = (value: string): number | null => {
  const parsed = Number(value.replace(",", "."));
  return value.trim() === "" || !Number.isFinite(parsed) ? null : parsed;
};

/** Sửa tên, ảnh, toạ độ và mã vùng của một tỉnh thành (mã tỉnh và đường dẫn giữ nguyên) */
export function ProvinceDialog({ province }: { province: ProvinceRow }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: province.name,
    image: province.image ?? "",
    latitude: province.latitude === null ? "" : String(province.latitude),
    longitude: province.longitude === null ? "" : String(province.longitude),
    phoneCode: province.phoneCode === null ? "" : String(province.phoneCode),
  });
  const set = (key: keyof typeof form) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  const submit = async () => {
    setBusy(true);
    setError("");
    const result = await saveProvince(province.id, {
      name: form.name,
      image: form.image.trim() || null,
      latitude: num(form.latitude),
      longitude: num(form.longitude),
      phoneCode: num(form.phoneCode),
    }).catch(() => null);
    setBusy(false);
    if (!result) return setError("Không lưu được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
    router.refresh();
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="h-9 rounded-full px-3 text-sm"
        onClick={() => setOpen(true)}
      >
        <Pencil aria-hidden />
        Sửa
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={`${brandFont.className} sm:max-w-md`}>
          <DialogHeader>
            <DialogTitle>Sửa {province.name}</DialogTitle>
            <DialogDescription>
              Mã tỉnh {province.code ?? "chưa có"} và đường dẫn không đổi được.
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <TextField label="Tên" value={form.name} onChange={set("name")} />
            <TextField label="Ảnh (đường dẫn)" value={form.image} onChange={set("image")} />
            <div className="grid grid-cols-2 gap-3">
              <TextField
                label="Vĩ độ"
                inputMode="decimal"
                value={form.latitude}
                onChange={set("latitude")}
              />
              <TextField
                label="Kinh độ"
                inputMode="decimal"
                value={form.longitude}
                onChange={set("longitude")}
              />
            </div>
            <TextField
              label="Mã vùng điện thoại"
              inputMode="numeric"
              value={form.phoneCode}
              onChange={set("phoneCode")}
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
                disabled={busy}
                className="h-11 rounded-full bg-foreground text-background hover:bg-foreground/90"
              >
                {busy && <LoaderCircle aria-hidden className="animate-spin" />}
                Lưu
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
