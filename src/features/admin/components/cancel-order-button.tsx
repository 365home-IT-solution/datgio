"use client";

import { Ban, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { cancelOrder } from "@/app/admin/actions";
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

/** Nút huỷ đơn kèm hộp xác nhận; huỷ chỉ đánh dấu đơn đã huỷ, dữ liệu vẫn được giữ lại */
export function CancelOrderButton({ orderId, disabled }: { orderId: string; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const confirm = async () => {
    setPending(true);
    setError("");
    const result = await cancelOrder(orderId).catch(() => null);
    setPending(false);
    if (!result) return setError("Không huỷ được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          className="h-11 rounded-full px-5 text-sm text-destructive"
        >
          <Ban aria-hidden />
          Huỷ đơn
        </Button>
      </DialogTrigger>
      <DialogContent className={`${brandFont.className} rounded-3xl`}>
        <DialogHeader>
          <DialogTitle>Huỷ đơn đặt phòng này?</DialogTitle>
          <DialogDescription>
            Đơn được đánh dấu đã huỷ và không sửa được nữa. Dữ liệu vẫn được giữ lại; tiền đã thu
            (nếu có) cần hoàn riêng.
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="ghost" className="h-11 rounded-full px-5">
              Giữ đơn
            </Button>
          </DialogClose>
          <Button
            type="button"
            onClick={confirm}
            disabled={pending}
            className="h-11 rounded-full bg-destructive px-5 text-white hover:bg-destructive/90"
          >
            {pending && <LoaderCircle aria-hidden className="animate-spin" />}
            Huỷ đơn
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
