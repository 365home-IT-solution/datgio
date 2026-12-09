"use client";

import { LoaderCircle, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, useContext, useState } from "react";
import { deleteCourtBookings } from "@/app/admin/actions";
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

type Selection = { picked: number[]; toggle: (id: number) => void; clear: () => void };

const SelectionContext = createContext<Selection | null>(null);

/** Giữ các đơn đang chọn ở danh sách đặt sân để xoá nhiều đơn một lần */
export function BookingSelectionProvider({ children }: { children: React.ReactNode }) {
  const [picked, setPicked] = useState<number[]>([]);
  const toggle = (id: number) =>
    setPicked((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  return (
    <SelectionContext.Provider value={{ picked, toggle, clear: () => setPicked([]) }}>
      {children}
    </SelectionContext.Provider>
  );
}

/** Ô chọn một đơn, đặt cạnh dòng (ngoài đường dẫn của dòng) */
export function BookingCheck({ id, code }: { id: number; code: string }) {
  const selection = useContext(SelectionContext);
  if (!selection) return null;
  return (
    <Checkbox
      checked={selection.picked.includes(id)}
      onCheckedChange={() => selection.toggle(id)}
      aria-label={`Chọn đơn ${code}`}
      className="shrink-0"
    />
  );
}

/** Nút xoá các đơn đã chọn (xoá hẳn, không khôi phục được), có hộp xác nhận */
export function DeleteSelectedBookings() {
  const selection = useContext(SelectionContext);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  if (!selection || selection.picked.length === 0) return null;
  const count = selection.picked.length;

  const remove = async () => {
    setPending(true);
    setError("");
    const result = await deleteCourtBookings(selection.picked).catch(() => null);
    setPending(false);
    if (!result) return setError("Không xoá được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
    selection.clear();
    router.refresh();
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="h-11 rounded-full px-4 text-destructive"
        onClick={() => setOpen(true)}
      >
        <Trash2 aria-hidden />
        Xoá {count} đơn
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={`${brandFont.className} rounded-3xl`}>
          <DialogHeader>
            <DialogTitle>Xoá hẳn {count} đơn?</DialogTitle>
            <DialogDescription>
              Đơn, khung giờ, giao dịch và khoản phát sinh sẽ bị xoá và không khôi phục được. Tiền
              đã thu (nếu có) không tự hoàn. Muốn giữ lịch sử thì dùng Huỷ đơn.
            </DialogDescription>
          </DialogHeader>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" className="rounded-full">
                Giữ lại
              </Button>
            </DialogClose>
            <Button type="button" className="rounded-full" disabled={pending} onClick={remove}>
              {pending && <LoaderCircle aria-hidden className="animate-spin" />}
              Xoá {count} đơn
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
