"use client";

import { ArrowLeft, LoaderCircle, Lock, LockOpen, Send } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  chatConversations,
  chatOpenThread,
  chatSendMessage,
  chatSetStatus,
} from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatAgo, formatClock, formatMoney } from "@/features/admin/format";
import { cn } from "@/lib/utils";
import type { ChatConversationList, ChatThread } from "@/types/admin";
import { StatusPill } from "./list-ui";

const POLL_MS = 5000;

/**
 * Tin nhắn khách hàng: danh sách cuộc trò chuyện bên trái, khung chat bên phải (kênh chung và kênh riêng từng đơn).
 * Chưa có WebSocket nên hỏi lại backend mỗi 5 giây khi tab đang mở; mở một kênh là đánh dấu tin của khách đã đọc.
 */
export function CustomerChat({ initial }: { initial: ChatConversationList }) {
  const [list, setList] = useState(initial);
  const [search, setSearch] = useState("");
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<number | null>(null);
  const [thread, setThread] = useState<ChatThread | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const bottom = useRef<HTMLDivElement>(null);
  const lastCount = useRef(0);
  // Lượt tải cũ về sau không được ghi đè lượt mới hơn (đổi kênh nhanh, hỏi định kỳ chồng nhau)
  const ticket = useRef(0);

  const refreshList = useCallback(async () => {
    const result = await chatConversations(search, onlyUnread).catch(() => null);
    if (result?.ok) setList(result.data);
  }, [search, onlyUnread]);

  const loadThread = useCallback(async (id: string, order: number | null) => {
    const mine = ++ticket.current;
    const result = await chatOpenThread(id, order).catch(() => null);
    if (mine !== ticket.current) return;
    if (!result) return setError("Không tải được tin nhắn.");
    if (!result.ok) return setError(result.message);
    setError("");
    setThread(result.data);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.hidden) return;
      void refreshList();
      if (openId) void loadThread(openId, orderId);
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [refreshList, loadThread, openId, orderId]);

  useEffect(() => {
    const timer = setTimeout(() => void refreshList(), 300);
    return () => clearTimeout(timer);
  }, [refreshList]);

  useEffect(() => {
    const count = thread?.messages.length ?? 0;
    if (count !== lastCount.current) bottom.current?.scrollIntoView({ block: "end" });
    lastCount.current = count;
  }, [thread]);

  const open = (id: string, order: number | null) => {
    setOpenId(id);
    setOrderId(order);
    setThread((current) => (current?.conversation.id === id ? current : null));
    lastCount.current = -1;
    void loadThread(id, order).then(refreshList);
  };

  const send = async () => {
    const text = draft.trim();
    if (!openId || !text || sending) return;
    setSending(true);
    setError("");
    const result = await chatSendMessage(openId, text, orderId).catch(() => null);
    setSending(false);
    if (!result) return setError("Không gửi được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setDraft("");
    await loadThread(openId, orderId);
    void refreshList();
  };

  const toggleStatus = async () => {
    if (!thread) return;
    const next = thread.conversation.status === "closed" ? "open" : "closed";
    const result = await chatSetStatus(thread.conversation.id, next).catch(() => null);
    if (!result || !result.ok)
      return setError(result && !result.ok ? result.message : "Không đổi được.");
    await loadThread(thread.conversation.id, orderId);
    void refreshList();
  };

  const customer = thread?.conversation.customer;
  const closed = thread?.conversation.status === "closed";

  return (
    <div className="grid min-h-[70dvh] gap-3 md:grid-cols-[22rem_minmax(0,1fr)]">
      <section
        aria-label="Cuộc trò chuyện"
        className={cn(
          "flex min-h-0 flex-col overflow-hidden rounded-3xl bg-background",
          openId && "hidden md:flex",
        )}
      >
        <div className="flex flex-col gap-2 p-4">
          <Input
            aria-label="Tìm khách theo tên hoặc số điện thoại"
            placeholder="Tìm tên hoặc số điện thoại"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="h-11 rounded-full px-4"
          />
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="text-muted-foreground">{list.unreadTotal} cuộc chưa đọc</span>
            <Button
              type="button"
              variant="outline"
              aria-pressed={onlyUnread}
              className={cn(
                "h-9 rounded-full px-3 text-sm",
                onlyUnread &&
                  "border-foreground bg-foreground text-background hover:bg-foreground/90 hover:text-background",
              )}
              onClick={() => setOnlyUnread((value) => !value)}
            >
              Chỉ chưa đọc
            </Button>
          </div>
        </div>
        <ul className="flex flex-1 flex-col gap-1 overflow-y-auto px-2 pb-3">
          {list.items.length === 0 && (
            <li className="p-6 text-center text-sm text-muted-foreground">
              Chưa có cuộc trò chuyện nào.
            </li>
          )}
          {list.items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => open(item.id, null)}
                aria-current={item.id === openId}
                className={cn(
                  "flex w-full flex-col gap-1 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-muted/70",
                  item.id === openId && "bg-muted",
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "truncate text-sm",
                      item.unread > 0 ? "font-semibold" : "font-medium",
                    )}
                  >
                    {item.customer.name}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {formatAgo(item.lastMessageAt)}
                  </span>
                </span>
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs text-muted-foreground">
                    {item.preview ?? item.customer.phone ?? "Chưa có tin nhắn"}
                  </span>
                  {item.unread > 0 && <StatusPill tone="bad">{item.unread}</StatusPill>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-label="Khung chat"
        className={cn(
          "flex min-h-0 flex-col overflow-hidden rounded-3xl bg-background",
          !openId && "hidden md:flex",
        )}
      >
        {!openId || !thread ? (
          <div className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground">
            {openId ? (
              <LoaderCircle aria-label="Đang tải" className="animate-spin" />
            ) : (
              "Chọn một cuộc trò chuyện để xem tin nhắn."
            )}
          </div>
        ) : (
          <>
            <header className="flex flex-wrap items-center gap-3 border-b p-4">
              <Button
                type="button"
                variant="outline"
                className="h-9 rounded-full px-3 md:hidden"
                aria-label="Về danh sách"
                onClick={() => {
                  setOpenId(null);
                  setThread(null);
                }}
              >
                <ArrowLeft aria-hidden />
              </Button>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-base font-semibold">{customer?.name}</h2>
                <p className="truncate text-xs text-muted-foreground">{customer?.phone}</p>
              </div>
              {closed && <StatusPill tone="neutral">Đã đóng</StatusPill>}
              <Button
                type="button"
                variant="outline"
                className="h-9 rounded-full px-3 text-sm"
                onClick={() => void toggleStatus()}
              >
                {closed ? <LockOpen aria-hidden /> : <Lock aria-hidden />}
                {closed ? "Mở lại" : "Đóng"}
              </Button>
            </header>

            <div
              className="flex gap-2 overflow-x-auto border-b px-4 py-2"
              role="tablist"
              aria-label="Kênh chat"
            >
              <ChannelTab
                active={orderId === null}
                label="Chung"
                unread={thread.generalUnread}
                onClick={() => open(thread.conversation.id, null)}
              />
              {thread.orders.map((order) => (
                <ChannelTab
                  key={order.id}
                  active={orderId === order.id}
                  label={`Đơn ${order.code ?? order.id}`}
                  unread={order.unread}
                  onClick={() => open(thread.conversation.id, order.id)}
                />
              ))}
            </div>

            {thread.order && (
              <p className="border-b bg-muted/40 px-4 py-2 text-xs text-muted-foreground">
                Đơn {thread.order.code}
                {thread.order.status ? ` · ${thread.order.status}` : ""}
                {thread.order.buyerName ? ` · ${thread.order.buyerName}` : ""}
                {thread.order.amount !== null ? ` · ${formatMoney(thread.order.amount)}` : ""}
              </p>
            )}

            <div className="flex min-h-64 flex-1 flex-col gap-2 overflow-y-auto p-4">
              {thread.hasMore && (
                <p className="text-center text-xs text-muted-foreground">Hiện 50 tin gần nhất.</p>
              )}
              {thread.messages.length === 0 && (
                <p className="m-auto text-sm text-muted-foreground">Chưa có tin nhắn ở kênh này.</p>
              )}
              {thread.messages.map((message) => {
                const mine = message.senderType === "admin";
                return (
                  <div
                    key={message.id}
                    className={cn("flex flex-col gap-0.5", mine ? "items-end" : "items-start")}
                  >
                    <div
                      className={cn(
                        "max-w-[80%] rounded-2xl px-4 py-2 text-sm break-words whitespace-pre-line",
                        mine ? "bg-foreground text-background" : "bg-muted",
                      )}
                    >
                      {message.body}
                    </div>
                    <span className="px-1 text-[11px] text-muted-foreground">
                      {mine && message.senderName ? `${message.senderName} · ` : ""}
                      {formatClock(message.createdAt)}
                      {mine && message.readAt ? " · Khách đã đọc" : ""}
                    </span>
                  </div>
                );
              })}
              <div ref={bottom} />
            </div>

            <form
              className="flex flex-col gap-2 border-t p-4"
              onSubmit={(event) => {
                event.preventDefault();
                void send();
              }}
            >
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <div className="flex items-end gap-2">
                <Textarea
                  aria-label="Nội dung tin nhắn"
                  placeholder="Nhập tin nhắn (Enter để gửi, Shift+Enter xuống dòng)"
                  rows={2}
                  maxLength={2000}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (
                      event.key === "Enter" &&
                      !event.shiftKey &&
                      !event.nativeEvent.isComposing
                    ) {
                      event.preventDefault();
                      void send();
                    }
                  }}
                  className="min-h-12 rounded-2xl px-4 py-3 text-sm"
                />
                <Button
                  type="submit"
                  disabled={sending || draft.trim() === ""}
                  className="h-12 rounded-full bg-foreground px-5 text-background hover:bg-foreground/90"
                >
                  {sending ? (
                    <LoaderCircle aria-hidden className="animate-spin" />
                  ) : (
                    <Send aria-hidden />
                  )}
                  Gửi
                </Button>
              </div>
            </form>
          </>
        )}
      </section>
    </div>
  );
}

function ChannelTab({
  active,
  label,
  unread,
  onClick,
}: {
  active: boolean;
  label: string;
  unread: number;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      role="tab"
      aria-selected={active}
      variant="outline"
      onClick={onClick}
      className={cn(
        "h-9 shrink-0 rounded-full px-3 text-sm",
        active &&
          "border-foreground bg-foreground text-background hover:bg-foreground/90 hover:text-background",
      )}
    >
      {label}
      {unread > 0 && <span className="ml-1 font-semibold">({unread})</span>}
    </Button>
  );
}
