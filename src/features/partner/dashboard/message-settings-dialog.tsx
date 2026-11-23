"use client";

import { Archive, ArrowLeft, MessageSquareReply, Plus, Settings, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { BottomDialogContent } from "@/features/partner/dashboard/bottom-dialog";
import { usePartnerStore } from "@/features/partner/partner-store";

const MAX_REPLIES = 10;

/**
 * Cài đặt tin nhắn: quản lý mẫu trả lời nhanh (thêm/xoá) và mở các cuộc trò chuyện cũ (đã lưu trữ).
 */
export function MessageSettingsDialog({ onOpenArchived }: { onOpenArchived: () => void }) {
  const quickReplies = usePartnerStore((state) => state.quickReplies);
  const setQuickReplies = usePartnerStore((state) => state.setQuickReplies);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"menu" | "replies">("menu");
  const [text, setText] = useState("");

  const add = () => {
    const value = text.trim();
    if (!value || quickReplies.includes(value)) return;
    setQuickReplies([...quickReplies, value]);
    setText("");
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) setView("menu");
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="secondary"
          size="icon-lg"
          className="rounded-full"
          aria-label="Cài đặt tin nhắn"
        >
          <Settings />
        </Button>
      </DialogTrigger>
      <BottomDialogContent
        title={view === "menu" ? "Chế độ cài đặt tin nhắn" : "Tin nhắn trả lời nhanh"}
      >
        {view === "menu" ? (
          <ul className="flex flex-col">
            <li>
              <Button
                type="button"
                variant="ghost"
                className="h-14 w-full justify-start gap-4 rounded-xl px-2 text-base font-normal"
                onClick={() => setView("replies")}
              >
                <MessageSquareReply aria-hidden className="size-5" />
                Quản lý tin nhắn trả lời nhanh
              </Button>
            </li>
            <li>
              <Button
                type="button"
                variant="ghost"
                className="h-14 w-full justify-start gap-4 rounded-xl px-2 text-base font-normal"
                onClick={() => {
                  setOpen(false);
                  onOpenArchived();
                }}
              >
                <Archive aria-hidden className="size-5" />
                Các cuộc trò chuyện cũ
              </Button>
            </li>
          </ul>
        ) : (
          <div className="flex flex-col gap-4">
            <Button
              type="button"
              variant="ghost"
              className="-ml-2 self-start"
              onClick={() => setView("menu")}
            >
              <ArrowLeft />
              Cài đặt
            </Button>
            <p className="text-sm text-muted-foreground">
              Mẫu trả lời nhanh hiện phía trên ô soạn tin, bấm để chèn vào tin nhắn.
            </p>
            <ul className="flex flex-col gap-2">
              {quickReplies.length === 0 && (
                <li className="text-sm text-muted-foreground">Chưa có mẫu nào.</li>
              )}
              {quickReplies.map((reply) => (
                <li key={reply} className="flex items-start gap-2 rounded-xl border p-3">
                  <span className="flex-1 text-sm whitespace-pre-line">{reply}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Xoá mẫu: ${reply}`}
                    onClick={() => setQuickReplies(quickReplies.filter((item) => item !== reply))}
                  >
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
            {quickReplies.length < MAX_REPLIES && (
              <div className="flex flex-col gap-2">
                <Textarea
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  maxLength={500}
                  placeholder="Nhập mẫu tin nhắn mới"
                  aria-label="Mẫu tin nhắn mới"
                  className="min-h-20 rounded-xl text-base md:text-base"
                />
                <Button
                  type="button"
                  variant="outline"
                  className="self-start rounded-full"
                  disabled={!text.trim()}
                  onClick={add}
                >
                  <Plus />
                  Thêm mẫu
                </Button>
              </div>
            )}
          </div>
        )}
      </BottomDialogContent>
    </Dialog>
  );
}
