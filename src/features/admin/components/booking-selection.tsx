"use client";

import { BellRing, Download, LoaderCircle, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, useContext, useState } from "react";
import { deleteCourtBookings } from "@/app/admin/actions";
import { sendBookingBroadcast } from "@/features/broadcast/actions";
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
import { TextAreaField, TextField } from "./form-fields";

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

/**
 * Gửi thông báo trong ứng dụng cho khách của các đơn đã chọn (theo số điện thoại người đặt, bỏ trùng): như gửi thông báo
 * hàng loạt theo đơn của 365sport.
 */
export function NotifySelectedBookings() {
  const selection = useContext(SelectionContext);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  if (!selection) return null;
  const count = selection.picked.length;

  const send = async () => {
    setPending(true);
    setError("");
    const result = await sendBookingBroadcast({
      bookingIds: selection.picked,
      title,
      body,
    }).catch(() => null);
    setPending(false);
    if (!result) return setError("Không gửi được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setDone(`Đã gửi cho ${result.data.sentCount} khách.`);
    setTitle("");
    setBody("");
    setOpen(false);
    selection.clear();
  };

  return (
    <>
      {count > 0 && (
        <Button
          type="button"
          variant="outline"
          className="h-11 rounded-full px-4"
          onClick={() => {
            setDone("");
            setOpen(true);
          }}
        >
          <BellRing aria-hidden />
          Gửi thông báo ({count} đơn)
        </Button>
      )}
      {done && (
        <span role="status" className="text-sm text-muted-foreground">
          {done}
        </span>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={`${brandFont.className} rounded-3xl`}>
          <DialogHeader>
            <DialogTitle>Gửi thông báo cho khách của {count} đơn</DialogTitle>
            <DialogDescription>
              Thông báo hiện trong ứng dụng của khách theo số điện thoại người đặt (bỏ trùng số).
            </DialogDescription>
          </DialogHeader>
          <TextField label="Tiêu đề" value={title} onChange={setTitle} maxLength={255} />
          <TextAreaField
            label="Nội dung"
            value={body}
            onChange={setBody}
            rows={4}
            maxLength={1000}
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" className="rounded-full">
                Huỷ
              </Button>
            </DialogClose>
            <Button type="button" className="rounded-full" disabled={pending} onClick={send}>
              {pending && <LoaderCircle aria-hidden className="animate-spin" />}
              Gửi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Tải bảng kê kế toán (Excel) chỉ gồm các đơn đã chọn (tối đa 200 đơn) */
export function ExportSelectedBookings() {
  const selection = useContext(SelectionContext);
  if (!selection || selection.picked.length === 0) return null;
  const ids = selection.picked.slice(0, 200).join(",");
  return (
    <Button asChild variant="outline" className="h-11 rounded-full px-4">
      <a href={`/api/admin/court-bookings/export?format=accounting&ids=${ids}`} download>
        <Download aria-hidden />
        Xuất kế toán ({Math.min(selection.picked.length, 200)} đơn)
      </a>
    </Button>
  );
}
