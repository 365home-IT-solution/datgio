"use client";

import { Eye, EyeOff, LoaderCircle, Pin, PinOff, Send, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { commentAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { CommentRow } from "@/features/admin/insight-types";

/** Thao tác của một bình luận: ẩn hoặc hiện, ghim, trả lời, xoá (kèm phản hồi) */
export function CommentActions({ comment }: { comment: CommentRow }) {
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const run = (input: Parameters<typeof commentAction>[0], after?: () => void) =>
    start(async () => {
      setError("");
      const result = await commentAction(input).catch(() => null);
      if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
      if (!result.ok) return setError(result.message);
      after?.();
    });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          className="h-9 rounded-full px-3 text-sm"
          onClick={() => run({ op: "patch", id: comment.id, isVisible: !comment.isVisible })}
        >
          {comment.isVisible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
          {comment.isVisible ? "Ẩn" : "Hiện"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          className="h-9 rounded-full px-3 text-sm"
          onClick={() => run({ op: "patch", id: comment.id, isPinned: !comment.isPinned })}
        >
          {comment.isPinned ? <PinOff aria-hidden /> : <Pin aria-hidden />}
          {comment.isPinned ? "Bỏ ghim" : "Ghim"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          aria-label="Xoá bình luận"
          className="h-9 rounded-full px-3 text-sm"
          onClick={() => {
            if (window.confirm("Xoá bình luận này và mọi phản hồi?")) {
              run({ op: "delete", id: comment.id });
            }
          }}
        >
          <Trash2 aria-hidden />
          Xoá
        </Button>
        {pending && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
      </div>
      {comment.replies.map((item) => (
        <div
          key={item.id}
          className="flex items-start justify-between gap-3 rounded-xl bg-muted/50 p-3 text-sm"
        >
          <p className="min-w-0">
            <strong>{item.name ?? "Phản hồi"}</strong>: {item.text}
          </p>
          <button
            type="button"
            aria-label="Xoá phản hồi"
            disabled={pending}
            className="shrink-0 text-muted-foreground hover:text-destructive"
            onClick={() => run({ op: "deleteReply", id: item.id })}
          >
            <Trash2 aria-hidden className="size-4" />
          </button>
        </div>
      ))}
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (reply.trim()) run({ op: "reply", id: comment.id, text: reply }, () => setReply(""));
        }}
      >
        <Input
          value={reply}
          onChange={(event) => setReply(event.target.value)}
          placeholder="Trả lời bình luận"
          aria-label="Nội dung trả lời"
          maxLength={2000}
          className="h-10"
        />
        <Button type="submit" disabled={pending || !reply.trim()} className="h-10 rounded-full">
          <Send aria-hidden />
          Gửi
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
