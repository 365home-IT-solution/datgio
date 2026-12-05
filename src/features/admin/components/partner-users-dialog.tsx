"use client";

import { KeyRound, LoaderCircle, Trash2, Users } from "lucide-react";
import { useState } from "react";
import {
  addPartnerUser,
  listPartnerUsers,
  removePartnerUser,
  resetPartnerUserPassword,
} from "@/app/admin/actions";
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
import type { PartnerPasswordReset, PartnerProfile, PartnerUser } from "@/types/admin";
import { TextField } from "./form-fields";

/** Tài khoản đăng nhập của đối tác: chủ và nhân viên (như nhân viên đối tác của 365sport); mật khẩu tạm hiện một lần */
export function PartnerUsersDialog({ partner }: { partner: PartnerProfile }) {
  const [open, setOpen] = useState(false);
  const [users, setUsers] = useState<PartnerUser[]>([]);
  const [form, setForm] = useState({ fullName: "", phone: "", email: "" });
  const [secret, setSecret] = useState<PartnerPasswordReset | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const reload = async () => {
    const result = await listPartnerUsers(partner.id).catch(() => null);
    if (result?.ok) setUsers(result.data);
    else setError(result && !result.ok ? result.message : "Không tải được danh sách tài khoản.");
  };

  const act = async <T,>(
    call: () => Promise<{ ok: true; data: T } | { ok: false; message: string }>,
  ) => {
    setBusy(true);
    setError("");
    const result = await call().catch(() => null);
    setBusy(false);
    if (!result) {
      setError("Không thực hiện được. Vui lòng thử lại.");
      return null;
    }
    if (!result.ok) {
      setError(result.message);
      return null;
    }
    await reload();
    return result.data;
  };

  const add = async () => {
    const data = await act(() => addPartnerUser(partner.id, form));
    if (data) {
      setSecret(data);
      setForm({ fullName: "", phone: "", email: "" });
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="h-9 rounded-full px-3 text-sm"
        aria-label={`Tài khoản của ${partner.name}`}
        onClick={() => {
          setOpen(true);
          setSecret(null);
          setError("");
          void reload();
        }}
      >
        <Users aria-hidden />
        Tài khoản
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className={`${brandFont.className} max-h-[90dvh] overflow-y-auto sm:max-w-xl`}
        >
          <DialogHeader>
            <DialogTitle>Tài khoản của đối tác</DialogTitle>
            <DialogDescription>
              {partner.name} · đăng nhập bằng số điện thoại với mật khẩu tạm.
            </DialogDescription>
          </DialogHeader>
          {secret && (
            <dl className="flex flex-col gap-2 rounded-xl border p-4 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Số điện thoại</dt>
                <dd className="font-medium tabular-nums">{secret.phone}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Mật khẩu tạm</dt>
                <dd className="font-mono font-medium select-all">{secret.password}</dd>
              </div>
              <p className="text-xs text-muted-foreground">
                Chỉ hiện lần này. Gửi cho người dùng và nhắc đổi mật khẩu sau khi đăng nhập.
              </p>
              <Button
                type="button"
                variant="outline"
                className="h-9 self-end rounded-full text-sm"
                onClick={() => setSecret(null)}
              >
                Đã ghi lại
              </Button>
            </dl>
          )}
          <ul className="flex flex-col divide-y rounded-xl border">
            {users.map((user) => (
              <li key={user.id} className="flex items-center gap-3 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {user.fullName ?? "Chưa có tên"}
                    {user.isOwner ? " · Chủ" : ""}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground tabular-nums">
                    {user.phone}
                    {user.email ? ` · ${user.email}` : ""}
                  </span>
                </span>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  className="h-9 rounded-full px-3 text-sm"
                  aria-label={`Cấp lại mật khẩu cho ${user.fullName ?? user.phone}`}
                  onClick={async () => {
                    if (!window.confirm("Cấp lại mật khẩu? Mật khẩu cũ sẽ không dùng được nữa.")) {
                      return;
                    }
                    const data = await act(() => resetPartnerUserPassword(partner.id, user.id));
                    if (data) setSecret(data);
                  }}
                >
                  <KeyRound aria-hidden />
                </Button>
                {!user.isOwner && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    className="h-9 rounded-full px-3 text-sm"
                    aria-label={`Gỡ tài khoản ${user.fullName ?? user.phone}`}
                    onClick={async () => {
                      if (!window.confirm(`Gỡ tài khoản ${user.fullName ?? user.phone}?`)) return;
                      await act(() => removePartnerUser(partner.id, user.id));
                    }}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                )}
              </li>
            ))}
            {users.length === 0 && (
              <li className="px-4 py-3 text-sm text-muted-foreground">Chưa có tài khoản nào.</li>
            )}
          </ul>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void add();
            }}
          >
            <h3 className="text-sm font-semibold">Thêm nhân viên</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Họ tên"
                value={form.fullName}
                onChange={(fullName) => setForm((f) => ({ ...f, fullName }))}
              />
              <TextField
                label="Số điện thoại"
                inputMode="tel"
                value={form.phone}
                onChange={(phone) => setForm((f) => ({ ...f, phone }))}
              />
            </div>
            <TextField
              label="Email (không bắt buộc)"
              type="email"
              value={form.email}
              onChange={(email) => setForm((f) => ({ ...f, email }))}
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
                Thêm nhân viên
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
