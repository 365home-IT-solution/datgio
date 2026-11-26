"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { cancelCourtSeries } from "@/app/admin/actions";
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
import { formatMoney, toText } from "@/features/admin/format";
import { TextField } from "./form-fields";

/**
 * Huỷ cả chuỗi đặt định kỳ: chỉ các buổi chưa diễn ra (chưa nhận sân) bị huỷ, mỗi buổi theo quy tắc huỷ của admin; tiền
 * hoàn theo chính sách của cơ sở thành khoản hoàn chờ xử lý ở trang Hoàn tiền. Buổi đã qua giữ nguyên.
 */
export function CourtSeriesCancel({ id, upcoming }: { id: number; upcoming: number }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ cancelled: number; refundDue: number } | null>(null);

  const confirm = async () => {
    setPending(true);
    setError("");
    const result = await cancelCourtSeries(id, toText(reason)).catch(() => null);
    setPending(false);
    if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setDone({ cancelled: result.data.cancelled, refundDue: result.data.refundDue });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setDone(null);
          setError("");
        }
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="h-10 rounded-full px-5">
          Huỷ cả chuỗi
        </Button>
      </DialogTrigger>
      <DialogContent className={`${brandFont.className} rounded-3xl`}>
        <DialogHeader>
          <DialogTitle>Huỷ cả chuỗi đặt định kỳ?</DialogTitle>
          <DialogDescription>
            {done
              ? "Đã huỷ xong."
              : `Huỷ ${upcoming} buổi chưa diễn ra. Buổi đã qua hoặc đã nhận sân giữ nguyên. Không hoàn tác được.`}
          </DialogDescription>
        </DialogHeader>
        {done ? (
          <>
            <p className="rounded-2xl bg-muted p-4 text-sm">
              Đã huỷ <strong>{done.cancelled}</strong> buổi.
              {done.refundDue > 0
                ? ` Tiền hoàn chờ xử lý: ${formatMoney(done.refundDue)} (xem trang Hoàn tiền).`
                : " Không có khoản hoàn."}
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
            <TextField
              label="Lý do (không bắt buộc)"
              value={reason}
              onChange={setReason}
              maxLength={255}
            />
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" className="rounded-full">
                  Không huỷ
                </Button>
              </DialogClose>
              <Button
                type="button"
                variant="destructive"
                className="rounded-full"
                disabled={pending}
                onClick={confirm}
              >
                {pending && <LoaderCircle aria-hidden className="animate-spin" />}
                Huỷ {upcoming} buổi
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
