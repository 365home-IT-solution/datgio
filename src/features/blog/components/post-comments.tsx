"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { loadPostComments, postComment } from "@/features/blog/comment-actions";
import type { PostCommentPage } from "@/services/backend/post-comments";

const day = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "";

/** Bình luận bài viết (như 365sport): xem, gửi bình luận không cần đăng nhập, bình luận hiện ngay */
export function PostComments({ slug, defaultName = "" }: { slug: string; defaultName?: string }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<PostCommentPage | null>(null);
  const [loadError, setLoadError] = useState("");
  const [name, setName] = useState(defaultName);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  // Đổi trang hoặc vừa gửi bình luận (`refresh` tăng) thì đọc lại; setState chỉ nằm trong callback của lời gọi
  useEffect(() => {
    let cancelled = false;
    void loadPostComments(slug, page).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setData(result.data);
        setLoadError("");
      } else {
        setLoadError(result.message);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [slug, page, refresh]);

  const submit = async () => {
    setSending(true);
    setMessage(null);
    const result = await postComment(slug, { name, text }).catch(() => null);
    setSending(false);
    if (!result) return setMessage({ ok: false, text: "Không gửi được. Vui lòng thử lại." });
    if (!result.ok) return setMessage({ ok: false, text: result.message });
    setText("");
    setMessage({ ok: true, text: "Cảm ơn bạn, bình luận đã được đăng." });
    setPage(1);
    setRefresh((current) => current + 1);
  };

  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <section aria-labelledby="comments-title" className="mx-auto max-w-3xl px-4 pb-16">
      <h2 id="comments-title" className="text-2xl font-semibold">
        Bình luận{data ? ` (${data.total})` : ""}
      </h2>

      <form
        className="mt-6 space-y-4 rounded-2xl border p-5"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="space-y-2">
          <Label htmlFor="comment-name">Tên của bạn</Label>
          <Input
            id="comment-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={50}
            required
            autoComplete="name"
            className="h-10 rounded-xl"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="comment-text">Bình luận</Label>
          <Textarea
            id="comment-text"
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={4}
            maxLength={2000}
            required
            className="rounded-xl"
          />
        </div>
        {message && (
          <p
            role={message.ok ? "status" : "alert"}
            className={`text-sm ${message.ok ? "text-muted-foreground" : "text-destructive"}`}
          >
            {message.text}
          </p>
        )}
        <Button type="submit" disabled={sending} className="h-11 rounded-xl px-6">
          {sending && <LoaderCircle aria-hidden className="animate-spin" />}
          Gửi bình luận
        </Button>
      </form>

      {loadError && (
        <p role="alert" className="mt-6 text-sm text-destructive">
          {loadError}
        </p>
      )}
      {data && data.items.length === 0 && !loadError && (
        <p className="mt-6 text-muted-foreground">Chưa có bình luận nào. Hãy là người đầu tiên.</p>
      )}
      {data && data.items.length > 0 && (
        <ul className="mt-6 space-y-5">
          {data.items.map((comment) => (
            <li key={comment.id} className="rounded-2xl border p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold">
                  {comment.name}
                  {comment.pinned && (
                    <span className="ml-2 rounded-full border px-2 py-0.5 text-xs font-medium text-muted-foreground">
                      Được ghim
                    </span>
                  )}
                </span>
                <time className="text-xs text-muted-foreground">{day(comment.createdAt)}</time>
              </div>
              <p className="mt-2 break-words whitespace-pre-line">{comment.text}</p>
              {comment.replies.length > 0 && (
                <ul className="mt-4 space-y-3 border-l-2 pl-4">
                  {comment.replies.map((reply) => (
                    <li key={reply.id}>
                      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                        <span className="font-medium">{reply.name}</span>
                        <time className="text-xs text-muted-foreground">
                          {day(reply.createdAt)}
                        </time>
                      </div>
                      <p className="mt-1 text-sm break-words whitespace-pre-line">{reply.text}</p>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav aria-label="Trang bình luận" className="mt-6 flex items-center justify-center gap-4">
          <Button
            type="button"
            variant="outline"
            className="rounded-full"
            disabled={page <= 1}
            onClick={() => setPage((current) => current - 1)}
          >
            Trang trước
          </Button>
          <span className="text-sm text-muted-foreground tabular-nums">
            {page} / {pages}
          </span>
          <Button
            type="button"
            variant="outline"
            className="rounded-full"
            disabled={page >= pages}
            onClick={() => setPage((current) => current + 1)}
          >
            Trang sau
          </Button>
        </nav>
      )}
    </section>
  );
}
