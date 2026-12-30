"use client";

import { LoaderCircle, Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveStaff } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { brandFont } from "@/config/fonts";
import type { AdminRole, StaffUser } from "@/types/admin";
import { SelectField, TextField } from "./form-fields";

/** Tạo tài khoản nhân viên mới (kèm vai trò ban đầu) hoặc sửa họ tên, liên hệ, mật khẩu của tài khoản có sẵn */
export function StaffAccountDialog({
  user,
  roles,
}: {
  user: StaffUser | null;
  roles: AdminRole[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    fullName: user?.fullName ?? "",
    email: user?.email ?? "",
    phone: user?.phone ?? "",
    password: "",
    employeeCode: user?.profile.employeeCode ?? "",
    hireDate: user?.profile.hireDate ?? "",
    gender: user?.profile.gender ?? ("" as "" | "male" | "female" | "other"),
    address: user?.profile.address ?? "",
  });
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (key: keyof typeof form, value: string) =>
    setForm((f) => ({ ...f, [key]: value }) as typeof f);

  const submit = async () => {
    setSaving(true);
    setError("");
    const result = await saveStaff(user?.id ?? null, {
      ...form,
      ...(user ? {} : { roles: [...picked] }),
    }).catch(() => null);
    setSaving(false);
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
        className={user ? "h-9 rounded-full px-3 text-sm" : "h-10 rounded-full"}
        aria-label={user ? `Sửa tài khoản ${user.fullName ?? user.email}` : "Thêm nhân viên"}
        onClick={() => {
          setForm({
            fullName: user?.fullName ?? "",
            email: user?.email ?? "",
            phone: user?.phone ?? "",
            password: "",
            employeeCode: user?.profile.employeeCode ?? "",
            hireDate: user?.profile.hireDate ?? "",
            gender: user?.profile.gender ?? "",
            address: user?.profile.address ?? "",
          });
          setPicked(new Set());
          setOpen(true);
          setError("");
        }}
      >
        {user ? <Pencil aria-hidden /> : <Plus aria-hidden />}
        {user ? "Sửa" : "Thêm nhân viên"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={`${brandFont.className} max-h-[90dvh] overflow-y-auto`}>
          <DialogHeader>
            <DialogTitle>{user ? "Sửa tài khoản nhân viên" : "Thêm nhân viên"}</DialogTitle>
            <DialogDescription>
              {user
                ? "Để trống mật khẩu nếu không đổi. Vai trò đổi ở nút Gán vai trò."
                : "Nhân viên đăng nhập khu quản trị bằng email hoặc số điện thoại và mật khẩu này."}
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <TextField label="Họ tên" value={form.fullName} onChange={(v) => set("fullName", v)} />
            <TextField
              label="Email"
              type="email"
              autoComplete="off"
              value={form.email}
              onChange={(v) => set("email", v)}
            />
            <TextField
              label="Số điện thoại"
              type="tel"
              value={form.phone}
              onChange={(v) => set("phone", v)}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Mã nhân viên"
                value={form.employeeCode}
                onChange={(v) => set("employeeCode", v)}
                maxLength={50}
              />
              <TextField
                label="Ngày vào làm"
                type="date"
                value={form.hireDate}
                onChange={(v) => set("hireDate", v)}
              />
            </div>
            <SelectField
              label="Giới tính"
              value={form.gender}
              onChange={(v) => set("gender", v)}
              placeholder="Chưa chọn"
              clearLabel="Bỏ chọn"
              options={[
                { value: "male", label: "Nam" },
                { value: "female", label: "Nữ" },
                { value: "other", label: "Khác" },
              ]}
            />
            <TextField
              label="Địa chỉ"
              value={form.address}
              onChange={(v) => set("address", v)}
              maxLength={255}
            />
            <TextField
              label={user ? "Mật khẩu mới (để trống nếu giữ nguyên)" : "Mật khẩu"}
              type="password"
              autoComplete="new-password"
              hint="Từ 8 ký tự."
              value={form.password}
              onChange={(v) => set("password", v)}
            />
            {!user && roles.length > 0 && (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1 text-sm font-medium">Vai trò</legend>
                {roles.map((role) => (
                  <div key={role.id} className="flex items-center gap-3">
                    <Checkbox
                      id={`new-staff-role-${role.id}`}
                      checked={picked.has(role.name)}
                      onCheckedChange={(on) =>
                        setPicked((current) => {
                          const next = new Set(current);
                          if (on === true) next.add(role.name);
                          else next.delete(role.name);
                          return next;
                        })
                      }
                    />
                    <Label htmlFor={`new-staff-role-${role.id}`} className="font-normal">
                      {role.name}
                    </Label>
                  </div>
                ))}
              </fieldset>
            )}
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
    </>
  );
}
