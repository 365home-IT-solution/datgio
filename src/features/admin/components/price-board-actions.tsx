"use client";

import { Copy, LoaderCircle, Power, Trash2 } from "lucide-react";
import { useState } from "react";
import { deletePriceBoard, duplicatePriceBoard, setPriceBoardActive } from "@/app/admin/actions";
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

type Result = { ok: true } | { ok: false; message: string };

/** Thao tác trên một dòng của danh sách bảng giá nâng cao: bật tắt, nhân bản, xoá */
export function PriceBoardRowActions({
  id,
  name,
  isActive,
}: {
  id: number;
  name: string;
  isActive: boolean;
}) {
  const [pending, setPending] = useState<"" | "toggle" | "copy" | "delete">("");
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);

  const run = async (kind: "toggle" | "copy" | "delete", call: () => Promise<Result>) => {
    setPending(kind);
    setError("");
    const result = await call().catch(() => null);
    setPending("");
    if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    if (kind === "delete") setOpen(false);
  };

  return (
    <span className="flex flex-col items-end gap-1 md:items-start">
      <span className="flex flex-wrap items-center justify-end gap-2 md:justify-start">
        <Button
          type="button"
          variant={isActive ? "outline" : "default"}
          disabled={pending !== ""}
          onClick={() => void run("toggle", () => setPriceBoardActive(id, !isActive))}
          className="h-9 rounded-full px-3 text-sm"
          aria-label={isActive ? `Tắt ${name}` : `Bật ${name}`}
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
          size="icon"
          disabled={pending !== ""}
          onClick={() => void run("copy", () => duplicatePriceBoard(id))}
          className="size-9 rounded-full"
          aria-label={`Nhân bản ${name}`}
        >
          {pending === "copy" ? (
            <LoaderCircle aria-hidden className="animate-spin" />
          ) : (
            <Copy aria-hidden />
          )}
        </Button>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              disabled={pending !== ""}
              className="size-9 rounded-full text-destructive"
              aria-label={`Xoá ${name}`}
            >
              <Trash2 aria-hidden />
            </Button>
          </DialogTrigger>
          <DialogContent className={brandFont.className}>
            <DialogHeader>
              <DialogTitle>Xoá bảng giá?</DialogTitle>
              <DialogDescription>
                Bảng &quot;{name}&quot; sẽ bị xoá và giá của các ngày nó đang áp dụng quay về giá
                của bảng giá thấp hơn hoặc bảng giá gốc. Đơn đã đặt giữ giá cũ.
              </DialogDescription>
            </DialogHeader>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" className="h-11 rounded-full">
                  Giữ lại
                </Button>
              </DialogClose>
              <Button
                type="button"
                disabled={pending === "delete"}
                onClick={() => void run("delete", () => deletePriceBoard(id))}
                className="h-11 rounded-full bg-destructive text-white hover:bg-destructive/90"
              >
                {pending === "delete" && <LoaderCircle aria-hidden className="animate-spin" />}
                Xoá bảng giá
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </span>
      {!open && error && (
        <span role="alert" className="max-w-64 text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
