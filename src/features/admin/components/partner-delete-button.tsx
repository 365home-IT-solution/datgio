"use client";

import { LoaderCircle, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { deletePartner } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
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

/** Xoá đối tác (xoá mềm): chỉ khi chưa còn sân; tài khoản đăng nhập bị gỡ và số điện thoại dùng lại được */
export function PartnerDeleteButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const remove = async () => {
    setPending(true);
    setError("");
    const result = await deletePartner(id).catch(() => null);
    setPending(false);
    if (!result) return setError("Không xoá được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
    router.refresh();
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="h-9 rounded-full px-3 text-sm text-destructive"
        aria-label={`Xoá đối tác ${name}`}
        onClick={() => setOpen(true)}
      >
        <Trash2 aria-hidden />
        Xoá
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={`${brandFont.className} rounded-3xl`}>
          <DialogHeader>
            <DialogTitle>Xoá đối tác {name}?</DialogTitle>
            <DialogDescription>
              Tài khoản đăng nhập của đối tác bị gỡ và không khôi phục được. Chỉ xoá được khi đối
              tác không còn sân nào.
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
            <Button
              type="button"
              variant="destructive"
              className="rounded-full"
              disabled={pending}
              onClick={remove}
            >
              {pending && <LoaderCircle aria-hidden className="animate-spin" />}
              Xoá
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
