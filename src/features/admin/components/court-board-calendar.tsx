"use client";

import { Bell, ChevronLeft, ChevronRight, Lock, Moon, Sun } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { boardBlockSlots, boardGrid, holdCourtSlot, releaseCourtHold } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { DISCOUNT_BORDER, shortMoney } from "@/lib/slot-price";
import { cn } from "@/lib/utils";
import { DragScrollRow } from "@/components/site/drag-scroll-row";
import type { BoardCell, BoardCourt, BoardGrid } from "@/types/admin";

const POLL_MS = 30_000;
/** Giữ chỗ của admin hết hạn sau 5 phút: làm mới trước khi hết */
const RENEW_MS = 120_000;
/** Số ngày hiện cùng lúc: ít để lưới vừa khung, không cần thanh cuộn ngang */
const DAY_OPTIONS = [3, 5, 7];
/** Mỗi lần bấm nút qua lại dời cửa sổ ngày chừng này */
const PAGE_DAYS = 3;

type GridUnit = BoardGrid["units"][number];

const money = new Intl.NumberFormat("vi-VN");

const CELL =
  "relative flex h-9 w-full items-center justify-center rounded-lg border text-[11px] font-medium transition-colors";

const LEGEND = [
  ["bg-primary", "Đã đặt"],
  ["bg-warning", "Chờ thanh toán"],
  ["bg-destructive", "Hết giờ"],
  ["border border-dashed border-foreground/25 bg-background", "Còn trống"],
  ["bg-foreground/15", "Đã khoá"],
] as const;

function ActionButton(props: React.ComponentProps<typeof Button>) {
  return (
    <Button
      type="button"
      variant="outline"
      {...props}
      className={cn("h-8 min-w-0 rounded-lg px-2 text-xs font-medium", props.className)}
    />
  );
}

type Memo = { grid: BoardGrid | null; renewAt: number };
const touchRenew = (mem: Memo) => {
  mem.renewAt = Date.now();
};
/** Đến hạn làm mới giữ chỗ (và ghi nhận luôn mốc mới) */
const renewDue = (mem: Memo) => {
  if (Date.now() - mem.renewAt <= RENEW_MS) return false;
  mem.renewAt = Date.now();
  return true;
};

/**
 * Lịch sân nhanh (view Lịch của 365sport): chọn cơ sở, mỗi sân chơi một lưới khung giờ × ngày. Bấm ô trống để giữ chỗ
 * (khách và admin khác thấy ngay), rồi Khoá sân hoặc Đặt sân; bấm ô đã đặt để xem nhanh đơn; bấm ô đã khoá để chọn mở khoá.
 */
export function CourtBoardCalendar({
  courts,
  version,
  onOpenOrder,
  onPricing,
  onStats,
}: {
  courts: BoardCourt[];
  version: number;
  onOpenOrder: (id: number) => void;
  onPricing: (unit: { id: number; name: string; pricesHref: string }) => void;
  onStats: (unit: { id: number; name: string; editHref: string }) => void;
}) {
  const usable = courts.filter((court) => court.unitCount > 0);
  const [courtId, setCourtId] = useState<number | null>(usable[0]?.id ?? null);
  const [days, setDays] = useState(5);
  // Số ngày đã lùi so với hôm nay: nút qua lại dời mỗi lần 3 ngày, không lùi trước hôm nay
  const [offset, setOffset] = useState(0);
  const [grid, setGrid] = useState<BoardGrid | null>(null);
  const [message, setMessage] = useState("");
  const [busyUnit, setBusyUnit] = useState<number | null>(null);
  const [unlock, setUnlock] = useState<Record<number, string[]>>({});
  const roomsRef = useRef<HTMLDivElement>(null);
  // Mốc làm mới giữ chỗ và bản lưới mới nhất: chỉ đọc trong hàm xử lý, không dùng khi vẽ
  const mem = useRef<Memo>({ grid: null, renewAt: 0 });
  // Tăng số này để tải lại lưới (hỏi lại định kỳ, sau khi khoá hoặc khi giữ chỗ lỗi)
  const [tick, setTick] = useState(0);

  const activeCourt = usable.find((court) => court.id === courtId) ?? usable[0] ?? null;
  const activeId = activeCourt?.id ?? null;

  useEffect(() => {
    if (activeId === null) return;
    let alive = true;
    void boardGrid(activeId, days, offset)
      .catch(() => null)
      .then((result) => {
        if (!alive) return;
        if (!result) return setMessage("Không tải được lịch. Vui lòng thử lại.");
        if (!result.ok) return setMessage(result.message);
        setGrid(result.data);
      });
    return () => {
      alive = false;
    };
  }, [activeId, days, offset, version, tick]);

  useEffect(() => {
    mem.current.grid = grid;
  }, [grid]);

  useEffect(() => {
    const timer = setInterval(async () => {
      if (document.hidden) return;
      const current = mem.current.grid;
      // Ô đang chọn dở: làm mới hạn giữ chỗ trước khi hết 5 phút
      if (current && renewDue(mem.current)) {
        for (const unit of current.units) {
          for (const [key, cell] of Object.entries(unit.cells)) {
            if (cell.kind !== "held_mine") continue;
            const [slotId, date] = key.split("|");
            const row = unit.rows.find((item) => String(item.id) === slotId);
            if (!row) continue;
            await holdCourtSlot(current.court.id, {
              unitId: unit.id,
              date,
              startMinute: row.startMinute,
              endMinute: row.endMinute,
            }).catch(() => undefined);
          }
        }
      }
      setTick((value) => value + 1);
    }, POLL_MS);
    return () => clearInterval(timer);
  }, []);

  const patch = (unitId: number, key: string, cell: BoardCell) =>
    setGrid(
      (current) =>
        current && {
          ...current,
          units: current.units.map((unit) =>
            unit.id === unitId ? { ...unit, cells: { ...unit.cells, [key]: cell } } : unit,
          ),
        },
    );

  const toggleFree = async (unit: GridUnit, rowId: number, date: string) => {
    if (!grid) return;
    const key = `${rowId}|${date}`;
    const cell = unit.cells[key];
    const row = unit.rows.find((item) => item.id === rowId);
    if (!row) return;
    setMessage("");
    if (cell?.kind === "held_mine") {
      patch(unit.id, key, { kind: "free", price: cell.price, discount: cell.discount });
      await releaseCourtHold(cell.holdId);
      return;
    }
    if (cell?.kind !== "free") return;
    const { price, discount } = cell;
    patch(unit.id, key, { kind: "held_mine", holdId: 0, price, discount });
    const result = await holdCourtSlot(grid.court.id, {
      unitId: unit.id,
      date,
      startMinute: row.startMinute,
      endMinute: row.endMinute,
    }).catch(() => null);
    if (result?.ok) {
      touchRenew(mem.current);
      patch(unit.id, key, { kind: "held_mine", holdId: result.data.id, price, discount });
      return;
    }
    patch(unit.id, key, { kind: "free", price, discount });
    setMessage(result && !result.ok ? result.message : "Không giữ được ô này. Vui lòng thử lại.");
    setTick((value) => value + 1);
  };

  const toggleBlocked = (unitId: number, key: string) =>
    setUnlock((current) => {
      const list = current[unitId] ?? [];
      return {
        ...current,
        [unitId]: list.includes(key) ? list.filter((k) => k !== key) : [...list, key],
      };
    });

  const selectedOf = (unit: GridUnit) =>
    Object.entries(unit.cells)
      .filter(([, cell]) => cell.kind === "held_mine")
      .map(([key]) => key);

  const cellsOf = (keys: string[]) =>
    keys.map((key) => {
      const [slot, date] = key.split("|");
      return { timeSlotId: Number(slot), date };
    });

  const runBlock = async (unit: GridUnit, mode: "block" | "unblock") => {
    const keys = mode === "block" ? selectedOf(unit) : (unlock[unit.id] ?? []);
    if (keys.length === 0) return;
    setBusyUnit(unit.id);
    setMessage("");
    const result = await boardBlockSlots(unit.id, mode, cellsOf(keys)).catch(() => null);
    setBusyUnit(null);
    if (!result) setMessage("Không thực hiện được. Vui lòng thử lại.");
    else if (!result.ok) setMessage(result.message);
    else setUnlock((current) => ({ ...current, [unit.id]: [] }));
    setTick((value) => value + 1);
  };

  const bookHref = (unit: GridUnit) => {
    const picked = selectedOf(unit)
      .map((key) => {
        const [slot, date] = key.split("|");
        const row = unit.rows.find((item) => String(item.id) === slot);
        return row ? { date, start: row.startMinute } : null;
      })
      .filter((item): item is { date: string; start: number } => item !== null)
      .sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
    const query = new URLSearchParams({
      court: String(grid?.court.id ?? ""),
      unit: String(unit.id),
      date: picked[0]?.date ?? "",
      cells: picked.map((item) => `${item.date}|${item.start}`).join(","),
    });
    return `${routes.adminCourtBookingNew}?${query.toString()}`;
  };

  const scrollBy = (
    ref: React.RefObject<HTMLDivElement | null>,
    direction: number,
    factor: number,
  ) =>
    ref.current?.scrollBy({
      left: direction * ref.current.clientWidth * factor,
      behavior: "smooth",
    });

  if (usable.length === 0) {
    return (
      <p className="p-6 text-center text-sm text-muted-foreground">
        Chưa có cơ sở nào có sân chơi đang bật.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <DragScrollRow role="tablist" label="Cơ sở" className="pb-1">
          {usable.map((court) => (
            <button
              key={court.id}
              type="button"
              role="tab"
              aria-selected={court.id === activeId}
              onClick={() => {
                setCourtId(court.id);
                setGrid(null);
                setUnlock({});
              }}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors",
                court.id === activeId
                  ? "border-foreground bg-foreground text-background"
                  : "bg-background hover:bg-muted/70",
              )}
            >
              {court.name}
              {court.orderCount > 0 && (
                <span
                  className={cn(
                    "rounded-full px-1.5 text-xs tabular-nums",
                    court.id === activeId ? "bg-background/20" : "bg-muted",
                  )}
                >
                  {court.orderCount}
                </span>
              )}
            </button>
          ))}
        </DragScrollRow>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
          {LEGEND.map(([swatch, label]) => (
            <li key={label} className="flex items-center gap-2">
              <span aria-hidden className={cn("h-3.5 w-5 rounded", swatch)} />
              {label}
            </li>
          ))}
          <li className="flex items-center gap-2">
            <Bell aria-hidden className="text-warning-foreground size-3.5" />
            Có ghi chú
          </li>
          <li className="flex items-center gap-2">
            <span aria-hidden className={cn("h-3.5 w-5 rounded", DISCOUNT_BORDER)} />
            Có giảm giá
          </li>
        </ul>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            Số ngày hiển thị
            <select
              value={days}
              onChange={(event) => {
                setDays(Number(event.target.value));
                setGrid(null);
              }}
              className="h-9 rounded-lg border bg-background px-3 text-sm font-medium text-foreground"
            >
              {DAY_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option} ngày
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-center gap-2">
            <ActionButton
              aria-label="Sân trước"
              onClick={() => scrollBy(roomsRef, -1, 0.9)}
              className="h-9 rounded-full px-3"
            >
              <ChevronLeft aria-hidden className="size-4" />
              Trước
            </ActionButton>
            <span className="text-sm text-muted-foreground tabular-nums">
              {grid?.units.length ?? 0} sân
            </span>
            <ActionButton
              aria-label="Sân sau"
              onClick={() => scrollBy(roomsRef, 1, 0.9)}
              className="h-9 rounded-full px-3"
            >
              Sau
              <ChevronRight aria-hidden className="size-4" />
            </ActionButton>
          </div>
        </div>
      </div>

      {message && (
        <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-2 text-sm text-destructive">
          {message}
        </p>
      )}

      {!grid ? (
        <p className="p-6 text-center text-sm text-muted-foreground">Đang tải lịch…</p>
      ) : grid.units.length === 0 ? (
        <p className="p-6 text-center text-sm text-muted-foreground">
          Cơ sở này chưa có sân chơi nào đang bật.
        </p>
      ) : (
        <div
          ref={roomsRef}
          className="flex snap-x snap-mandatory [scrollbar-width:none] gap-4 overflow-x-auto pb-2 [&::-webkit-scrollbar]:hidden"
        >
          {grid.units.map((unit) => (
            <UnitBlock
              key={unit.id}
              unit={unit}
              grid={grid}
              busy={busyUnit === unit.id}
              selected={selectedOf(unit).length}
              unlockKeys={unlock[unit.id] ?? []}
              bookHref={bookHref(unit)}
              canPrev={offset > 0}
              onShift={(direction) =>
                setOffset((current) => Math.min(180, Math.max(0, current + direction * PAGE_DAYS)))
              }
              onFree={(rowId, date) => void toggleFree(unit, rowId, date)}
              onBlocked={(key) => toggleBlocked(unit.id, key)}
              onBooked={onOpenOrder}
              onBlock={(mode) => void runBlock(unit, mode)}
              onPricing={() =>
                onPricing({ id: unit.id, name: unit.name, pricesHref: routes.adminPriceBoards })
              }
              onStats={() =>
                onStats({
                  id: unit.id,
                  name: unit.name,
                  editHref: routes.adminCourt(grid.court.id),
                })
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}

function UnitBlock({
  unit,
  grid,
  busy,
  selected,
  unlockKeys,
  bookHref,
  canPrev,
  onShift,
  onFree,
  onBlocked,
  onBooked,
  onBlock,
  onPricing,
  onStats,
}: {
  unit: GridUnit;
  grid: BoardGrid;
  busy: boolean;
  selected: number;
  unlockKeys: string[];
  bookHref: string;
  canPrev: boolean;
  onShift: (direction: -1 | 1) => void;
  onFree: (rowId: number, date: string) => void;
  onBlocked: (key: string) => void;
  onBooked: (id: number) => void;
  onBlock: (mode: "block" | "unblock") => void;
  onPricing: () => void;
  onStats: () => void;
}) {
  const columns = { gridTemplateColumns: `4.5rem repeat(${grid.dates.length}, minmax(0, 1fr))` };
  const unlocking = unlockKeys.length > 0;

  return (
    <section
      aria-label={`Lịch ${unit.name}`}
      className="flex w-[calc(100vw-4rem)] max-w-[38rem] shrink-0 snap-start flex-col gap-2 rounded-2xl border p-3 md:w-[min(38rem,calc(50%-0.5rem))]"
    >
      <h4 className="truncate text-center text-base font-semibold italic">{unit.name}</h4>
      <div className="grid grid-cols-3 gap-2">
        <ActionButton asChild>
          <Link
            prefetch={false}
            href={routes.adminCourt(grid.court.id)}
            target="_blank"
            rel="noopener"
          >
            Xem sân
          </Link>
        </ActionButton>
        <ActionButton onClick={onPricing}>Giá sân</ActionButton>
        <ActionButton onClick={onStats}>Thống kê</ActionButton>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <ActionButton
          disabled={busy || (!unlocking && selected === 0)}
          onClick={() => onBlock(unlocking ? "unblock" : "block")}
          className={cn(unlocking && "border-foreground")}
        >
          {busy ? "Đang xử lý…" : unlocking ? `Mở khoá (${unlockKeys.length})` : "Khoá sân"}
        </ActionButton>
        {selected === 0 ? (
          <ActionButton disabled>Đặt sân</ActionButton>
        ) : (
          <ActionButton
            asChild
            className="border-foreground bg-foreground text-background hover:bg-foreground/90 hover:text-background"
          >
            <Link prefetch={false} href={bookHref}>
              Đặt sân ({selected})
            </Link>
          </ActionButton>
        )}
      </div>

      {unit.rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          Sân chưa khai báo khung giờ nào.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={!canPrev}
              onClick={() => onShift(-1)}
              className="h-8 rounded-full px-3 text-xs"
            >
              <ChevronLeft aria-hidden className="size-3.5" />3 ngày trước
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => onShift(1)}
              className="h-8 rounded-full px-3 text-xs"
            >
              3 ngày sau
              <ChevronRight aria-hidden className="size-3.5" />
            </Button>
          </div>
          <div className="rounded-xl">
            <div className="grid items-center gap-x-1 gap-y-1" style={columns}>
              <div className="bg-background py-2 pr-1 text-[11px] leading-tight font-semibold text-muted-foreground uppercase">
                Khung giờ
              </div>
              {grid.dates.map((date) => (
                <div
                  key={date.iso}
                  className="flex flex-col items-center bg-background py-1.5 text-[11px] leading-tight"
                >
                  <span className={cn("font-semibold", date.isToday && "text-foreground")}>
                    {date.dow}
                  </span>
                  <span
                    className={cn(
                      "tabular-nums",
                      date.isToday
                        ? "rounded-md bg-foreground px-1 font-semibold text-background"
                        : "text-muted-foreground",
                    )}
                  >
                    {date.label}
                  </span>
                </div>
              ))}
              {unit.rows.map((row) => (
                <RowCells
                  key={row.id}
                  row={row}
                  grid={grid}
                  unit={unit}
                  unlockKeys={unlockKeys}
                  onFree={onFree}
                  onBlocked={onBlocked}
                  onBooked={onBooked}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function RowCells({
  row,
  grid,
  unit,
  unlockKeys,
  onFree,
  onBlocked,
  onBooked,
}: {
  row: GridUnit["rows"][number];
  grid: BoardGrid;
  unit: GridUnit;
  unlockKeys: string[];
  onFree: (rowId: number, date: string) => void;
  onBlocked: (key: string) => void;
  onBooked: (id: number) => void;
}) {
  return (
    <>
      <div className="flex flex-col items-start bg-background pr-1 text-[11px] leading-tight font-semibold tabular-nums">
        {row.label}
        {row.overnight ? (
          <Moon aria-label="Qua đêm" className="size-3 text-muted-foreground" />
        ) : (
          <Sun aria-label="Ban ngày" className="size-3 text-muted-foreground" />
        )}
      </div>
      {grid.dates.map((date) => {
        const key = `${row.id}|${date.iso}`;
        const cell: BoardCell = unit.cells[key] ?? { kind: "past" };
        return (
          <div key={key}>
            <Cell
              cell={cell}
              marked={unlockKeys.includes(key)}
              onFree={() => onFree(row.id, date.iso)}
              onBlocked={() => onBlocked(key)}
              onBooked={onBooked}
            />
          </div>
        );
      })}
    </>
  );
}

function Cell({
  cell,
  marked,
  onFree,
  onBlocked,
  onBooked,
}: {
  cell: BoardCell;
  marked: boolean;
  onFree: () => void;
  onBlocked: () => void;
  onBooked: (id: number) => void;
}) {
  switch (cell.kind) {
    case "booked": {
      const tone = cell.isOverdue
        ? "border-destructive bg-destructive text-white"
        : cell.status === "pending"
          ? "border-warning bg-warning text-warning-foreground"
          : "border-primary bg-primary text-primary-foreground";
      const label = cell.isOverdue ? "Hết giờ" : cell.status === "pending" ? "Chờ" : "Đã đặt";
      return (
        <button
          type="button"
          title={`${cell.statusLabel} — ${cell.buyerName}${cell.hasNote ? " · Có ghi chú" : ""}${cell.isOverdue ? " · Đã hết giờ" : ""}`}
          aria-label={`${cell.statusLabel}, ${cell.buyerName}. Xem nhanh đơn`}
          onClick={() => onBooked(cell.bookingId)}
          className={cn(CELL, tone, "hover:opacity-90")}
        >
          {cell.hasNote ? <Bell aria-hidden className="size-3.5" /> : label}
        </button>
      );
    }
    case "blocked":
      return cell.byRange ? (
        <span
          title="Khoá theo khoảng giờ ở trang Lịch sân, mở khoá tại đó"
          className={cn(CELL, "cursor-not-allowed bg-foreground/15 text-muted-foreground")}
        >
          <Lock aria-hidden className="size-3.5" />
        </span>
      ) : (
        <button
          type="button"
          aria-pressed={marked}
          title="Đã khoá. Bấm để chọn mở khoá hàng loạt"
          onClick={onBlocked}
          className={cn(
            CELL,
            "bg-foreground/15 text-muted-foreground hover:bg-foreground/25",
            marked && "border-foreground bg-foreground text-background hover:bg-foreground",
          )}
        >
          <Lock aria-hidden className="size-3.5" />
        </button>
      );
    case "held_other":
      return (
        <span
          title={`Đang được ${cell.heldBy} chọn`}
          className={cn(CELL, "border-warning/40 bg-warning/20 text-muted-foreground")}
        >
          Chờ…
        </span>
      );
    case "held_mine":
      return (
        <button
          type="button"
          aria-pressed
          title="Đã chọn. Bấm để bỏ chọn"
          onClick={onFree}
          className={cn(CELL, "border-foreground bg-foreground text-background")}
        >
          Đã chọn
        </button>
      );
    case "past":
      return (
        <span className={cn(CELL, "border-transparent bg-muted/50 text-muted-foreground/50")}>
          —
        </span>
      );
    default: {
      const pay = Math.max(0, cell.price - cell.discount);
      return (
        <button
          type="button"
          onClick={onFree}
          title={
            cell.discount > 0
              ? `Giá ${money.format(pay)}đ (gốc ${money.format(cell.price)}đ, đang giảm giá). Bấm để giữ chỗ`
              : `Giá ${money.format(pay)}đ. Bấm để giữ chỗ`
          }
          aria-label={`Trống, ${shortMoney(pay)}${cell.discount > 0 ? ", đang giảm giá" : ""}`}
          className={cn(
            CELL,
            "flex-col gap-0 leading-none",
            "border-dashed border-foreground/25 hover:border-foreground",
            cell.discount > 0 && DISCOUNT_BORDER,
          )}
        >
          <span className="text-xs font-semibold text-foreground tabular-nums">
            {shortMoney(pay)}
          </span>
          {cell.discount > 0 && (
            <span className="mt-0.5 text-[9px] font-normal text-muted-foreground line-through">
              {shortMoney(cell.price)}
            </span>
          )}
        </button>
      );
    }
  }
}
