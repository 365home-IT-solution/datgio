"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { removeCourtBlock, saveCourtBlock } from "@/app/admin/actions";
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
import { brandFont } from "@/config/fonts";
import { formatDay, formatRange } from "@/features/admin/court-booking";
import { toText } from "@/features/admin/format";
import type { CourtBlock } from "@/types/admin";
import { SelectField, SwitchRow, TextField } from "./form-fields";

const toMinute = (clock: string) => {
  const [hour, minute] = clock.split(":").map(Number);
  return hour * 60 + minute;
};

const Alert = ({ children }: { children: string }) =>
  children ? (
    <p role="alert" className="text-sm text-destructive">
      {children}
    </p>
  ) : null;

/**
 * Khoá khung giờ / đóng sân tạm (bảo trì) của một cơ sở: danh sách khoá đang có kèm nút mở lại, và form khoá một khoảng
 * giờ của một sân chơi (hoặc mọi sân chơi) trong một khoảng ngày. Khoá hết hạn được backend tự dọn.
 */
export function CourtBlockPanel({
  courtId,
  units,
  blocks,
  today,
  defaultDate,
}: {
  courtId: number;
  units: { id: number; name: string }[];
  blocks: CourtBlock[];
  today: string;
  defaultDate: string;
}) {
  return (
    <section
      aria-labelledby="blocks-heading"
      className="flex flex-col gap-3 rounded-3xl bg-background p-4 md:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="blocks-heading" className="text-base font-semibold">
            Khoá khung giờ, đóng sân tạm
          </h2>
          <p className="text-sm text-muted-foreground">
            Khung giờ đang khoá không đặt được. Đơn đã đặt trước đó không bị huỷ.
          </p>
        </div>
        <BlockForm
          courtId={courtId}
          units={units}
          today={today}
          defaultDate={defaultDate < today ? today : defaultDate}
        />
      </div>
      {blocks.length === 0 ? (
        <p className="rounded-2xl bg-muted/60 p-4 text-sm text-muted-foreground">
          Chưa có khoá nào. Cơ sở đang nhận đặt bình thường.
        </p>
      ) : (
        <ul className="flex flex-col divide-y">
          {blocks.map((block) => (
            <li key={block.id} className="flex flex-wrap items-center gap-3 py-3">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">
                  {block.unitName ?? "Tất cả sân chơi"} ·{" "}
                  {block.dateFrom === block.dateTo
                    ? formatDay(block.dateFrom)
                    : `${formatDay(block.dateFrom)} đến ${formatDay(block.dateTo)}`}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {block.startMinute === 0 && block.endMinute === 1440
                    ? "Cả ngày"
                    : formatRange(block.startMinute, block.endMinute)}
                  {block.reason ? ` · ${block.reason}` : ""}
                </span>
              </span>
              <UnblockButton id={block.id} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function UnblockButton({ id }: { id: number }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const unblock = async () => {
    setPending(true);
    setError("");
    const result = await removeCourtBlock(id).catch(() => null);
    setPending(false);
    if (!result) setError("Không thực hiện được. Vui lòng thử lại.");
    else if (!result.ok) setError(result.message);
  };
  return (
    <span className="flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="outline"
        className="h-9 rounded-full px-4 text-sm"
        disabled={pending}
        onClick={unblock}
      >
        {pending && <LoaderCircle aria-hidden className="animate-spin" />}
        Mở lại
      </Button>
      <Alert>{error}</Alert>
    </span>
  );
}

function BlockForm({
  courtId,
  units,
  today,
  defaultDate,
}: {
  courtId: number;
  units: { id: number; name: string }[];
  today: string;
  defaultDate: string;
}) {
  const [open, setOpen] = useState(false);
  const [unitId, setUnitId] = useState("");
  const [dateFrom, setDateFrom] = useState(defaultDate);
  const [dateTo, setDateTo] = useState(defaultDate);
  const [allDay, setAllDay] = useState(true);
  const [from, setFrom] = useState("06:00");
  const [to, setTo] = useState("22:00");
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [affected, setAffected] = useState<number | null>(null);

  const reset = (next: boolean) => {
    setOpen(next);
    if (next) {
      setDateFrom(defaultDate);
      setDateTo(defaultDate);
      setError("");
      setAffected(null);
    }
  };

  const submit = async () => {
    if (dateTo < dateFrom) return setError("Ngày kết thúc phải từ ngày bắt đầu trở đi.");
    if (!allDay && toMinute(from) >= toMinute(to)) {
      return setError("Giờ kết thúc phải sau giờ bắt đầu.");
    }
    setPending(true);
    setError("");
    const result = await saveCourtBlock({
      courtId,
      unitId: unitId ? Number(unitId) : null,
      dateFrom,
      dateTo,
      startMinute: allDay ? 0 : toMinute(from),
      endMinute: allDay ? 1440 : toMinute(to),
      reason: toText(reason),
    }).catch(() => null);
    setPending(false);
    if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setReason("");
    if (result.data.affectedBookings > 0) setAffected(result.data.affectedBookings);
    else setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogTrigger asChild>
        <Button type="button" className="h-10 rounded-full px-5 text-sm">
          Khoá khung giờ
        </Button>
      </DialogTrigger>
      <DialogContent className={`${brandFont.className} rounded-3xl`}>
        <DialogHeader>
          <DialogTitle>Khoá khung giờ, đóng sân tạm</DialogTitle>
          <DialogDescription>
            Khung giờ bị khoá không đặt hoặc giữ chỗ được, kể cả khi nhân viên tạo đơn. Mở lại bất
            cứ lúc nào trong danh sách khoá.
          </DialogDescription>
        </DialogHeader>
        {affected !== null ? (
          <>
            <p className="rounded-2xl bg-warning/20 p-4 text-sm">
              Đã khoá. Có <strong>{affected}</strong> đơn đã đặt nằm trong khoảng này và vẫn giữ
              nguyên; hãy liên hệ khách để đổi giờ hoặc huỷ nếu cần.
            </p>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" className="rounded-full">
                  Đóng
                </Button>
              </DialogClose>
            </DialogFooter>
          </>
        ) : (
          <>
            <SelectField
              label="Sân chơi"
              value={unitId}
              onChange={setUnitId}
              clearLabel="Tất cả sân chơi"
              placeholder="Tất cả sân chơi"
              options={units.map((unit) => ({ value: String(unit.id), label: unit.name }))}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField
                label="Từ ngày"
                type="date"
                min={today}
                value={dateFrom}
                onChange={setDateFrom}
              />
              <TextField
                label="Đến ngày"
                type="date"
                min={dateFrom || today}
                value={dateTo}
                onChange={setDateTo}
              />
            </div>
            <SwitchRow label="Khoá cả ngày" checked={allDay} onCheckedChange={setAllDay} />
            {!allDay && (
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField label="Từ giờ" type="time" value={from} onChange={setFrom} />
                <TextField label="Đến giờ" type="time" value={to} onChange={setTo} />
              </div>
            )}
            <TextField
              label="Lý do (không bắt buộc)"
              value={reason}
              onChange={setReason}
              maxLength={255}
            />
            <Alert>{error}</Alert>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" className="rounded-full">
                  Đóng
                </Button>
              </DialogClose>
              <Button type="button" className="rounded-full" disabled={pending} onClick={submit}>
                {pending && <LoaderCircle aria-hidden className="animate-spin" />}
                Khoá
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
