"use client";

import { Bell, ChevronRight, LoaderCircle, Plus, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  boardQuickInfo,
  boardSaveNote,
  boardSavePricing,
  boardUnitPricing,
  boardUnitStats,
} from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { routes } from "@/constants/routes";
import { brandFont } from "@/config/fonts";
import { formatDay, formatRange } from "@/features/admin/court-booking";
import { formatMoney } from "@/features/admin/format";
import type { BoardOrder, BoardPricing, BoardQuick, BoardStats } from "@/types/admin";
import { StatusPill } from "./list-ui";

const CONTENT = `${brandFont.className} max-h-[90dvh] overflow-y-auto`;

const TONE: Record<string, "warn" | "good" | "dark" | "bad" | "neutral"> = {
  pending: "warn",
  confirmed: "good",
  completed: "dark",
  cancelled: "bad",
  no_show: "neutral",
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-sm font-medium">{children}</span>
    </div>
  );
}

/** Thông tin nhanh của một đơn: khách, ghi chú sửa tại chỗ, các khung giờ và tổng thanh toán */
export function BoardOrderDialog({
  bookingId,
  onClose,
  onNoteSaved,
}: {
  bookingId: number | null;
  onClose: () => void;
  onNoteSaved: (id: number, hasNote: boolean) => void;
}) {
  const [info, setInfo] = useState<BoardQuick | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (bookingId === null) return;
    let alive = true;
    void boardQuickInfo(bookingId)
      .then((result) => {
        if (!alive) return;
        if (result.ok) setInfo(result.data);
        else setError(result.message);
      })
      .catch(() => alive && setError("Không tải được thông tin đơn."));
    return () => {
      alive = false;
    };
  }, [bookingId]);

  const save = async () => {
    if (!info) return;
    setSaving(true);
    const result = await boardSaveNote(info.id, draft).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không lưu được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setError("");
    setInfo({ ...info, description: result.data.description });
    setEditing(false);
    onNoteSaved(info.id, Boolean(result.data.description));
  };

  const discount = info ? info.couponDiscount + info.promotionDiscount + info.systemDiscount : 0;

  return (
    <Dialog open={bookingId !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={`${CONTENT} sm:max-w-3xl`}>
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            Thông tin đơn
            {info && (
              <StatusPill tone={TONE[info.status] ?? "neutral"}>
                {info.statusLabel} · #{info.code}
              </StatusPill>
            )}
            {info?.description && (
              <span className="text-warning-foreground flex items-center gap-1 text-xs font-normal">
                <Bell aria-hidden className="size-3.5" />
                Có ghi chú
              </span>
            )}
          </DialogTitle>
          <DialogDescription>
            {info ? `${info.courtName}${info.teamName ? ` · ${info.teamName}` : ""}` : "Đang tải…"}
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {!info && !error && (
          <LoaderCircle aria-label="Đang tải" className="mx-auto my-8 animate-spin" />
        )}
        {info && (
          <div className="grid gap-6 md:grid-cols-2">
            <div className="flex flex-col gap-4">
              <Field label="Khách hàng">{info.buyerName}</Field>
              <Field label="Số điện thoại">
                <a href={`tel:${info.buyerPhone}`} className="hover:underline">
                  {info.buyerPhone}
                </a>
              </Field>
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Ghi chú</span>
                  {!editing && (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-8 rounded-full px-3 text-xs"
                      onClick={() => {
                        setDraft(info.description ?? "");
                        setEditing(true);
                      }}
                    >
                      Sửa
                    </Button>
                  )}
                </div>
                {editing ? (
                  <>
                    <Textarea
                      aria-label="Ghi chú của đơn"
                      rows={3}
                      maxLength={500}
                      value={draft}
                      onChange={(event) => setDraft(event.target.value)}
                      className="rounded-xl"
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="h-9 rounded-full px-4 text-sm"
                        onClick={() => setEditing(false)}
                      >
                        Huỷ
                      </Button>
                      <Button
                        type="button"
                        disabled={saving}
                        className="h-9 rounded-full bg-foreground px-4 text-sm text-background hover:bg-foreground/90"
                        onClick={() => void save()}
                      >
                        {saving && <LoaderCircle aria-hidden className="animate-spin" />}
                        Lưu
                      </Button>
                    </div>
                  </>
                ) : (
                  <p className="text-sm whitespace-pre-line">{info.description || "—"}</p>
                )}
              </div>
              <Button
                asChild
                className="h-10 self-start rounded-full bg-foreground px-5 text-background hover:bg-foreground/90"
              >
                <Link prefetch={false} href={routes.adminCourtBooking(info.id)}>
                  Xem chi tiết đơn
                  <ChevronRight aria-hidden />
                </Link>
              </Button>
            </div>
            <div className="flex flex-col gap-4 rounded-2xl bg-muted/50 p-4">
              <ul className="flex flex-col gap-1.5 text-sm">
                {info.slots.map((slot, index) => (
                  <li key={index} className="flex items-baseline justify-between gap-3">
                    <span>
                      {slot.unitName} · {formatDay(slot.date)} ·{" "}
                      {formatRange(slot.startMinute, slot.endMinute)}
                    </span>
                    <span className="tabular-nums">{formatMoney(slot.price)}</span>
                  </li>
                ))}
              </ul>
              <dl className="flex flex-col gap-1.5 border-t pt-3 text-sm">
                {discount > 0 && (
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Đã giảm</dt>
                    <dd className="tabular-nums">−{formatMoney(discount)}</dd>
                  </div>
                )}
                {info.extraAmount > 0 && (
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Phát sinh</dt>
                    <dd className="tabular-nums">{formatMoney(info.extraAmount)}</dd>
                  </div>
                )}
                <div className="flex justify-between font-semibold">
                  <dt>Tổng thanh toán</dt>
                  <dd className="tabular-nums">{formatMoney(info.totalAmount)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Đã thu</dt>
                  <dd className="tabular-nums">{formatMoney(info.paidAmount)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Còn phải thu</dt>
                  <dd className="tabular-nums">{formatMoney(info.remaining)}</dd>
                </div>
              </dl>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Danh sách đơn đang chơi và đơn hôm nay, mở từ nút đếm ở đầu khối */
export function BoardSegmentDialog({
  open,
  onClose,
  rows,
  onOpenOrder,
}: {
  open: boolean;
  onClose: () => void;
  rows: { unitName: string; courtName: string; order: BoardOrder }[];
  onOpenOrder: (id: number) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className={`${CONTENT} sm:max-w-2xl`}>
        <DialogHeader>
          <DialogTitle>Đang chơi và hôm nay</DialogTitle>
          <DialogDescription>{rows.length} đơn. Bấm một đơn để xem nhanh.</DialogDescription>
        </DialogHeader>
        {rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Không có đơn nào.</p>
        ) : (
          <ul className="flex flex-col divide-y">
            {rows.map(({ unitName, courtName, order }) => (
              <li key={`${order.bookingId}-${unitName}`}>
                <button
                  type="button"
                  onClick={() => onOpenOrder(order.bookingId)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-2 py-3 text-left hover:bg-muted/70"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">
                      {order.buyerName} · #{order.code}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {courtName} · {unitName} · {order.checkin}, {order.slotLabels}
                    </span>
                  </span>
                  <StatusPill tone={order.segment === "active" ? "good" : "neutral"}>
                    {order.segment === "active" ? "Đang chơi" : "Hôm nay"}
                  </StatusPill>
                </button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

const MONTHS = ["T1", "T2", "T3", "T4", "T5", "T6", "T7", "T8", "T9", "T10", "T11", "T12"];

/** Thống kê sân chơi: tổng doanh thu và số đơn, doanh thu theo tháng của một năm, tần suất đặt từng khung giờ */
export function BoardStatsDialog({
  unit,
  onClose,
}: {
  unit: { id: number; name: string; editHref: string } | null;
  onClose: () => void;
}) {
  const [stats, setStats] = useState<BoardStats | null>(null);
  const [error, setError] = useState("");
  const [year, setYear] = useState<number | undefined>(undefined);

  useEffect(() => {
    if (!unit) return;
    let alive = true;
    void boardUnitStats(unit.id, year)
      .then((result) => {
        if (!alive) return;
        if (result.ok) setStats(result.data);
        else setError(result.message);
      })
      .catch(() => alive && setError("Không tải được dữ liệu."));
    return () => {
      alive = false;
    };
  }, [unit, year]);

  const peak = Math.max(1, ...(stats?.slotFrequency.map((item) => item.count) ?? [1]));
  return (
    <Dialog open={unit !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={`${CONTENT} sm:max-w-3xl`}>
        <DialogHeader>
          <DialogTitle>Thống kê {unit?.name}</DialogTitle>
          <DialogDescription>
            Tính theo đơn đã xác nhận và hoàn thành của sân chơi này.
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {!stats && !error && (
          <LoaderCircle aria-label="Đang tải" className="mx-auto my-8 animate-spin" />
        )}
        {stats && (
          <div className="flex flex-col gap-6">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl bg-muted/50 p-4">
                <p className="text-xs text-muted-foreground">Tổng doanh thu (mọi thời điểm)</p>
                <p className="text-2xl font-semibold tabular-nums">
                  {formatMoney(stats.totalRevenue)}
                </p>
              </div>
              <div className="rounded-2xl bg-muted/50 p-4">
                <p className="text-xs text-muted-foreground">Đơn thành công (mọi thời điểm)</p>
                <p className="text-2xl font-semibold tabular-nums">{stats.totalOrders} đơn</p>
              </div>
            </div>

            <section aria-label="Doanh thu theo tháng" className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold">Doanh thu theo tháng</h3>
                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                  Năm
                  <select
                    value={stats.year}
                    onChange={(event) => setYear(Number(event.target.value))}
                    className="h-9 rounded-full border bg-background px-3 text-sm text-foreground"
                  >
                    {stats.availableYears.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={stats.monthly.map((amount, index) => ({ month: MONTHS[index], amount }))}
                    margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
                  >
                    <CartesianGrid vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={12} />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      fontSize={12}
                      width={44}
                      tickFormatter={(value: number) =>
                        value >= 1e6
                          ? `${value / 1e6}tr`
                          : value >= 1e3
                            ? `${value / 1e3}k`
                            : String(value)
                      }
                    />
                    <Tooltip
                      formatter={(value) => formatMoney(Number(value))}
                      labelFormatter={(label) => `Tháng ${String(label).slice(1)}/${stats.year}`}
                    />
                    <Bar
                      dataKey="amount"
                      name="Doanh thu"
                      fill="var(--color-primary)"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section aria-label="Tần suất đặt theo khung giờ" className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">Tần suất đặt theo khung giờ</h3>
              {stats.slotFrequency.length === 0 ? (
                <p className="text-sm text-muted-foreground">Chưa có lượt đặt nào.</p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {stats.slotFrequency.map((item) => (
                    <li
                      key={item.label}
                      className="grid grid-cols-[7.5rem_minmax(0,1fr)_2.5rem] items-center gap-3 text-sm"
                    >
                      <span className="tabular-nums">{item.label}</span>
                      <span className="h-3 overflow-hidden rounded-full bg-muted">
                        <span
                          className="block h-full rounded-full bg-primary"
                          style={{ width: `${(item.count / peak) * 100}%` }}
                        />
                      </span>
                      <span className="text-right tabular-nums">{item.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {unit && (
              <Button
                asChild
                className="h-10 self-start rounded-full bg-foreground px-5 text-background hover:bg-foreground/90"
              >
                <Link prefetch={false} href={unit.editHref}>
                  Xem chi tiết sân
                </Link>
              </Button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

type PricingForm = {
  fullBookingDiscount: string;
  bulk: { slots: string; discount: string }[];
  slots: { id: number; price: string; promotionIds: number[] }[];
};

const toForm = (data: BoardPricing): PricingForm => ({
  fullBookingDiscount: data.fullBookingDiscount ?? "",
  bulk: data.bulkDiscountRules.map((rule) => ({
    slots: String(rule.slots),
    discount: String(rule.discount),
  })),
  slots: data.slots.map((slot) => ({
    id: slot.id,
    price: String(slot.price),
    promotionIds: slot.promotions.map((promo) => promo.id),
  })),
});

/** Giá sân chơi: giá từng khung giờ, giảm khi đặt cả ngày, giảm theo số khung và khuyến mãi gắn vào từng khung */
export function BoardPricingDialog({
  unit,
  onClose,
  onSaved,
}: {
  unit: { id: number; name: string; pricesHref: string } | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [data, setData] = useState<BoardPricing | null>(null);
  const [form, setForm] = useState<PricingForm | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!unit) return;
    let alive = true;
    void boardUnitPricing(unit.id)
      .then((result) => {
        if (!alive) return;
        if (result.ok) {
          setData(result.data);
          setForm(toForm(result.data));
        } else setError(result.message);
      })
      .catch(() => alive && setError("Không tải được thông tin giá sân."));
    return () => {
      alive = false;
    };
  }, [unit]);

  const save = useCallback(async () => {
    if (!unit || !form) return;
    setSaving(true);
    setError("");
    setStatus("");
    const result = await boardSavePricing(unit.id, {
      fullBookingDiscount: form.fullBookingDiscount.trim() || null,
      bulkDiscountRules: form.bulk
        .map((rule) => ({ slots: Number(rule.slots), discount: Number(rule.discount) }))
        .filter((rule) => rule.slots >= 2 && Number.isFinite(rule.discount) && rule.discount >= 0),
      slots: form.slots.map((slot) => ({
        id: slot.id,
        price: Number(slot.price.replace(/[^\d]/g, "")) || 0,
        promotionIds: slot.promotionIds,
      })),
    }).catch(() => null);
    setSaving(false);
    if (!result) return setError("Lưu thất bại, thử lại.");
    if (!result.ok) return setError(result.message);
    setData(result.data);
    setForm(toForm(result.data));
    setStatus("Đã lưu");
    onSaved();
  }, [unit, form, onSaved]);

  return (
    <Dialog open={unit !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={`${CONTENT} sm:max-w-3xl`}>
        <DialogHeader>
          <DialogTitle>Giá sân {unit?.name}</DialogTitle>
          <DialogDescription>
            Sửa giá, giảm giá và gắn khuyến mãi cho từng khung giờ. Bảng giá nâng cao theo ngày sửa
            ở trang Bảng giá.
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {!form && !error && (
          <LoaderCircle aria-label="Đang tải" className="mx-auto my-8 animate-spin" />
        )}
        {data && form && (
          <form
            className="flex flex-col gap-6"
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <div className="grid gap-6 md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
              <div className="flex flex-col gap-4">
                <label className="flex flex-col gap-1.5 text-sm">
                  <span className="font-medium">Giảm giá full sân</span>
                  <Input
                    value={form.fullBookingDiscount}
                    placeholder="VD: 10% hoặc 50000"
                    onChange={(event) =>
                      setForm({ ...form, fullBookingDiscount: event.target.value })
                    }
                    className="h-11 rounded-xl"
                  />
                  <span className="text-xs text-muted-foreground">
                    Áp dụng khi khách đặt đủ mọi khung giờ trong ngày.
                  </span>
                </label>
                <div className="flex flex-col gap-2 text-sm">
                  <span className="font-medium">Giảm theo số khung</span>
                  {form.bulk.map((rule, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <Input
                        type="number"
                        min={2}
                        aria-label="Số khung"
                        placeholder="Số khung"
                        value={rule.slots}
                        onChange={(event) =>
                          setForm({
                            ...form,
                            bulk: form.bulk.map((item, i) =>
                              i === index ? { ...item, slots: event.target.value } : item,
                            ),
                          })
                        }
                        className="h-10 w-24 rounded-xl"
                      />
                      <span className="text-muted-foreground">khung</span>
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        aria-label="Phần trăm giảm"
                        placeholder="%"
                        value={rule.discount}
                        onChange={(event) =>
                          setForm({
                            ...form,
                            bulk: form.bulk.map((item, i) =>
                              i === index ? { ...item, discount: event.target.value } : item,
                            ),
                          })
                        }
                        className="h-10 w-20 rounded-xl"
                      />
                      <span className="text-muted-foreground">%</span>
                      <Button
                        type="button"
                        variant="outline"
                        aria-label="Xoá mức giảm"
                        className="size-9 rounded-full p-0"
                        onClick={() =>
                          setForm({ ...form, bulk: form.bulk.filter((_, i) => i !== index) })
                        }
                      >
                        <X aria-hidden />
                      </Button>
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9 self-start rounded-full px-3 text-sm"
                    onClick={() =>
                      setForm({ ...form, bulk: [...form.bulk, { slots: "", discount: "" }] })
                    }
                  >
                    <Plus aria-hidden />
                    Thêm mức
                  </Button>
                </div>
              </div>

              <div className="flex flex-col gap-3">
                <h3 className="text-sm font-semibold">Khung giờ, giá và khuyến mãi</h3>
                {data.slots.length === 0 && (
                  <p className="text-sm text-muted-foreground">Sân chưa khai báo khung giờ nào.</p>
                )}
                {data.slots.map((slot, index) => {
                  const row = form.slots[index];
                  const attached = row.promotionIds.map((id) => {
                    const known = slot.promotions.find((promo) => promo.id === id);
                    const option = data.availablePromotions.find((promo) => promo.id === id);
                    return {
                      id,
                      name: known?.name ?? option?.name ?? `#${id}`,
                      inactive: known ? !known.isCurrent : false,
                    };
                  });
                  return (
                    <div key={slot.id} className="flex flex-col gap-2 rounded-2xl border p-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm font-medium tabular-nums">
                          {slot.label}
                          {slot.overnight ? " (qua đêm)" : ""}
                        </span>
                        <span className="flex items-center gap-1.5 text-sm">
                          <Input
                            inputMode="numeric"
                            aria-label={`Giá ${slot.label}`}
                            value={row.price}
                            onChange={(event) =>
                              setForm({
                                ...form,
                                slots: form.slots.map((item, i) =>
                                  i === index ? { ...item, price: event.target.value } : item,
                                ),
                              })
                            }
                            className="h-10 w-32 rounded-xl text-right tabular-nums"
                          />
                          đ
                        </span>
                      </div>
                      {attached.length > 0 && (
                        <ul className="flex flex-wrap gap-1.5">
                          {attached.map((promo) => (
                            <li
                              key={promo.id}
                              className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs ${
                                promo.inactive
                                  ? "bg-muted text-muted-foreground"
                                  : "bg-primary/10 text-primary"
                              }`}
                            >
                              {promo.name}
                              {promo.inactive && " (chưa hiệu lực)"}
                              <button
                                type="button"
                                aria-label={`Gỡ khuyến mãi ${promo.name}`}
                                onClick={() =>
                                  setForm({
                                    ...form,
                                    slots: form.slots.map((item, i) =>
                                      i === index
                                        ? {
                                            ...item,
                                            promotionIds: item.promotionIds.filter(
                                              (id) => id !== promo.id,
                                            ),
                                          }
                                        : item,
                                    ),
                                  })
                                }
                              >
                                <X aria-hidden className="size-3" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                      <select
                        aria-label={`Gắn khuyến mãi cho ${slot.label}`}
                        value=""
                        onChange={(event) => {
                          const id = Number(event.target.value);
                          if (!id || row.promotionIds.includes(id)) return;
                          setForm({
                            ...form,
                            slots: form.slots.map((item, i) =>
                              i === index
                                ? { ...item, promotionIds: [...item.promotionIds, id] }
                                : item,
                            ),
                          });
                        }}
                        className="h-9 rounded-xl border bg-background px-3 text-sm"
                      >
                        <option value="">+ Gắn khuyến mãi…</option>
                        {data.availablePromotions
                          .filter((promo) => !row.promotionIds.includes(promo.id))
                          .map((promo) => (
                            <option key={promo.id} value={promo.id}>
                              {promo.name}
                            </option>
                          ))}
                      </select>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
              {unit && (
                <Link prefetch={false} href={unit.pricesHref} className="text-sm underline">
                  Mở bảng giá nâng cao (theo ngày, theo mẫu)
                </Link>
              )}
              <span className="flex items-center gap-3">
                {status && <span className="text-sm text-muted-foreground">{status}</span>}
                <Button
                  type="submit"
                  disabled={saving}
                  className="h-11 rounded-full bg-foreground px-6 text-background hover:bg-foreground/90"
                >
                  {saving && <LoaderCircle aria-hidden className="animate-spin" />}
                  Lưu thay đổi
                </Button>
              </span>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
