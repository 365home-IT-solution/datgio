"use client";

import { History, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { loadPartnerHistory } from "@/app/admin/actions";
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
import type { PartnerHistory, PartnerProfile } from "@/types/admin";
import { formatDateTime } from "../format";

const STATUS: Record<string, string> = {
  pending: "Chờ duyệt",
  approved: "Đã duyệt",
  rejected: "Từ chối",
  active: "Đang hoạt động",
  inactive: "Tạm dừng",
};

/** Lịch sử hồ sơ đối tác (như tab Lịch sử của 365sport): đăng ký, duyệt hoặc từ chối, bật hoặc tạm dừng hoạt động */
export function PartnerHistoryDialog({ partner }: { partner: PartnerProfile }) {
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState<PartnerHistory | null>(null);
  const [error, setError] = useState("");

  const load = async () => {
    setHistory(null);
    setError("");
    const result = await loadPartnerHistory(partner.id).catch(() => null);
    if (result?.ok) setHistory(result.data);
    else setError(result && !result.ok ? result.message : "Không tải được lịch sử.");
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="h-9 rounded-full px-3 text-sm"
        aria-label={`Lịch sử của ${partner.name}`}
        onClick={() => {
          setOpen(true);
          void load();
        }}
      >
        <History aria-hidden />
        Lịch sử
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className={`${brandFont.className} max-h-[90dvh] overflow-y-auto sm:max-w-lg`}
        >
          <DialogHeader>
            <DialogTitle>Lịch sử hồ sơ</DialogTitle>
            <DialogDescription>{partner.name}</DialogDescription>
          </DialogHeader>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {!history && !error && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle aria-hidden className="size-4 animate-spin" />
              Đang tải…
            </p>
          )}
          {history && (
            <ol className="flex flex-col divide-y rounded-xl border text-sm">
              {history.items.map((item) => (
                <li key={item.id} className="flex flex-col gap-1 px-4 py-3">
                  <span className="font-medium">
                    {item.fromStatus
                      ? `${STATUS[item.fromStatus] ?? item.fromStatus} → ${STATUS[item.toStatus] ?? item.toStatus}`
                      : (STATUS[item.toStatus] ?? item.toStatus)}
                  </span>
                  {item.note && <span className="text-muted-foreground">{item.note}</span>}
                  <span className="text-xs text-muted-foreground">
                    {item.createdAt ? formatDateTime(item.createdAt) : ""}
                    {item.changedBy ? ` · ${item.changedBy}` : ""}
                  </span>
                </li>
              ))}
              <li className="flex flex-col gap-1 px-4 py-3">
                <span className="font-medium">Gửi đăng ký hồ sơ</span>
                <span className="text-xs text-muted-foreground">
                  {history.createdAt ? formatDateTime(history.createdAt) : ""}
                </span>
              </li>
            </ol>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" className="h-11 rounded-full">
                Đóng
              </Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
