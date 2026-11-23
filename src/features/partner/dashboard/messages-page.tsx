"use client";

import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ChevronRight,
  MessagesSquare,
  Search,
  SendHorizontal,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/features/partner/dashboard/empty-state";
import { ListingThumb } from "@/features/partner/dashboard/listing-thumb";
import { MessageSettingsDialog } from "@/features/partner/dashboard/message-settings-dialog";
import type { Conversation } from "@/features/partner/partner-data";
import { usePartnerStore } from "@/features/partner/partner-store";
import { APPEAR, FADE } from "@/features/partner/motion";
import { cn } from "@/lib/utils";

const timeOf = (iso: string) =>
  new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
  }).format(new Date(iso));

const lastOf = (conversation: Conversation) => conversation.messages.at(-1);

/**
 * Tin nhắn: danh sách cuộc trò chuyện (tìm theo khách, bài đăng hoặc nội dung), các cuộc trò chuyện cũ
 * (đã lưu trữ), cài đặt (mẫu trả lời nhanh) và khung trò chuyện. Điện thoại hiện danh sách hoặc khung
 * trò chuyện; máy tính hiện cả hai.
 */
export function MessagesPage() {
  const conversations = usePartnerStore((state) => state.conversations);
  const listings = usePartnerStore((state) => state.listings);
  const quickReplies = usePartnerStore((state) => state.quickReplies);
  const sendMessage = usePartnerStore((state) => state.sendMessage);
  const markRead = usePartnerStore((state) => state.markRead);
  const setArchived = usePartnerStore((state) => state.setArchived);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [text, setText] = useState("");

  const listingOf = (conversation: Conversation) =>
    listings.find((listing) => listing.id === conversation.listingId);
  const archivedCount = conversations.filter((conversation) => conversation.archived).length;
  const needle = query.trim().toLowerCase();
  const visible = conversations
    .filter((conversation) =>
      // Khi tìm: tìm trong mọi cuộc trò chuyện, kể cả đã lưu trữ
      needle
        ? [
            conversation.guestName,
            listingOf(conversation)?.title ?? "",
            ...conversation.messages.map((message) => message.text),
          ].some((value) => value.toLowerCase().includes(needle))
        : Boolean(conversation.archived) === showArchived,
    )
    .sort((a, b) => (lastOf(b)?.at ?? "").localeCompare(lastOf(a)?.at ?? ""));
  const active = conversations.find((conversation) => conversation.id === activeId);

  const open = (conversation: Conversation) => {
    setActiveId(conversation.id);
    if (conversation.unread) markRead(conversation.id);
  };
  const send = (event: React.FormEvent) => {
    event.preventDefault();
    if (!active || !text.trim()) return;
    sendMessage(active.id, text.trim());
    setText("");
  };
  const stopSearch = () => {
    setSearching(false);
    setQuery("");
  };

  const listTitle = showArchived ? "Các cuộc trò chuyện cũ" : "Tin nhắn";

  return (
    <div className="grid w-full flex-1 grid-cols-1 md:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <section
        aria-label="Danh sách tin nhắn"
        className={cn(
          "flex flex-col px-4 py-6 sm:px-6 md:border-r",
          active ? "hidden md:flex" : FADE,
        )}
      >
        {searching ? (
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => event.key === "Escape" && stopSearch()}
                placeholder="Tìm kiếm tất cả tin nhắn"
                aria-label="Tìm kiếm tất cả tin nhắn"
                className="h-12 rounded-full border-2 border-foreground pl-12 text-base md:text-base"
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              className="px-2 font-semibold"
              onClick={stopSearch}
            >
              Hủy
            </Button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1">
              {showArchived && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-lg"
                  className="-ml-2 rounded-full"
                  aria-label="Về hộp thư"
                  onClick={() => setShowArchived(false)}
                >
                  <ArrowLeft />
                </Button>
              )}
              <h1 className="truncate text-2xl font-semibold tracking-tight">{listTitle}</h1>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="icon-lg"
                className="rounded-full"
                aria-label="Tìm tin nhắn"
                onClick={() => setSearching(true)}
              >
                <Search />
              </Button>
              <MessageSettingsDialog onOpenArchived={() => setShowArchived(true)} />
            </div>
          </div>
        )}

        {visible.length === 0 ? (
          needle ? (
            <p className="py-10 text-center text-muted-foreground">Không tìm thấy tin nhắn.</p>
          ) : (
            <EmptyState
              icon={MessagesSquare}
              image={{ src: "/icons/no-messages.png", width: 1536, height: 1024 }}
              title={showArchived ? "Chưa có cuộc trò chuyện cũ" : "Hộp thư của bạn trống"}
              description={
                showArchived
                  ? "Cuộc trò chuyện bạn lưu trữ sẽ nằm ở đây."
                  : "Hãy quay lại đây khi có cuộc trò chuyện mới với khách."
              }
            />
          )
        ) : (
          <ul className="mt-4 flex flex-col">
            {visible.map((conversation) => {
              const listing = listingOf(conversation);
              const last = lastOf(conversation);
              return (
                <li key={conversation.id}>
                  <Button
                    type="button"
                    variant="ghost"
                    aria-current={conversation.id === activeId ? "true" : undefined}
                    onClick={() => open(conversation)}
                    className={cn(
                      "h-auto w-full justify-start gap-3 rounded-2xl p-3 text-left whitespace-normal",
                      conversation.id === activeId && "bg-muted",
                    )}
                  >
                    {listing && <ListingThumb listing={listing} className="size-12" />}
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className={cn("truncate", conversation.unread > 0 && "font-bold")}>
                          {conversation.guestName}
                          {conversation.unread > 0 && ` (${conversation.unread} mới)`}
                        </span>
                        {last && (
                          <span className="shrink-0 text-xs font-normal text-muted-foreground">
                            {timeOf(last.at)}
                          </span>
                        )}
                      </span>
                      <span className="truncate text-sm font-normal text-muted-foreground">
                        {last?.text ?? listing?.title}
                      </span>
                    </span>
                  </Button>
                </li>
              );
            })}
          </ul>
        )}

        {!showArchived && !needle && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => setShowArchived(true)}
            className="mt-auto h-14 w-full justify-between rounded-none border-t px-0 text-base font-normal text-muted-foreground hover:bg-transparent"
          >
            Các cuộc trò chuyện cũ{archivedCount > 0 && ` (${archivedCount})`}
            <ChevronRight aria-hidden />
          </Button>
        )}
      </section>

      <section
        aria-label={active ? `Trò chuyện với ${active.guestName}` : "Khung trò chuyện"}
        key={active?.id ?? "none"}
        className={cn("flex min-h-[60dvh] min-w-0 flex-col", !active && "hidden md:flex", APPEAR)}
      >
        {active ? (
          <>
            <div className="flex items-center gap-3 border-b px-4 py-4 sm:px-6">
              <Button
                type="button"
                variant="ghost"
                size="icon-lg"
                className="md:hidden"
                aria-label="Về danh sách tin nhắn"
                onClick={() => setActiveId(null)}
              >
                <ArrowLeft />
              </Button>
              <div className="flex min-w-0 flex-1 flex-col">
                <h2 className="truncate font-semibold">{active.guestName}</h2>
                <p className="truncate text-sm text-muted-foreground">{listingOf(active)?.title}</p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-lg"
                aria-label={active.archived ? "Đưa về hộp thư" : "Lưu trữ cuộc trò chuyện"}
                onClick={() => {
                  setArchived(active.id, !active.archived);
                  setActiveId(null);
                }}
              >
                {active.archived ? <ArchiveRestore /> : <Archive />}
              </Button>
            </div>
            <ol className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-6 sm:px-6">
              {active.messages.map((message) => (
                <li
                  key={message.id}
                  className={cn(
                    "flex max-w-[80%] flex-col gap-1",
                    message.from === "host" ? "items-end self-end" : "self-start",
                  )}
                >
                  <span
                    className={cn(
                      "rounded-2xl px-4 py-2.5 whitespace-pre-line",
                      message.from === "host" ? "bg-primary text-primary-foreground" : "bg-muted",
                    )}
                  >
                    {message.text}
                  </span>
                  <span className="text-xs text-muted-foreground">{timeOf(message.at)}</span>
                </li>
              ))}
            </ol>
            {quickReplies.length > 0 && (
              <div
                role="group"
                aria-label="Trả lời nhanh"
                className="flex gap-2 overflow-x-auto border-t px-4 pt-3 sm:px-6"
              >
                {quickReplies.map((reply) => (
                  <Button
                    key={reply}
                    type="button"
                    variant="outline"
                    size="sm"
                    title={reply}
                    className="max-w-64 shrink-0 justify-start overflow-hidden rounded-full"
                    onClick={() => setText(text ? `${text} ${reply}` : reply)}
                  >
                    <span className="min-w-0 truncate">{reply}</span>
                  </Button>
                ))}
              </div>
            )}
            <form onSubmit={send} className="flex items-end gap-2 p-4 sm:px-6">
              <Textarea
                value={text}
                onChange={(event) => setText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) send(event);
                }}
                placeholder="Nhập tin nhắn"
                aria-label="Nội dung tin nhắn"
                maxLength={2000}
                className="max-h-40 min-h-11 rounded-2xl text-base md:text-base"
              />
              <Button
                type="submit"
                size="icon-lg"
                className="rounded-full"
                aria-label="Gửi"
                disabled={!text.trim()}
              >
                <SendHorizontal />
              </Button>
            </form>
          </>
        ) : (
          <p className="m-auto px-6 text-center text-muted-foreground">
            {conversations.length ? "Chọn một cuộc trò chuyện để xem tin nhắn." : ""}
          </p>
        )}
      </section>
    </div>
  );
}
