"use client";

import { LoaderCircle, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { deleteRole, saveRole } from "@/app/admin/actions";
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
import { brandFont } from "@/config/fonts";
import type { AdminRole, PermissionCatalog } from "@/types/admin";
import { TextField } from "./form-fields";

/**
 * Thêm hoặc sửa vai trò: đặt tên rồi tick quyền theo từng mô-đun (xem, thêm, sửa, xoá), như Shield của 365sport.
 * Vai trò toàn quyền không sửa được quyền.
 */
export function RoleDialog({
  role,
  catalog,
}: {
  role: AdminRole | null;
  catalog: PermissionCatalog;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(role?.name ?? "");
  const [granted, setGranted] = useState(new Set(role?.permissions ?? []));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const key = (action: string, module: string) => `${action}_${module}`;
  const toggle = (permission: string, on: boolean) =>
    setGranted((current) => {
      const next = new Set(current);
      if (on) next.add(permission);
      else next.delete(permission);
      return next;
    });
  const toggleRow = (module: string, on: boolean) =>
    setGranted((current) => {
      const next = new Set(current);
      for (const action of catalog.actions) {
        if (on) next.add(key(action.key, module));
        else next.delete(key(action.key, module));
      }
      return next;
    });

  const submit = async () => {
    setSaving(true);
    setError("");
    const result = await saveRole(role?.id ?? null, {
      name: name.trim(),
      permissions: [...granted],
    }).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không lưu được vai trò. Vui lòng thử lại.");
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
        {role ? (
          <Button
            type="button"
            variant="outline"
            className="h-9 rounded-full px-3 text-sm"
            aria-label={`Sửa vai trò ${role.name}`}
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
            Thêm vai trò
          </Button>
        )}
      </DialogTrigger>
      <DialogContent
        className={`${brandFont.className} max-h-[90dvh] overflow-y-auto sm:max-w-2xl`}
      >
        <DialogHeader>
          <DialogTitle>{role ? "Sửa vai trò" : "Thêm vai trò"}</DialogTitle>
          <DialogDescription>
            Tick các quyền vai trò này được dùng. Nhân viên mang vai trò chỉ thấy và thao tác được ở
            các mô-đun đã tick.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <TextField
            label="Tên vai trò"
            value={name}
            onChange={setName}
            maxLength={50}
            hint="Chữ thường, số, gạch ngang hoặc gạch dưới, ví dụ letan."
          />
          <div className="overflow-x-auto rounded-2xl border">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted/70 text-left text-[13px] text-muted-foreground">
                  <th className="px-3 py-2 font-normal">Mô-đun</th>
                  {catalog.actions.map((action) => (
                    <th key={action.key} className="px-3 py-2 text-center font-normal">
                      {action.label}
                    </th>
                  ))}
                  <th className="px-3 py-2 text-center font-normal">Tất cả</th>
                </tr>
              </thead>
              <tbody>
                {catalog.modules.map((module) => {
                  const all = catalog.actions.every((a) => granted.has(key(a.key, module.key)));
                  return (
                    <tr key={module.key} className="border-t">
                      <td className="px-3 py-2">{module.label}</td>
                      {catalog.actions.map((action) => (
                        <td key={action.key} className="px-3 py-2 text-center">
                          <Checkbox
                            aria-label={`${action.label} ${module.label}`}
                            checked={granted.has(key(action.key, module.key))}
                            onCheckedChange={(on) =>
                              toggle(key(action.key, module.key), on === true)
                            }
                          />
                        </td>
                      ))}
                      <td className="px-3 py-2 text-center">
                        <Checkbox
                          aria-label={`Tất cả quyền ${module.label}`}
                          checked={all}
                          onCheckedChange={(on) => toggleRow(module.key, on === true)}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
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
              Lưu vai trò
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Xoá một vai trò ngay trên dòng danh sách (nhân viên đang mang vai trò sẽ mất vai trò đó) */
export function RoleDelete({ role }: { role: AdminRole }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const remove = async () => {
    const warning =
      role.users > 0 ? ` ${role.users} nhân viên đang mang vai trò này sẽ mất vai trò.` : "";
    if (!window.confirm(`Xoá vai trò ${role.name}?${warning}`)) return;
    setPending(true);
    setError("");
    const result = await deleteRole(role.id).catch(() => null);
    setPending(false);
    if (!result) setError("Không thực hiện được. Vui lòng thử lại.");
    else if (!result.ok) setError(result.message);
  };

  return (
    <span className="flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="outline"
        disabled={pending}
        onClick={() => void remove()}
        className="h-9 rounded-full px-3 text-sm text-destructive"
        aria-label={`Xoá vai trò ${role.name}`}
      >
        {pending ? <LoaderCircle aria-hidden className="animate-spin" /> : <Trash2 aria-hidden />}
        Xoá
      </Button>
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
