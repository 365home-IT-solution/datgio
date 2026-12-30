"use client";

import { LoaderCircle, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { deleteMembershipTier, saveMembershipTier } from "@/app/admin/actions";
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
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { brandFont } from "@/config/fonts";
import type { MembershipTier } from "@/types/admin";
import { SelectField, TextField } from "./form-fields";

const digits = (text: string) => text.replace(/\D/g, "");

/**
 * Thêm hoặc sửa hạng thành viên: tên, mức chi tiêu để lên hạng và mã giảm giá riêng cấp cho khách khi vào hạng
 * (như MembershipTierResource của 365sport). Hạng có mức 0 là hạng khách mới được gán khi đăng ký.
 */
export type CouponOption = { id: number; code: string; name: string };

export function TierDialog({
  tier,
  coupons = [],
}: {
  tier: MembershipTier | null;
  coupons?: CouponOption[];
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(tier?.name ?? "");
  const [minSpending, setMinSpending] = useState(String(tier?.minSpending ?? 0));
  const [sortOrder, setSortOrder] = useState(String(tier?.sortOrder ?? 0));
  const [color, setColor] = useState(tier?.color ?? "#6B7280");
  const [description, setDescription] = useState(tier?.description ?? "");
  const [type, setType] = useState(tier?.welcomeCoupon.type ?? "percentage");
  const [value, setValue] = useState(String(tier?.welcomeCoupon.value ?? 0));
  const [prefix, setPrefix] = useState(tier?.welcomeCoupon.prefix ?? "");
  const [days, setDays] = useState(String(tier?.welcomeCoupon.days ?? 30));
  const [usageLimit, setUsageLimit] = useState(String(tier?.welcomeCoupon.usageLimit ?? 1));
  const [couponIds, setCouponIds] = useState<number[]>(tier?.couponIds ?? []);
  const [isActive, setIsActive] = useState(tier?.isActive ?? true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    setError("");
    const result = await saveMembershipTier(tier?.id ?? null, {
      name: name.trim(),
      description: description.trim() || null,
      color,
      sortOrder: Number(sortOrder) || 0,
      minSpending: Number(minSpending) || 0,
      welcomeCoupon: {
        prefix: prefix.trim() || null,
        type,
        value: Number(value) || 0,
        days: Number(days) || 0,
        usageLimit: usageLimit ? Number(usageLimit) : null,
      },
      couponIds,
      isActive,
    }).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không lưu được hạng. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
  };

  const remove = async () => {
    if (!tier || !window.confirm(`Xoá hạng ${tier.name}?`)) return;
    setSaving(true);
    setError("");
    const result = await deleteMembershipTier(tier.id).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không xoá được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setName(tier?.name ?? "");
          setMinSpending(String(tier?.minSpending ?? 0));
          setSortOrder(String(tier?.sortOrder ?? 0));
          setColor(tier?.color ?? "#6B7280");
          setDescription(tier?.description ?? "");
          setType(tier?.welcomeCoupon.type ?? "percentage");
          setValue(String(tier?.welcomeCoupon.value ?? 0));
          setPrefix(tier?.welcomeCoupon.prefix ?? "");
          setDays(String(tier?.welcomeCoupon.days ?? 30));
          setUsageLimit(String(tier?.welcomeCoupon.usageLimit ?? 1));
          setCouponIds(tier?.couponIds ?? []);
          setIsActive(tier?.isActive ?? true);
        }
        setOpen(next);
        setError("");
      }}
    >
      <DialogTrigger asChild>
        {tier ? (
          <Button
            type="button"
            variant="outline"
            className="h-9 rounded-full px-3 text-sm"
            aria-label={`Sửa hạng ${tier.name}`}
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
            Thêm hạng
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className={`${brandFont.className} max-h-[90dvh] overflow-y-auto sm:max-w-xl`}>
        <DialogHeader>
          <DialogTitle>{tier ? "Sửa hạng thành viên" : "Thêm hạng thành viên"}</DialogTitle>
          <DialogDescription>
            Khách tự lên hạng khi tổng chi tiêu (đơn đủ tiền) đạt mức bên dưới. Mức 0 là hạng khách
            mới nhận khi đăng ký.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <TextField label="Tên hạng" value={name} onChange={setName} maxLength={100} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Chi tiêu tối thiểu (₫)"
              inputMode="numeric"
              value={minSpending}
              onChange={(next) => setMinSpending(digits(next))}
            />
            <TextField
              label="Thứ tự hiển thị"
              inputMode="numeric"
              value={sortOrder}
              onChange={(next) => setSortOrder(digits(next))}
            />
          </div>
          <TextField
            label="Màu (#RRGGBB)"
            value={color}
            onChange={setColor}
            maxLength={7}
            hint="Dùng làm màu nhãn hạng, ví dụ #6B7280."
          />
          <TextField label="Mô tả" value={description} onChange={setDescription} maxLength={500} />
          <p className="text-sm font-medium">Mã giảm giá cấp khi khách vào hạng</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="Loại giảm"
              value={type}
              onChange={(next) => setType(next === "fixed" ? "fixed" : "percentage")}
              options={[
                { value: "percentage", label: "Phần trăm (%)" },
                { value: "fixed", label: "Số tiền (₫)" },
              ]}
            />
            <TextField
              label={type === "percentage" ? "Giá trị (%)" : "Giá trị (₫)"}
              inputMode="numeric"
              value={value}
              onChange={(next) => setValue(digits(next))}
              hint="Để 0 nếu hạng này không cấp mã."
            />
            <TextField
              label="Tiền tố mã"
              value={prefix}
              onChange={(next) => setPrefix(next.replace(/[^A-Za-z0-9]/g, "").toUpperCase())}
              maxLength={20}
              hint="Bỏ trống thì dùng tên hạng."
            />
            <TextField
              label="Hạn dùng (ngày)"
              inputMode="numeric"
              value={days}
              onChange={(next) => setDays(digits(next))}
              hint="0 là không hết hạn."
            />
            <TextField
              label="Số lần dùng"
              inputMode="numeric"
              value={usageLimit}
              onChange={(next) => setUsageLimit(digits(next))}
              hint="Bỏ trống là không giới hạn."
            />
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium">Mã giảm giá gắn thêm cho hạng</p>
            <p className="text-xs text-muted-foreground">
              Chọn các mã có sẵn (tạo ở mục Mã giảm giá). Mọi khách đang giữ hạng này, kể cả khách
              có từ trước, được phát các mã đã chọn; khách lên hạng sau này cũng nhận.
            </p>
            {coupons.length === 0 ? (
              <p className="text-sm text-muted-foreground">Chưa có mã giảm giá nào.</p>
            ) : (
              <ul className="flex max-h-48 flex-col gap-1 overflow-y-auto rounded-xl border p-2">
                {coupons.map((coupon) => (
                  <li key={coupon.id}>
                    <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-muted">
                      <Checkbox
                        checked={couponIds.includes(coupon.id)}
                        onCheckedChange={(checked) =>
                          setCouponIds((list) =>
                            checked === true
                              ? [...new Set([...list, coupon.id])]
                              : list.filter((item) => item !== coupon.id),
                          )
                        }
                      />
                      <span className="min-w-0 truncate">
                        <span className="font-mono">{coupon.code}</span> {coupon.name}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <label className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm">
            Hạng đang áp dụng
            <Switch checked={isActive} onCheckedChange={setIsActive} />
          </label>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            {tier && (
              <Button
                type="button"
                variant="ghost"
                className="h-11 rounded-full text-destructive sm:mr-auto"
                disabled={saving}
                onClick={() => void remove()}
              >
                Xoá hạng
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
              Lưu hạng
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
