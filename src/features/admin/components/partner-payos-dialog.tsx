"use client";

import { CreditCard, LoaderCircle } from "lucide-react";
import { useState } from "react";
import {
  loadPartnerPayosAdmin,
  removePartnerPayosAdmin,
  savePartnerPayosAdmin,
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
import type { PartnerPayosAdmin, PartnerProfile } from "@/types/admin";
import { formatDateTime } from "../format";
import { SwitchRow, TextField } from "./form-fields";

/**
 * Khoá PayOS riêng của đối tác (như tab Tài chính của 365sport): admin xem tình trạng, nhập hoặc xoá khoá thay đối tác.
 * Khoá bí mật chỉ gửi lên, không bao giờ hiện lại; để trống một ô khi sửa thì giữ khoá cũ.
 */
export function PartnerPayosDialog({ partner }: { partner: PartnerProfile }) {
  const [open, setOpen] = useState(false);
  const [setup, setSetup] = useState<PartnerPayosAdmin | null>(null);
  const [form, setForm] = useState({ clientId: "", apiKey: "", checksumKey: "" });
  const [active, setActive] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const apply = (data: PartnerPayosAdmin) => {
    setSetup(data);
    setActive(data.configured ? data.isActive : true);
    setForm({ clientId: "", apiKey: "", checksumKey: "" });
  };

  const load = async () => {
    setSetup(null);
    setError("");
    setMessage("");
    const result = await loadPartnerPayosAdmin(partner.id).catch(() => null);
    if (result?.ok) apply(result.data);
    else setError(result && !result.ok ? result.message : "Không tải được thiết lập PayOS.");
  };

  const act = async (work: () => ReturnType<typeof savePartnerPayosAdmin>, done: string) => {
    setBusy(true);
    setError("");
    setMessage("");
    const result = await work().catch(() => null);
    setBusy(false);
    if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    apply(result.data);
    setMessage(done);
  };

  const save = () =>
    act(
      () =>
        savePartnerPayosAdmin(partner.id, {
          clientId: form.clientId || undefined,
          apiKey: form.apiKey || undefined,
          checksumKey: form.checksumKey || undefined,
          isActive: active,
        }),
      "Đã lưu khoá PayOS.",
    );

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="h-9 rounded-full px-3 text-sm"
        aria-label={`PayOS của ${partner.name}`}
        onClick={() => {
          setOpen(true);
          void load();
        }}
      >
        <CreditCard aria-hidden />
        PayOS
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className={`${brandFont.className} max-h-[90dvh] overflow-y-auto sm:max-w-lg`}
        >
          <DialogHeader>
            <DialogTitle>Thanh toán PayOS của đối tác</DialogTitle>
            <DialogDescription>
              {partner.name} · khách thanh toán online sẽ trả thẳng vào PayOS của đối tác.
            </DialogDescription>
          </DialogHeader>
          {!setup && !error && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle aria-hidden className="size-4 animate-spin" />
              Đang tải…
            </p>
          )}
          {setup && (
            <dl className="flex flex-col gap-2 rounded-xl border p-4 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Khoá riêng</dt>
                <dd className="font-medium">
                  {setup.configured
                    ? `${setup.isActive ? "Đang bật" : "Đang tắt"} · Client ID ${setup.clientIdHint}`
                    : "Chưa có"}
                </dd>
              </div>
              {!setup.configured && (
                <p className="text-xs text-muted-foreground">
                  {setup.platformFallback
                    ? "Chưa có khoá riêng nên đơn của đối tác dùng kênh PayOS chung của nền tảng."
                    : "Chưa có khoá riêng và nền tảng chưa cấu hình PayOS chung, nên chưa thu tiền qua PayOS được."}
                </p>
              )}
              {setup.configured && (
                <>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Cập nhật khoá</dt>
                    <dd>{setup.updatedAt ? formatDateTime(setup.updatedAt) : "—"}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Nhận tiền gần nhất</dt>
                    <dd>
                      {setup.lastPaidAt ? formatDateTime(setup.lastPaidAt) : "Chưa có lần nào"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Đã thanh toán · đang chờ</dt>
                    <dd className="tabular-nums">
                      {setup.paidLinks} · {setup.pendingLinks}
                    </dd>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    PayOS báo tiền về bằng webhook, nên có lần nhận tiền gần đây nghĩa là khoá và
                    webhook đang chạy. Đối tác cần khai báo webhook của nền tảng trong tài khoản
                    PayOS của họ.
                  </p>
                </>
              )}
            </dl>
          )}
          {setup && (
            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                void save();
              }}
            >
              <TextField
                label="Client ID"
                value={form.clientId}
                autoComplete="off"
                onChange={(clientId) => setForm((f) => ({ ...f, clientId }))}
              />
              <TextField
                label="API Key"
                type="password"
                value={form.apiKey}
                autoComplete="new-password"
                onChange={(apiKey) => setForm((f) => ({ ...f, apiKey }))}
              />
              <TextField
                label="Checksum Key"
                type="password"
                value={form.checksumKey}
                autoComplete="new-password"
                onChange={(checksumKey) => setForm((f) => ({ ...f, checksumKey }))}
                hint={
                  setup.configured
                    ? "Để trống ô nào thì giữ khoá cũ của ô đó."
                    : "Lần đầu phải nhập đủ ba khoá."
                }
              />
              <SwitchRow
                label="Đang bật"
                description="Tắt thì đơn của đối tác không dùng PayOS riêng."
                checked={active}
                onCheckedChange={setActive}
              />
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              {message && <p className="text-sm text-muted-foreground">{message}</p>}
              <DialogFooter>
                <DialogClose asChild>
                  <Button type="button" variant="outline" className="h-11 rounded-full">
                    Đóng
                  </Button>
                </DialogClose>
                {setup.configured && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    className="h-11 rounded-full"
                    onClick={() =>
                      void act(
                        () => removePartnerPayosAdmin(partner.id),
                        "Đã xoá khoá PayOS riêng.",
                      )
                    }
                  >
                    Xoá khoá
                  </Button>
                )}
                <Button
                  type="submit"
                  disabled={busy}
                  className="h-11 rounded-full bg-foreground text-background hover:bg-foreground/90"
                >
                  {busy && <LoaderCircle aria-hidden className="animate-spin" />}
                  Lưu khoá
                </Button>
              </DialogFooter>
            </form>
          )}
          {!setup && error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
