"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { pollFundMessages, sendFundMessage } from "@/features/fund/actions";
import { pollTeamMessages, sendTeamMessage } from "@/features/team/actions";
import { cn } from "@/lib/utils";
import type { TeamMessage } from "@/types/team";

const POLL_MS = 5000;

const clock = (iso: string) =>
  new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(iso));

/** Chat nhóm: tin đã có từ server, rồi hỏi lại tin mới mỗi 5 giây (chưa có thời gian thực) */
export function TeamChat({
  code,
  initial,
  kind = "team",
}: {
  code: string;
  initial: TeamMessage[];
  /** Chat của nhóm hoặc của quỹ góp tiền (cùng giao diện, khác API) */
  kind?: "team" | "fund";
}) {
  const poll = kind === "fund" ? pollFundMessages : pollTeamMessages;
  const post = kind === "fund" ? sendFundMessage : sendTeamMessage;
  const [messages, setMessages] = useState(initial);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const lastId = useRef(initial.at(-1)?.id ?? 0);
  const bottom = useRef<HTMLDivElement>(null);

  const append = (items: TeamMessage[]) => {
    if (items.length === 0) return;
    lastId.current = Math.max(lastId.current, items.at(-1)?.id ?? 0);
    setMessages((current) => {
      const known = new Set(current.map((item) => item.id));
      return [...current, ...items.filter((item) => !known.has(item.id))];
    });
  };

  useEffect(() => {
    let stopped = false;
    const tick = async () => {
      if (document.hidden) return;
      const result = await poll(code, lastId.current || undefined).catch(() => null);
      if (!stopped && result?.ok) append(result.data);
    };
    const timer = setInterval(() => void tick(), POLL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [code, poll]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setSending(true);
    setError("");
    const result = await post(code, body).catch(() => null);
    setSending(false);
    if (!result) return setError("Không gửi được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setText("");
    append([result.data]);
  };

  return (
    <section aria-labelledby="chat" className="flex flex-col gap-3">
      <h2 id="chat" className="font-semibold">
        {kind === "fund" ? "Chat quỹ" : "Chat nhóm"}
      </h2>
      <div className="flex h-80 flex-col gap-2 overflow-y-auto rounded-2xl border p-3">
        {messages.length === 0 && (
          <p className="m-auto text-sm text-muted-foreground">Chưa có tin nhắn nào.</p>
        )}
        {messages.map((message) => (
          <div
            key={message.id}
            className={cn(
              "max-w-[85%] rounded-2xl px-3 py-2 text-sm",
              message.isMine
                ? "self-end bg-primary text-primary-foreground"
                : "self-start bg-muted",
            )}
          >
            {!message.isMine && <p className="text-xs font-medium opacity-70">{message.name}</p>}
            <p className="break-words whitespace-pre-wrap">{message.body}</p>
            <p className="mt-1 text-[10px] opacity-60">{clock(message.createdAt)}</p>
          </div>
        ))}
        <div ref={bottom} />
      </div>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <input
          className="h-10 min-w-0 flex-1 rounded-xl border bg-background px-3 text-sm"
          aria-label="Tin nhắn"
          placeholder="Nhập tin nhắn"
          maxLength={1000}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <Button type="submit" className="h-10 rounded-xl" disabled={sending || !text.trim()}>
          Gửi
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
