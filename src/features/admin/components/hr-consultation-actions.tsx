"use client";

import { LoaderCircle, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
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
import { SelectField, TextAreaField, TextField } from "./form-fields";
import { useHrCall } from "./hr-ui";

/** Ghi nhận một lượt tư vấn khách của nhân viên (làm căn cứ lương theo lượt) */
export function HrConsultationDialog({ employees }: { employees: { id: number; name: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    employeeId: "",
    customerName: "",
    customerPhone: "",
    note: "",
  });
  const { busy, error, setError, call } = useHrCall(() => router.refresh());
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="h-10 rounded-full"
        onClick={() => {
          setOpen(true);
          setError("");
        }}
      >
        <Plus aria-hidden />
        Ghi lượt tư vấn
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={`${brandFont.className} sm:max-w-md`}>
          <DialogHeader>
            <DialogTitle>Ghi lượt tư vấn</DialogTitle>
            <DialogDescription>Thời điểm tư vấn lấy theo lúc ghi nhận.</DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void call({
                op: "consultationAdd",
                body: {
                  employeeId: Number(form.employeeId),
                  customerName: form.customerName,
                  customerPhone: form.customerPhone,
                  note: form.note,
                },
              }).then((ok) => {
                if (ok) {
                  setOpen(false);
                  setForm({ employeeId: "", customerName: "", customerPhone: "", note: "" });
                }
              });
            }}
          >
            <SelectField
              label="Nhân viên"
              value={form.employeeId}
              options={employees.map((e) => ({ value: String(e.id), label: e.name }))}
              onChange={(v) => set("employeeId", v)}
            />
            <TextField
              label="Tên khách"
              value={form.customerName}
              onChange={(v) => set("customerName", v)}
            />
            <TextField
              label="Số điện thoại khách"
              inputMode="tel"
              value={form.customerPhone}
              onChange={(v) => set("customerPhone", v)}
            />
            <TextAreaField label="Nội dung" value={form.note} onChange={(v) => set("note", v)} />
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
                disabled={busy || form.employeeId === ""}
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

export function HrConsultationDelete({ id }: { id: number }) {
  const router = useRouter();
  const { busy, error, call } = useHrCall(() => router.refresh());
  return (
    <>
      <Button
        type="button"
        variant="outline"
        disabled={busy}
        aria-label="Xoá lượt tư vấn"
        className="h-9 rounded-full px-3 text-sm"
        onClick={() => {
          if (window.confirm("Xoá lượt tư vấn này?")) void call({ op: "consultationDelete", id });
        }}
      >
        <Trash2 aria-hidden />
      </Button>
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </>
  );
}
