"use client";

import { LoaderCircle, Power, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteCourtPromotion, setCourtPromotionActive } from "@/app/admin/actions";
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

type Result = { ok: true } | { ok: false; message: string };

/** Thao tác trên một dòng của danh sách khuyến mãi: bật tắt và xoá (mã đã dùng chỉ tắt được) */
export function CourtPromotionRowActions({
  id,
  name,
  isActive,
}: {
  id: number;
  name: string;
  isActive: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<"" | "toggle" | "delete">("");
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);

  const run = async (kind: "toggle" | "delete", call: () => Promise<Result>) => {
    setPending(kind);
    setError("");
    const result = await call().catch(() => null);
    setPending("");
    if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
    if (!result.ok) {
      setDeleting(false);
      return setError(result.message);
    }
    setDeleting(false);
    router.refresh();
  };

  return (
    <div className="flex flex-col items-start gap-1 md:items-end">
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="rounded-full"
          disabled={pending !== ""}
          onClick={() =>
            run("toggle", () =>
              setCourtPromotionActive(id, !isActive).then((result) =>
                result.ok ? { ok: true as const } : result,
              ),
            )
          }
        >
          {pending === "toggle" ? (
            <LoaderCircle aria-hidden className="animate-spin" />
          ) : (
            <Power aria-hidden />
          )}
          {isActive ? "Tắt" : "Bật"}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="rounded-full"
          disabled={pending !== ""}
          onClick={() => setDeleting(true)}
        >
          <Trash2 aria-hidden />
          Xoá
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      <Dialog open={deleting} onOpenChange={setDeleting}>
        <DialogContent className={`${brandFont.className} rounded-3xl`}>
          <DialogHeader>
            <DialogTitle>Xoá khuyến mãi {name}?</DialogTitle>
            <DialogDescription>
              Đơn đã đặt không đổi; khuyến mãi chỉ ngừng được tính cho đơn mới.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" className="rounded-full">
                Đóng
              </Button>
            </DialogClose>
            <Button
              type="button"
              className="rounded-full"
              disabled={pending !== ""}
              onClick={() =>
                run("delete", () =>
                  deleteCourtPromotion(id).then((result) =>
                    result.ok ? { ok: true as const } : result,
                  ),
                )
              }
            >
              {pending === "delete" && <LoaderCircle aria-hidden className="animate-spin" />}
              Xoá
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
