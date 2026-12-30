"use client";

import { LoaderCircle, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { deleteSubscriptionPlan, saveSubscriptionPlan } from "@/app/admin/actions";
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
import { Switch } from "@/components/ui/switch";
import { brandFont } from "@/config/fonts";
import type { SubscriptionPlan } from "@/types/admin";
import { TextField } from "./form-fields";

const digits = (text: string) => text.replace(/\D/g, "");
const PERIODS = [3, 6, 9, 12] as const;

/**
 * Thêm hoặc sửa gói dịch vụ của đối tác (như PartnerPlanResource của 365sport): giá một kỳ, số tháng mỗi kỳ, số tháng
 * dùng thử khi duyệt và % ưu đãi khi mua nhiều kỳ một lần. Giá 0 là gói chưa cấu hình phí (đối tác gửi yêu cầu).
 */
export function PlanDialog({ plan }: { plan: SubscriptionPlan | null }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(plan?.name ?? "");
  const [description, setDescription] = useState(plan?.description ?? "");
  const [price, setPrice] = useState(String(plan?.priceVnd ?? 0));
  const [periodMonths, setPeriodMonths] = useState(String(plan?.periodMonths ?? 1));
  const [trialMonths, setTrialMonths] = useState(String(plan?.trialMonths ?? 0));
  const [sortOrder, setSortOrder] = useState(String(plan?.sortOrder ?? 0));
  const [discounts, setDiscounts] = useState<Record<string, string>>(
    Object.fromEntries(
      PERIODS.map((p) => [String(p), String(plan?.periodDiscounts[String(p)] ?? 0)]),
    ),
  );
  const [slug, setSlug] = useState(plan?.slug ?? "");
  // Ô nhập giá trang landing đang ẩn vì tính năng chưa có; giữ nguyên giá đã lưu khi sửa gói
  const [landingPrice] = useState(
    plan?.landingAddonPrice != null ? String(plan.landingAddonPrice) : "",
  );
  const [extras, setExtras] = useState((plan?.extraFeatures ?? []).join("\n"));
  const [isHighlighted, setIsHighlighted] = useState(plan?.isHighlighted ?? false);
  const [isDefault, setIsDefault] = useState(plan?.isDefault ?? false);
  const [isActive, setIsActive] = useState(plan?.isActive ?? true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // Mỗi lần mở lại hộp thoại, các ô về giá trị gốc của gói (gói mới thì để trống) thay vì giữ lần nhập trước
  const reset = () => {
    setName(plan?.name ?? "");
    setDescription(plan?.description ?? "");
    setPrice(String(plan?.priceVnd ?? 0));
    setPeriodMonths(String(plan?.periodMonths ?? 1));
    setTrialMonths(String(plan?.trialMonths ?? 0));
    setSortOrder(String(plan?.sortOrder ?? 0));
    setDiscounts(
      Object.fromEntries(
        PERIODS.map((p) => [String(p), String(plan?.periodDiscounts[String(p)] ?? 0)]),
      ),
    );
    setSlug(plan?.slug ?? "");
    setExtras((plan?.extraFeatures ?? []).join("\n"));
    setIsHighlighted(plan?.isHighlighted ?? false);
    setIsDefault(plan?.isDefault ?? false);
    setIsActive(plan?.isActive ?? true);
  };

  const submit = async () => {
    setSaving(true);
    setError("");
    const result = await saveSubscriptionPlan(plan?.id ?? null, {
      name: name.trim(),
      slug: slug.trim() || null,
      isHighlighted,
      extraFeatures: extras
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
      landingAddonPrice: landingPrice ? Number(landingPrice) : null,
      description: description.trim() || null,
      priceVnd: Number(price) || 0,
      periodMonths: Number(periodMonths) || 1,
      trialMonths: Number(trialMonths) || 0,
      periodDiscounts: Object.fromEntries(
        Object.entries(discounts).map(([key, value]) => [key, Number(value) || 0]),
      ),
      isDefault,
      isActive,
      sortOrder: Number(sortOrder) || 0,
    }).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không lưu được gói. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
  };

  const remove = async () => {
    if (!plan || !window.confirm(`Xoá gói ${plan.name}?`)) return;
    setSaving(true);
    setError("");
    const result = await deleteSubscriptionPlan(plan.id).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không xoá được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) reset();
        setOpen(next);
        setError("");
      }}
    >
      <DialogTrigger asChild>
        {plan ? (
          <Button
            type="button"
            variant="outline"
            className="h-9 rounded-full px-3 text-sm"
            aria-label={`Sửa gói ${plan.name}`}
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
            Thêm gói
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className={`${brandFont.className} max-h-[90dvh] overflow-y-auto sm:max-w-xl`}>
        <DialogHeader>
          <DialogTitle>{plan ? "Sửa gói dịch vụ" : "Thêm gói dịch vụ"}</DialogTitle>
          <DialogDescription>
            Đối tác mua theo 1, 3, 6, 9 hoặc 12 kỳ một lần. Giá 0 là gói chưa cấu hình phí.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <TextField label="Tên gói" value={name} onChange={setName} maxLength={255} />
          <TextField
            label="Slug (mã gói)"
            value={slug}
            onChange={setSlug}
            maxLength={50}
            hint="Chữ thường, số, gạch ngang. Để trống thì tự sinh từ tên."
          />
          <TextField label="Mô tả" value={description} onChange={setDescription} maxLength={2000} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Giá một kỳ (₫)"
              inputMode="numeric"
              value={price}
              onChange={(next) => setPrice(digits(next))}
            />
            <TextField
              label="Số tháng mỗi kỳ"
              inputMode="numeric"
              value={periodMonths}
              onChange={(next) => setPeriodMonths(digits(next))}
            />
            <TextField
              label="Tháng dùng thử khi duyệt"
              inputMode="numeric"
              value={trialMonths}
              onChange={(next) => setTrialMonths(digits(next))}
              hint="0 là dùng mặc định 1 tháng."
            />
            <TextField
              label="Thứ tự hiển thị"
              inputMode="numeric"
              value={sortOrder}
              onChange={(next) => setSortOrder(digits(next))}
            />
          </div>
          <p className="text-sm font-medium">Ưu đãi khi mua nhiều kỳ (%)</p>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {PERIODS.map((periods) => (
              <TextField
                key={periods}
                label={`${periods} kỳ`}
                inputMode="numeric"
                value={discounts[String(periods)] ?? "0"}
                onChange={(next) =>
                  setDiscounts((current) => ({ ...current, [String(periods)]: digits(next) }))
                }
              />
            ))}
          </div>
          <label className="flex flex-col gap-1.5 text-sm">
            Tính năng quảng cáo thêm (mỗi dòng một mục)
            <textarea
              value={extras}
              onChange={(event) => setExtras(event.target.value)}
              rows={4}
              className="rounded-xl border bg-background px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
          <label className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm">
            Gói nổi bật
            <Switch checked={isHighlighted} onCheckedChange={setIsHighlighted} />
          </label>
          <label className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm">
            Gói mặc định cho đăng ký mới
            <Switch checked={isDefault} onCheckedChange={setIsDefault} />
          </label>
          <label className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm">
            Đang bán
            <Switch checked={isActive} onCheckedChange={setIsActive} />
          </label>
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
                className="h-11 rounded-full text-destructive sm:mr-auto"
                disabled={saving}
                onClick={() => void remove()}
              >
                Xoá gói
              </Button>
            )}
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
              Lưu gói
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
