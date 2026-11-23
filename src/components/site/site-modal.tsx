"use client";

import { ArrowLeft, X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** Lớp nền mờ: đen 40%, không làm nhoè nền (như mẫu Airbnb) */
export const MODAL_OVERLAY = "bg-black/40 duration-300 supports-backdrop-filter:backdrop-blur-none";

const CLOSE_BUTTON = "size-8 rounded-full hover:bg-muted [&_svg]:size-4";

/**
 * Cửa sổ kiểu Airbnb cho website công khai (mô tả, danh sách tiện nghi...):
 * - Máy tính: hộp 780px giữa màn hình, bo 32px, đổ bóng; không có thanh tiêu đề, chỉ một nút
 *   X ở góc (trái hoặc phải), tiêu đề lớn nằm trong thân cửa sổ.
 * - Điện thoại: phủ toàn màn hình, trượt từ dưới lên, nút mũi tên quay lại ở góc trái.
 */
export function SiteModal({
  title,
  description,
  trigger,
  footer,
  open,
  onOpenChange,
  closeSide = "left",
  tall = false,
  className,
  children,
}: {
  /** Tiêu đề lớn đầu thân cửa sổ */
  title: string;
  /** Mô tả cho trình đọc màn hình */
  description: string;
  trigger?: React.ReactNode;
  /** Chân cố định có đường kẻ trên (vd nút Đặt phòng) */
  footer?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Góc đặt nút X trên máy tính (mẫu: mô tả bên trái, tiện nghi bên phải) */
  closeSide?: "left" | "right";
  /** Cao gần hết màn hình kể cả khi nội dung ngắn (danh sách dài có ô tìm kiếm) */
  tall?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogPortal>
        <DialogOverlay className={MODAL_OVERLAY} />
        <DialogPrimitive.Content
          // Focus vào khung cửa sổ (không vào nút đóng) để khỏi hiện viền focus ngay khi mở;
          // Tab vẫn đi tới nút đóng và các ô trong cửa sổ như bình thường
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (event.currentTarget as HTMLElement).focus();
          }}
          className={cn(
            "fixed inset-0 z-50 flex flex-col bg-background text-foreground outline-none",
            "duration-300 ease-out data-open:animate-in data-open:slide-in-from-bottom data-closed:animate-out data-closed:slide-out-to-bottom",
            "sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[calc(100dvh-5rem)] sm:w-[min(780px,calc(100%-4rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:overflow-hidden sm:rounded-[32px] sm:shadow-[0_8px_28px_rgb(0_0_0/0.28)] sm:data-open:fade-in-0 sm:data-open:slide-in-from-bottom-16 sm:data-closed:fade-out-0 sm:data-closed:slide-out-to-bottom-16",
            tall && "sm:h-[calc(100dvh-5rem)]",
          )}
        >
          <div
            className={cn(
              "flex h-16 shrink-0 items-center px-4 sm:h-[72px] sm:px-6",
              closeSide === "right" && "sm:justify-end",
            )}
          >
            <DialogClose asChild>
              <Button type="button" variant="ghost" size="icon" className={CLOSE_BUTTON}>
                <ArrowLeft aria-hidden className="sm:hidden" />
                <X aria-hidden className="max-sm:hidden" />
                <span className="sr-only">Đóng</span>
              </Button>
            </DialogClose>
          </div>
          <div
            className={cn(
              "min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-8 sm:pb-6",
              className,
            )}
          >
            <DialogTitle className="mb-6 text-[28px] leading-tight font-semibold sm:mb-8 sm:text-[26px]">
              {title}
            </DialogTitle>
            <DialogDescription className="sr-only">{description}</DialogDescription>
            {children}
          </div>
          {footer && <footer className="shrink-0 border-t px-6 py-4">{footer}</footer>}
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
