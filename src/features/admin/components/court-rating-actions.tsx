"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import {
  deleteCourtRating,
  moderateCourtRating,
  removeCourtRatingReply,
  replyCourtRating,
} from "@/app/admin/actions";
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
import type { CourtRating } from "@/types/admin";
import { TextField } from "./form-fields";

/** Thao tác kiểm duyệt một đánh giá: trả lời công khai, ẩn hoặc hiện lại, xoá (như `RatingAdminController` của 365sport) */
export function CourtRatingActions({ rating }: { rating: CourtRating }) {
  const [open, setOpen] = useState(false);
  const [reply, setReply] = useState(rating.reply ?? "");
  const [pending, setPending] = useState<"" | "reply" | "unreply" | "hide" | "delete">("");
  const [error, setError] = useState("");

  const run = async (kind: "reply" | "unreply" | "hide" | "delete") => {
    setPending(kind);
    setError("");
    const result = await (
      kind === "reply"
        ? replyCourtRating(rating.id, reply)
        : kind === "unreply"
          ? removeCourtRatingReply(rating.id)
          : kind === "hide"
            ? moderateCourtRating(rating.id, !rating.hidden)
            : deleteCourtRating(rating.id)
    ).catch(() => null);
    setPending("");
    if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
  };

  return (
    <>
      <Button
        type="button"
        size="sm"
        className="rounded-full"
        variant={rating.reply ? "outline" : "default"}
        onClick={() => setOpen(true)}
      >
        {rating.reply ? "Xem" : "Trả lời"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={`${brandFont.className} rounded-3xl`}>
          <DialogHeader>
            <DialogTitle>Đánh giá {rating.star} sao</DialogTitle>
            <DialogDescription>
              {rating.customerName ?? "Khách"} · {rating.courtName}
            </DialogDescription>
          </DialogHeader>
          <p className="rounded-2xl bg-muted p-4 text-sm">
            {rating.comment ?? "Không có nội dung."}
          </p>
          <TextField
            label="Phản hồi công khai"
            value={reply}
            onChange={setReply}
            maxLength={1000}
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter className="flex-wrap">
            <DialogClose asChild>
              <Button type="button" variant="outline" className="rounded-full">
                Đóng
              </Button>
            </DialogClose>
            {rating.reply && (
              <Button
                type="button"
                variant="outline"
                className="rounded-full"
                disabled={pending !== ""}
                onClick={() => run("unreply")}
              >
                {pending === "unreply" && <LoaderCircle aria-hidden className="animate-spin" />}
                Gỡ phản hồi
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              className="rounded-full text-destructive"
              disabled={pending !== ""}
              onClick={() => run("delete")}
            >
              {pending === "delete" && <LoaderCircle aria-hidden className="animate-spin" />}
              Xoá
            </Button>
            <Button
              type="button"
              variant="outline"
              className="rounded-full"
              disabled={pending !== ""}
              onClick={() => run("hide")}
            >
              {pending === "hide" && <LoaderCircle aria-hidden className="animate-spin" />}
              {rating.hidden ? "Hiện lại" : "Ẩn"}
            </Button>
            <Button
              type="button"
              className="rounded-full"
              disabled={pending !== ""}
              onClick={() => run("reply")}
            >
              {pending === "reply" && <LoaderCircle aria-hidden className="animate-spin" />}
              Lưu phản hồi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
