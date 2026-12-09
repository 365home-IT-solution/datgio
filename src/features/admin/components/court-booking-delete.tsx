"use client";

import { LoaderCircle, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteCourtBookings } from "@/app/admin/actions";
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
import { routes } from "@/constants/routes";

/**
 * Xoá hẳn đơn đặt sân (như xoá đơn của 365sport): không kiểm tra trạng thái, không khôi phục được. Khung giờ, giao dịch và
 * khoản phát sinh của đơn bị xoá theo; tiền đã thu (nếu có) phải hoàn ngoài hệ thống.
 */
export function CourtBookingDelete({
  id,
  code,
  paid,
}: {
  id: number;
  code: string;
  /** Số tiền đã thu: cảnh báo thêm khi lớn hơn 0 */
  paid: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const remove = async () => {
    setPending(true);
    setError("");
    const result = await deleteCourtBookings([id]).catch(() => null);
    setPending(false);
    if (!result) return setError("Không xoá được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    router.replace(routes.adminCourtBookings);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="h-10 rounded-full px-5 text-destructive">
          <Trash2 aria-hidden />
          Xoá đơn
        </Button>
      </DialogTrigger>
      <DialogContent className={`${brandFont.className} rounded-3xl`}>
        <DialogHeader>
          <DialogTitle>Xoá hẳn đơn {code}?</DialogTitle>
          <DialogDescription>
            Đơn, khung giờ, giao dịch và khoản phát sinh sẽ bị xoá và không khôi phục được.
            {paid > 0
              ? ` Đơn đã thu ${new Intl.NumberFormat("vi-VN").format(paid)} đ: khoản này không tự hoàn, hãy hoàn tiền cho khách trước.`
              : ""}{" "}
            Muốn giữ lại lịch sử thì dùng Huỷ đơn thay vì xoá.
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
            Xoá đơn
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
