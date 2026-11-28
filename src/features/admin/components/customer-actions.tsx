"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { changeCustomerStatus } from "@/app/admin/actions";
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

/** Chạy một thao tác, giữ trạng thái đang xử lý và thông báo lỗi tiếng Việt */
function useAction() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const run = async (call: () => Promise<{ ok: true } | { ok: false; message: string }>) => {
    setPending(true);
    setError("");
    const result = await call().catch(() => null);
    setPending(false);
    if (!result) {
      setError("Không thực hiện được. Vui lòng thử lại.");
      return false;
    }
    if (!result.ok) {
      setError(result.message);
      return false;
    }
    return true;
  };
  return { pending, error, run };
}

const Alert = ({ children }: { children: string }) =>
  children ? (
    <p role="alert" className="text-sm text-destructive">
      {children}
    </p>
  ) : null;

/** Khoá hoặc mở lại tài khoản khách: khách bị khoá không đăng nhập và không đặt sân được */
export function CustomerStatusButton({ id, active }: { id: string; active: boolean }) {
  const [open, setOpen] = useState(false);
  const { pending, error, run } = useAction();

  const confirm = async () => {
    const done = await run(() => changeCustomerStatus(id, active ? "inactive" : "active"));
    if (done) setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="h-10 rounded-full px-5">
          {active ? "Khoá tài khoản" : "Mở lại tài khoản"}
        </Button>
      </DialogTrigger>
      <DialogContent className={`${brandFont.className} rounded-3xl`}>
        <DialogHeader>
          <DialogTitle>{active ? "Khoá tài khoản khách?" : "Mở lại tài khoản khách?"}</DialogTitle>
          <DialogDescription>
            {active
              ? "Khách sẽ không đăng nhập và không đặt sân được cho đến khi bạn mở lại. Các đơn đã đặt vẫn giữ nguyên."
              : "Khách sẽ đăng nhập và đặt sân được trở lại."}
          </DialogDescription>
        </DialogHeader>
        <Alert>{error}</Alert>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" className="rounded-full">
              Không đổi
            </Button>
          </DialogClose>
          <Button
            type="button"
            variant={active ? "destructive" : "default"}
            className="rounded-full"
            disabled={pending}
            onClick={confirm}
          >
            {pending && <LoaderCircle aria-hidden className="animate-spin" />}
            {active ? "Khoá" : "Mở lại"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
