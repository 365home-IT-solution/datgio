"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { loadChat, markChatRead, sendChatMessage } from "@/features/account/chat-actions";
import type { ChatMessage } from "@/services/backend/account";
import { cn } from "@/lib/utils";

const POLL_MS = 5000;

const timeOf = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
        timeZone: "Asia/Ho_Chi_Minh",
      })
    : "";

/** Chat hỗ trợ với quản trị: hỏi lại mỗi 5 giây khi tab đang mở (chưa có WebSocket). */
export function SupportChat({
  initial,
  initialHasMore,
}: {
  initial: ChatMessage[];
  initialHasMore: boolean;
}) {
  const [messages, setMessages] = useState(initial);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);
  const lastId = messages.at(-1)?.id;

  const merge = useCallback((incoming: ChatMessage[]) => {
    setMessages((current) => {
      const known = new Set(current.map((m) => m.id));
      const added = incoming.filter((m) => !known.has(m.id));
      // Cập nhật cả trạng thái đã đọc của tin đã có
      const byId = new Map(incoming.map((m) => [m.id, m]));
      return [...current.map((m) => byId.get(m.id) ?? m), ...added];
    });
  }, []);

  useEffect(() => {
    void markChatRead();
  }, []);

  useEffect(() => {
    const tick = async () => {
      if (document.hidden) return;
      const result = await loadChat();
      if (!result.ok) return;
      merge(result.data.messages);
      if (result.data.unread > 0) void markChatRead();
    };
    const timer = setInterval(() => void tick(), POLL_MS);
    return () => clearInterval(timer);
  }, [merge]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [lastId]);

  const send = () => {
    const body = text.trim();
    if (!body) return;
    setError(null);
    startTransition(async () => {
      const result = await sendChatMessage(body);
      if (!result.ok) return setError(result.message);
      setText("");
      merge([result.data]);
    });
  };

  const older = () => {
    const first = messages[0]?.id;
    if (!first) return;
    startTransition(async () => {
      const result = await loadChat(first);
      if (!result.ok) return setError(result.message);
      setMessages((current) => [...result.data.messages, ...current]);
      setHasMore(result.data.hasMore);
    });
  };

  return (
    <div className="mt-8 flex h-[min(34rem,70vh)] flex-col rounded-2xl border">
      <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
        {hasMore && (
          <div className="text-center">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={older}
              className="rounded-full"
            >
              Xem tin cũ hơn
            </Button>
          </div>
        )}
        {messages.length === 0 && (
          <p className="py-10 text-center text-sm text-muted-foreground">
            Chưa có tin nhắn. Nhắn cho chúng tôi nếu bạn cần hỗ trợ về đơn đặt sân.
          </p>
        )}
        {messages.map((m) => {
          const mine = m.senderType === "customer";
          return (
            <div key={m.id} className={cn("flex flex-col", mine ? "items-end" : "items-start")}>
              <p
                className={cn(
                  "max-w-[85%] rounded-2xl px-4 py-2 text-sm break-words whitespace-pre-wrap",
                  mine ? "bg-primary text-primary-foreground" : "bg-muted",
                )}
              >
                {m.body}
              </p>
              <span className="mt-1 text-xs text-muted-foreground tabular-nums">
                {mine ? "" : `${m.senderName ?? "Hỗ trợ"} · `}
                {timeOf(m.createdAt)}
                {mine && m.readAt ? " · Đã xem" : ""}
              </span>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>
      <form
        className="border-t p-3"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        {error && (
          <p role="alert" className="mb-2 text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex items-end gap-2">
          <Textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                send();
              }
            }}
            maxLength={2000}
            rows={2}
            placeholder="Nhập tin nhắn (Enter để gửi, Shift+Enter xuống dòng)"
            aria-label="Nội dung tin nhắn"
            className="min-h-0 resize-none rounded-xl"
          />
          <Button type="submit" disabled={pending || !text.trim()} className="h-10 rounded-xl px-5">
            Gửi
          </Button>
        </div>
      </form>
    </div>
  );
}
