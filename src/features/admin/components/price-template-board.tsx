"use client";

import { CalendarRange, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createPriceBoardFromTemplate } from "@/app/admin/actions";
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
import { TextField } from "./form-fields";

const DAYS = [
  { value: 1, label: "T2" },
  { value: 2, label: "T3" },
  { value: 3, label: "T4" },
  { value: 4, label: "T5" },
  { value: 5, label: "T6" },
  { value: 6, label: "T7" },
  { value: 7, label: "CN" },
];

/**
 * Tạo bảng giá từ mẫu giá (như create-board của 365sport): bảng mang bộ giá của mẫu, có hiệu lực theo khoảng ngày và thứ, thắng
 * giá sân khi trùng ngày. Khác "Áp vào sân": áp mẫu ghi đè bảng giá của sân mãi mãi, còn bảng giá hết hạn thì giá trở về như cũ.
 */
export function PriceTemplateBoard({
  id,
  name,
  isActive,
  courts,
}: {
  id: number;
  name: string;
  isActive: boolean;
  courts: { id: number; name: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [days, setDays] = useState<number[]>([]);
  const [priority, setPriority] = useState("10");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const toggle = <T,>(list: T[], item: T) =>
    list.includes(item) ? list.filter((value) => value !== item) : [...list, item];

  const submit = async () => {
    const level = Number(priority);
    if (picked.length === 0) return setError("Chọn ít nhất một sân.");
    if (!Number.isInteger(level) || level < 0 || level > 100) {
      return setError("Độ ưu tiên từ 0 đến 100.");
    }
    if (start && end && start > end) return setError("Ngày kết thúc phải từ ngày bắt đầu trở đi.");
    setPending(true);
    setError("");
    const result = await createPriceBoardFromTemplate(id, {
      courtIds: picked,
      startDate: start || null,
      endDate: end || null,
      weekdays: days.length > 0 ? days : null,
      priority: level,
      isActive: true,
    }).catch(() => null);
    setPending(false);
    if (!result) return setError("Không tạo được bảng giá. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
    setPicked([]);
    router.refresh();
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
        <Button
          type="button"
          variant="outline"
          disabled={!isActive}
          className="h-9 rounded-full px-3 text-sm"
          aria-label={`Tạo bảng giá từ ${name}`}
        >
          <CalendarRange aria-hidden />
          Tạo bảng giá
        </Button>
      </DialogTrigger>
      <DialogContent className={brandFont.className}>
        <DialogHeader>
          <DialogTitle>Tạo bảng giá từ mẫu</DialogTitle>
          <DialogDescription>
            Bảng mang giá các khung giờ của &quot;{name}&quot;, chỉ có hiệu lực trong khoảng ngày và
            thứ đã chọn. Hết hạn hoặc tắt bảng thì giá về như bảng giá của sân.
          </DialogDescription>
        </DialogHeader>
        <ul className="flex max-h-48 flex-col divide-y overflow-y-auto rounded-2xl border">
          {courts.map((court) => (
            <li key={court.id}>
              <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5">
                <Checkbox
                  checked={picked.includes(court.id)}
                  onCheckedChange={() => setPicked(toggle(picked, court.id))}
                />
                <span className="text-sm font-medium">{court.name}</span>
              </label>
            </li>
          ))}
        </ul>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Từ ngày" type="date" value={start} onChange={setStart} />
          <TextField label="Đến ngày" type="date" value={end} onChange={setEnd} />
        </div>
        <div className="flex flex-wrap gap-3">
          {DAYS.map((day) => (
            <label key={day.value} className="flex cursor-pointer items-center gap-2 text-sm">
              <Checkbox
                checked={days.includes(day.value)}
                onCheckedChange={() => setDays(toggle(days, day.value))}
              />
              {day.label}
            </label>
          ))}
        </div>
        <TextField
          label="Độ ưu tiên"
          inputMode="numeric"
          value={priority}
          onChange={setPriority}
          hint="Bảng ưu tiên cao thắng bảng ưu tiên thấp khi trùng ngày. Bỏ trống ngày hoặc thứ là không giới hạn."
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
            onClick={() => void submit()}
            className="h-11 rounded-full bg-foreground text-background hover:bg-foreground/90"
          >
            {pending && <LoaderCircle aria-hidden className="animate-spin" />}
            Tạo bảng giá
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
