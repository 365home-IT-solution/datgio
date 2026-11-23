"use client";

import { Check, Heart, Share } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Nút Chia sẻ và Lưu của trang phòng.
 * - `text` (máy tính): nút chữ gạch chân cạnh tiêu đề.
 * - `overlay` (điện thoại): nút tròn trắng nằm trên ảnh.
 * - `dark`: chỉ biểu tượng, màu trắng, cho trình xem ảnh nền đen.
 * Chưa có tài khoản khách nên "Lưu" chỉ giữ trạng thái trên trang (giống thẻ chỗ ở).
 */
export function RoomActions({
  name,
  variant = "text",
  className,
}: {
  name: string;
  variant?: "text" | "overlay" | "dark";
  className?: string;
}) {
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  // Hai kiểu chỉ có biểu tượng
  const overlay = variant !== "text";

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: name, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Người dùng đóng hộp chia sẻ hoặc trình duyệt chặn clipboard: không cần báo lỗi
    }
  };

  const buttonClass =
    variant === "overlay"
      ? "size-9 rounded-full bg-card/95 shadow-sm hover:bg-card"
      : variant === "dark"
        ? "size-9 rounded-full text-white hover:bg-white/15 hover:text-white"
        : "h-9 gap-2 rounded-lg px-2 font-medium underline underline-offset-2";

  return (
    <div className={cn("flex items-center", overlay ? "gap-3" : "gap-1", className)}>
      <Button
        type="button"
        variant="ghost"
        size={overlay ? "icon" : "default"}
        aria-label={overlay ? (copied ? "Đã sao chép liên kết" : "Chia sẻ") : undefined}
        onClick={share}
        className={buttonClass}
      >
        {copied ? <Check aria-hidden /> : <Share aria-hidden />}
        {!overlay && (copied ? "Đã sao chép" : "Chia sẻ")}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size={overlay ? "icon" : "default"}
        aria-pressed={saved}
        aria-label={overlay ? (saved ? `Bỏ lưu ${name}` : `Lưu ${name}`) : undefined}
        onClick={() => setSaved((value) => !value)}
        className={buttonClass}
      >
        <Heart aria-hidden className={cn(saved && "fill-destructive text-destructive")} />
        {!overlay && (saved ? "Đã lưu" : "Lưu")}
      </Button>
    </div>
  );
}
