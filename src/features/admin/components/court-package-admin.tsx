"use client";

import { LoaderCircle, Pencil, Plus, Power, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  deleteCourtPackagePlan,
  saveCourtPackagePlan,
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
import type { CourtPackagePlan } from "@/types/admin";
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
      <span onClick={() => setOpen(true)} className="contents">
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

/** Bật tắt và xoá một gói bán sẵn */
export function PlanRowActions({ plan }: { plan: CourtPackagePlan }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const run = async (call: () => Promise<Result>) => {
    setPending(true);
    setError("");
    const result = await call().catch(() => null);
    setPending(false);
    if (!result) setError("Không thực hiện được.");
    else if (!result.ok) setError(result.message);
  };
  return (
    <span className="flex flex-col items-end gap-1">
      <span className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="rounded-full"
          disabled={pending}
          onClick={() =>
            run(() =>
              saveCourtPackagePlan(plan.id, {
                courtId: plan.courtId,
                unitIds: plan.unitIds,
                name: plan.name,
                sessionsCount: plan.sessionsCount,
                price: plan.price,
                validityDays: plan.validityDays,
                isActive: !plan.isActive,
              }),
            )
          }
        >
          <Power aria-hidden />
          {plan.isActive ? "Tắt" : "Bật"}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          className="rounded-full"
          disabled={pending}
          aria-label={`Xoá ${plan.name}`}
          onClick={() => run(() => deleteCourtPackagePlan(plan.id))}
        >
          <Trash2 aria-hidden />
        </Button>
      </span>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </span>
  );
}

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
