"use client";

import { LoaderCircle, UserCog } from "lucide-react";
import { useState } from "react";
import { setStaffRoles } from "@/app/admin/actions";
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
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { brandFont } from "@/config/fonts";
import type { AdminRole, StaffUser } from "@/types/admin";

/** Gán vai trò cho một nhân viên: tick các vai trò, lưu thay toàn bộ vai trò hiện có */
export function StaffRolesDialog({ user, roles }: { user: StaffUser; roles: AdminRole[] }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState(new Set(user.roles));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    setError("");
    const result = await setStaffRoles(user.id, [...picked]).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không lưu được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setError("");
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="h-9 rounded-full px-3 text-sm"
          aria-label={`Gán vai trò cho ${user.fullName ?? user.email ?? "nhân viên"}`}
        >
          <UserCog aria-hidden />
          Gán vai trò
        </Button>
      </DialogTrigger>
      <DialogContent className={brandFont.className}>
        <DialogHeader>
          <DialogTitle>Vai trò của {user.fullName ?? user.email}</DialogTitle>
          <DialogDescription>
            Nhân viên có nhiều vai trò thì được cộng quyền của tất cả. Đổi xong, nhân viên cần đăng
            nhập lại để áp dụng.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          {roles.map((role) => (
            <div key={role.id} className="flex items-center gap-3">
              <Checkbox
                id={`staff-role-${role.id}`}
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
              <Label htmlFor={`staff-role-${role.id}`} className="text-base font-normal">
                {role.name}
                {role.full && (
                  <span className="ml-2 text-xs text-muted-foreground">Toàn quyền</span>
                )}
              </Label>
            </div>
          ))}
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
