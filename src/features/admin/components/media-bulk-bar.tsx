"use client";

import { ListChecks, MonitorSmartphone, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { brandFont } from "@/config/fonts";
import { cn } from "@/lib/utils";

export type BulkMessage = { text: string; warn: boolean };

type Confirm = "delete" | "purge" | "empty";

/** Nội dung hộp xác nhận cho từng thao tác không đảo ngược hoặc ảnh hưởng nhiều ảnh */
function confirmCopy(kind: Confirm, count: number) {
  switch (kind) {
    case "delete":
      return {
        title: `Chuyển ${count} ảnh vào thùng rác?`,
        text: "Ảnh được giữ trong Thùng rác và khôi phục được cho tới khi xoá vĩnh viễn. Ảnh đang dùng hoặc đang xử lý sẽ được giữ lại.",
        button: "Chuyển vào thùng rác",
      };
    case "purge":
      return {
        title: `Xoá vĩnh viễn ${count} ảnh?`,
        text: "Xoá hẳn file khỏi máy chủ ảnh và dòng khỏi cơ sở dữ liệu, không hoàn tác được.",
        button: "Xoá vĩnh viễn",
      };
    case "empty":
      return {
        title: "Dọn sạch thùng rác?",
        text: "Xoá vĩnh viễn mọi ảnh trong thùng rác, kể cả các trang khác, không hoàn tác được.",
        button: "Dọn sạch",
      };
  }
}

/**
 * Thanh thao tác hàng loạt của thư viện ảnh. Thư viện: nút bật chế độ chọn, khi chọn thì chuyển ảnh vào
 * thùng rác. Thùng rác (`trash`): luôn ở chế độ chọn, khôi phục, xoá vĩnh viễn hoặc dọn sạch thùng rác.
 */
export function MediaBulkBar({
  trash,
  selecting,
  count,
  eligible,
  busy,
  message,
  onStart,
  onExit,
  onSelectAll,
  onClear,
  onDelete,
  onRestore,
  onEmpty,
  onVariants,
}: {
  trash: boolean;
  selecting: boolean;
  /** Số ảnh đã chọn */
  count: number;
  /** Số ảnh chọn được trên trang này */
  eligible: number;
  busy: boolean;
  message: BulkMessage | null;
  onStart: () => void;
  onExit: () => void;
  onSelectAll: () => void;
  onClear: () => void;
  /** Thư viện: chuyển vào thùng rác. Thùng rác: xoá vĩnh viễn */
  onDelete: () => void;
  onRestore: () => void;
  onEmpty: () => void;
  /** Thư viện: tạo kích thước desktop / tablet / mobile cho ảnh đã chọn */
  onVariants: () => void;
}) {
  const [confirm, setConfirm] = useState<Confirm | null>(null);

  if (!trash && !selecting) {
    return (
      <div className="flex flex-col gap-2">
        <div className="flex justify-end">
          <Button type="button" variant="outline" size="sm" onClick={onStart}>
            <ListChecks aria-hidden />
            Chọn nhiều ảnh
          </Button>
        </div>
        {message && <BulkResult message={message} />}
      </div>
    );
  }

  const copy = confirm ? confirmCopy(confirm, count) : null;
  const confirmed = () => {
    if (confirm === "empty") onEmpty();
    else onDelete();
    setConfirm(null);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-muted/70 px-4 py-3">
        <p aria-live="polite" className="mr-auto text-sm font-medium">
          Đã chọn {count} ảnh
          <span className="font-normal text-muted-foreground">
            {" "}
            · {eligible} ảnh {trash ? "trong thùng rác" : "chọn được"} trên trang này
          </span>
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onSelectAll}
          disabled={eligible === 0 || count === eligible}
        >
          Chọn tất cả
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onClear} disabled={count === 0}>
          Bỏ chọn
        </Button>
        {!trash && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onVariants}
            disabled={count === 0 || busy}
          >
            <MonitorSmartphone aria-hidden />
            Tạo kích thước
          </Button>
        )}
        {trash && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRestore}
            disabled={count === 0 || busy}
          >
            <RotateCcw aria-hidden />
            Khôi phục
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setConfirm(trash ? "purge" : "delete")}
          disabled={count === 0 || busy}
          className="text-destructive hover:text-destructive"
        >
          <Trash2 aria-hidden />
          {busy ? "Đang xử lý…" : trash ? "Xoá vĩnh viễn" : "Chuyển vào thùng rác"}
        </Button>
        {trash ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setConfirm("empty")}
            disabled={eligible === 0 || busy}
            className="text-destructive hover:text-destructive"
          >
            Dọn sạch thùng rác
          </Button>
        ) : (
          <Button type="button" variant="outline" size="sm" onClick={onExit} disabled={busy}>
            Xong
          </Button>
        )}
      </div>
      {message && <BulkResult message={message} />}

      <Dialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <DialogContent className={cn(brandFont.className, "sm:max-w-md")}>
          <DialogHeader>
            <DialogTitle>{copy?.title}</DialogTitle>
            <DialogDescription>{copy?.text}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirm(null)}>
              Huỷ
            </Button>
            <Button type="button" onClick={confirmed}>
              {copy?.button}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function BulkResult({ message }: { message: BulkMessage }) {
  return (
    <p
      role={message.warn ? "alert" : "status"}
      className={cn("px-1 text-sm", message.warn ? "text-destructive" : "text-muted-foreground")}
    >
      {message.text}
    </p>
  );
}
