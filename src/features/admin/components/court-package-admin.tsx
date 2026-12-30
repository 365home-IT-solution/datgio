"use client";

import { History, LoaderCircle, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import {
  deleteCourtPackagePlan,
  loadPackageRedemptions,
  saveCourtPackagePlan,
  saveSoldCourtPackage,
  sellCourtPackage,
} from "@/app/admin/actions";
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
import { brandFont } from "@/config/fonts";
import type { CourtCustomerPackage, CourtPackagePlan, PackageRedemption } from "@/types/admin";
import { SelectField, SwitchRow, TextField } from "./form-fields";

type CourtOption = { id: number; name: string; units: { id: number; name: string }[] };
type Result = { ok: true } | { ok: false; message: string };

const num = (text: string) => {
  const value = Number(text.replace(/[.,\s]/g, ""));
  return text.trim() !== "" && Number.isInteger(value) && value >= 0 ? value : null;
};

/** Hộp thêm hoặc sửa một gói nhiều buổi bán sẵn */
export function PackagePlanDialog({
  plan,
  courts,
  children,
}: {
  plan: CourtPackagePlan | null;
  courts: CourtOption[];
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(plan?.name ?? "");
  const [courtId, setCourtId] = useState(plan ? String(plan.courtId) : "");
  const [unitIds, setUnitIds] = useState<number[]>(plan?.unitIds ?? []);
  const [sessions, setSessions] = useState(String(plan?.sessionsCount ?? 10));
  const [price, setPrice] = useState(String(plan?.price ?? ""));
  const [days, setDays] = useState(plan?.validityDays ? String(plan.validityDays) : "");
  const [active, setActive] = useState(plan?.isActive ?? true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const court = courts.find((item) => String(item.id) === courtId);

  // Mỗi lần mở lại, các ô về giá trị gốc của gói (gói mới thì để trống) thay vì giữ lần nhập trước
  const openDialog = () => {
    setName(plan?.name ?? "");
    setCourtId(plan ? String(plan.courtId) : "");
    setUnitIds(plan?.unitIds ?? []);
    setSessions(String(plan?.sessionsCount ?? 10));
    setPrice(String(plan?.price ?? ""));
    setDays(plan?.validityDays ? String(plan.validityDays) : "");
    setActive(plan?.isActive ?? true);
    setError("");
    setOpen(true);
  };

  /** Xoá gói ngay trong hộp sửa; gói khách đã mua giữ nguyên */
  const remove = async () => {
    if (!plan || !window.confirm(`Xoá gói ${plan.name}? Gói khách đã mua vẫn giữ nguyên.`)) return;
    setPending(true);
    setError("");
    const result: Result | null = await deleteCourtPackagePlan(plan.id).catch(() => null);
    setPending(false);
    if (!result) return setError("Không xoá được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
  };

  const submit = async () => {
    const count = num(sessions);
    const money = num(price);
    const validity = days.trim() === "" ? null : num(days);
    if (!name.trim()) return setError("Nhập tên gói.");
    if (!courtId) return setError("Chọn sân áp dụng.");
    if (!count || count < 1) return setError("Số buổi tối thiểu 1.");
    if (money === null) return setError("Nhập giá gói là số nguyên.");
    if (validity === 0)
      return setError("Số ngày dùng tối thiểu 1, hoặc để trống là không hết hạn.");
    setPending(true);
    setError("");
    const result: Result | null = await saveCourtPackagePlan(plan?.id ?? null, {
      courtId: Number(courtId),
      unitIds,
      name: name.trim(),
      sessionsCount: count,
      price: money,
      validityDays: validity,
      isActive: active,
    }).catch(() => null);
    setPending(false);
    if (!result) return setError("Không lưu được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
  };

  return (
    <>
      <span onClick={openDialog} className="contents">
        {children}
      </span>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className={`${brandFont.className} max-h-[90vh] overflow-y-auto rounded-3xl`}
        >
          <DialogHeader>
            <DialogTitle>{plan ? "Sửa gói nhiều buổi" : "Thêm gói nhiều buổi"}</DialogTitle>
            <DialogDescription>
              Khách mua gói giữ bản chụp phạm vi, số buổi và hạn; sửa gói về sau không đổi gói đã
              bán.
            </DialogDescription>
          </DialogHeader>
          <TextField label="Tên gói" value={name} onChange={setName} maxLength={255} />
          <SelectField
            label="Sân"
            value={courtId}
            onChange={(next) => {
              setCourtId(next);
              setUnitIds([]);
            }}
            options={courts.map((item) => ({ value: String(item.id), label: item.name }))}
          />
          {court && (
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">Sân chơi áp dụng</span>
              <div className="flex flex-wrap gap-3">
                {court.units.map((unit) => (
                  <label key={unit.id} className="flex cursor-pointer items-center gap-2 text-sm">
                    <Checkbox
                      checked={unitIds.includes(unit.id)}
                      onCheckedChange={() =>
                        setUnitIds((current) =>
                          current.includes(unit.id)
                            ? current.filter((item) => item !== unit.id)
                            : [...current, unit.id],
                        )
                      }
                    />
                    {unit.name}
                  </label>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">Không chọn là mọi sân chơi của sân.</p>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-3">
            <TextField
              label="Số buổi"
              inputMode="numeric"
              value={sessions}
              onChange={setSessions}
            />
            <TextField
              label="Giá gói"
              inputMode="numeric"
              suffix="đ"
              value={price}
              onChange={setPrice}
            />
            <TextField
              label="Dùng trong (ngày)"
              inputMode="numeric"
              value={days}
              onChange={setDays}
              hint="Để trống là không hết hạn."
            />
          </div>
          <SwitchRow
            label="Đang bán"
            description="Gói tắt không bán được và không hiện cho khách."
            checked={active}
            onCheckedChange={setActive}
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            {plan && (
              <Button
                type="button"
                variant="ghost"
                className="rounded-full text-destructive sm:mr-auto"
                disabled={pending}
                onClick={remove}
              >
                Xoá gói
              </Button>
            )}
            <DialogClose asChild>
              <Button type="button" variant="outline" className="rounded-full">
                Đóng
              </Button>
            </DialogClose>
            <Button type="button" className="rounded-full" disabled={pending} onClick={submit}>
              {pending && <LoaderCircle aria-hidden className="animate-spin" />}
              Lưu gói
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export const AddPlanButton = () => (
  <Button
    type="button"
    className="h-11 rounded-full bg-foreground px-5 text-sm text-background hover:bg-foreground/90"
  >
    <Plus aria-hidden />
    Thêm gói
  </Button>
);

export const EditIcon = () => <Pencil aria-hidden className="size-4" />;

/** Hộp bán một gói cho khách: chọn gói, nhập họ tên, số điện thoại và số tiền đã thu */
export function SellPackageDialog({ plans }: { plans: CourtPackagePlan[] }) {
  const active = plans.filter((plan) => plan.isActive);
  const [open, setOpen] = useState(false);
  const [planId, setPlanId] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [paid, setPaid] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const plan = active.find((item) => String(item.id) === planId);

  const submit = async () => {
    if (!plan) return setError("Chọn gói.");
    if (!name.trim() || !phone.trim()) return setError("Nhập họ tên và số điện thoại.");
    const money = paid.trim() === "" ? undefined : num(paid);
    if (money === null) return setError("Số tiền đã thu là số nguyên.");
    setPending(true);
    setError("");
    const result: Result | null = await sellCourtPackage({
      planId: plan.id,
      buyerName: name.trim(),
      buyerPhone: phone.trim(),
      ...(money !== undefined ? { pricePaid: money } : {}),
    }).catch(() => null);
    setPending(false);
    if (!result) return setError("Không bán được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
    setName("");
    setPhone("");
    setPaid("");
  };

  return (
    <>
      <Button
        type="button"
        disabled={active.length === 0}
        onClick={() => setOpen(true)}
        className="h-11 rounded-full bg-foreground px-5 text-sm text-background hover:bg-foreground/90"
      >
        <Plus aria-hidden />
        Bán gói
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={`${brandFont.className} rounded-3xl`}>
          <DialogHeader>
            <DialogTitle>Bán gói cho khách</DialogTitle>
            <DialogDescription>
              Số điện thoại trùng khách đã đăng ký thì gói gắn vào tài khoản đó. Gói dùng được khi
              đặt sân theo số điện thoại.
            </DialogDescription>
          </DialogHeader>
          <SelectField
            label="Gói"
            value={planId}
            onChange={setPlanId}
            options={active.map((item) => ({
              value: String(item.id),
              label: `${item.name} · ${item.sessionsCount} buổi · ${item.courtName}`,
            }))}
          />
          <TextField label="Họ tên người mua" value={name} onChange={setName} maxLength={255} />
          <TextField label="Số điện thoại" inputMode="tel" value={phone} onChange={setPhone} />
          <TextField
            label="Đã thu"
            inputMode="numeric"
            suffix="đ"
            value={paid}
            onChange={setPaid}
            hint={
              plan
                ? `Để trống là thu đủ ${new Intl.NumberFormat("vi-VN").format(plan.price)} đ.`
                : undefined
            }
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" className="rounded-full">
                Đóng
              </Button>
            </DialogClose>
            <Button type="button" className="rounded-full" disabled={pending} onClick={submit}>
              {pending && <LoaderCircle aria-hidden className="animate-spin" />}
              Bán gói
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Giờ Việt Nam dạng `YYYY-MM-DDTHH:mm` cho ô nhập ngày giờ */
const toLocalInput = (iso: string | null) =>
  iso ? new Date(new Date(iso).getTime() + 7 * 3600_000).toISOString().slice(0, 16) : "";

/**
 * Sửa tay gói đã bán và xem lịch sử dùng (như `CustomerPackageResource` của 365sport): bù hoặc trừ buổi khi hệ thống trừ
 * nhầm hay khách dùng ngoài hệ thống, đổi hạn, sửa tên và số điện thoại. Trừ buổi khi đặt sân không cần sửa ở đây.
 */
export function SoldPackageActions({ pack }: { pack: CourtCustomerPackage }) {
  const [editOpen, setEditOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [name, setName] = useState(pack.buyerName);
  const [phone, setPhone] = useState(pack.buyerPhone);
  const [remaining, setRemaining] = useState(String(pack.sessionsRemaining));
  const [expires, setExpires] = useState(toLocalInput(pack.expiresAt));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<PackageRedemption[] | null | undefined>(undefined);

  const save = async () => {
    const left = num(remaining);
    if (!name.trim() || !phone.trim()) return setError("Nhập họ tên và số điện thoại.");
    if (left === null) return setError("Số buổi còn lại là số nguyên từ 0 trở lên.");
    setPending(true);
    setError("");
    const result = await saveSoldCourtPackage(pack.id, {
      buyerName: name.trim(),
      buyerPhone: phone.trim(),
      sessionsRemaining: left,
      expiresAt: expires ? new Date(`${expires}:00+07:00`).toISOString() : null,
    }).catch(() => null);
    setPending(false);
    if (!result) return setError("Không lưu được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setEditOpen(false);
  };

  const openHistory = () => {
    setHistoryOpen(true);
    setHistory(undefined);
    void loadPackageRedemptions(pack.id).then(setHistory);
  };

  return (
    <span className="flex items-center gap-1.5">
      <button
        type="button"
        aria-label={`Sửa gói của ${pack.buyerName}`}
        onClick={() => setEditOpen(true)}
        className="flex size-8 items-center justify-center rounded-full border hover:bg-muted"
      >
        <Pencil aria-hidden className="size-4" />
      </button>
      <button
        type="button"
        aria-label={`Lịch sử dùng gói của ${pack.buyerName}`}
        onClick={openHistory}
        className="flex size-8 items-center justify-center rounded-full border hover:bg-muted"
      >
        <History aria-hidden className="size-4" />
      </button>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className={`${brandFont.className} rounded-3xl`}>
          <DialogHeader>
            <DialogTitle>Sửa gói đã bán</DialogTitle>
            <DialogDescription>
              {pack.name} · {pack.courtName} · tổng {pack.sessionsTotal} buổi. Chỉ sửa số buổi khi
              cần bù hoặc trừ tay; dùng gói khi đặt sân tự trừ buổi.
            </DialogDescription>
          </DialogHeader>
          <TextField label="Tên khách hàng" value={name} onChange={setName} maxLength={150} />
          <TextField label="Số điện thoại" inputMode="tel" value={phone} onChange={setPhone} />
          <TextField
            label="Số buổi còn lại"
            inputMode="numeric"
            value={remaining}
            onChange={setRemaining}
            hint={`Từ 0 đến ${pack.sessionsTotal} (không vượt tổng số buổi của gói).`}
          />
          <TextField
            label="Hạn dùng"
            type="datetime-local"
            value={expires}
            onChange={setExpires}
            hint="Để trống là không hết hạn."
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
              type="button"
              disabled={pending}
              onClick={() => void save()}
              className="h-11 rounded-full bg-foreground text-background hover:bg-foreground/90"
            >
              {pending && <LoaderCircle aria-hidden className="animate-spin" />}
              Lưu
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent
          className={`${brandFont.className} max-h-[85dvh] overflow-y-auto rounded-3xl`}
        >
          <DialogHeader>
            <DialogTitle>Lịch sử dùng gói</DialogTitle>
            <DialogDescription>
              {pack.buyerName} · {pack.name} · còn {pack.sessionsRemaining}/{pack.sessionsTotal}{" "}
              buổi
            </DialogDescription>
          </DialogHeader>
          {history === undefined ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Đang tải...</p>
          ) : history === null ? (
            <p className="py-6 text-center text-sm text-destructive">Không tải được lịch sử.</p>
          ) : history.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Gói này chưa được dùng lượt nào.
            </p>
          ) : (
            <ul className="divide-y rounded-2xl border">
              {history.map((item) => (
                <li key={item.id} className="flex flex-col gap-0.5 px-4 py-3 text-sm">
                  <span className="flex items-center justify-between gap-3">
                    <span className="font-medium">Đơn {item.bookingCode}</span>
                    <span className="text-xs text-muted-foreground">
                      {new Date(item.redeemedAt).toLocaleString("vi-VN", {
                        timeZone: "Asia/Ho_Chi_Minh",
                      })}
                    </span>
                  </span>
                  <span className="text-muted-foreground">
                    {item.slot ? `${item.slot.label} · ${item.slot.date}` : "Không rõ khung giờ"}
                  </span>
                  {item.refunded && (
                    <span className="text-xs font-medium text-primary">Đã hoàn buổi</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
    </span>
  );
}
