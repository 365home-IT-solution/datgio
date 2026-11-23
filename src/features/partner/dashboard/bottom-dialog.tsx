"use client";

import {
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/**
 * Hiệu ứng mở/đóng hộp thoại của khu đối tác: điện thoại trượt từ đáy lên (bottom sheet), máy tính mờ
 * dần và phóng nhẹ. Chậm hơn mặc định của shadcn (100 ms) để chuyển động êm, không giật.
 */
export const DIALOG_MOTION = cn(
  "duration-300 ease-out motion-reduce:animate-none data-closed:duration-200 data-closed:ease-in",
  "sm:data-open:slide-in-from-bottom-3 sm:data-open:zoom-in-[0.97] sm:data-closed:zoom-out-[0.97]",
  "max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-t-3xl max-sm:rounded-b-none",
  "max-sm:data-open:fade-in-100 max-sm:data-open:zoom-in-100 max-sm:data-open:slide-in-from-bottom-full",
  "max-sm:data-closed:fade-out-100 max-sm:data-closed:zoom-out-100 max-sm:data-closed:slide-out-to-bottom-full",
);

/**
 * Nội dung hộp thoại của khu quản lý (đặt bên trong `<Dialog>`). `wide`: hộp rộng, tiêu đề lớn, nút ở
 * chân bên phải (kiểu "Bạn muốn đăng loại chỗ ở nào?").
 */
export function BottomDialogContent({
  title,
  description,
  footer,
  full,
  wide,
  className,
  children,
}: {
  title: string;
  /** Mô tả cho trình đọc màn hình (không hiển thị) */
  description?: string;
  footer?: React.ReactNode;
  /** Trên điện thoại chiếm gần hết chiều cao màn hình */
  full?: boolean;
  wide?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <DialogContent
      className={cn(
        "flex max-h-[92dvh] flex-col gap-0 p-0 sm:max-w-md sm:rounded-3xl",
        wide && "sm:max-w-3xl sm:rounded-[2rem]",
        DIALOG_MOTION,
        full && "max-sm:h-[92dvh]",
        className,
      )}
    >
      <DialogHeader className={cn("px-12 py-4", wide ? "sm:pt-8 sm:pb-6" : "border-b")}>
        <DialogTitle
          className={cn(
            "text-center leading-normal",
            wide && "text-xl font-semibold tracking-tight sm:text-2xl",
          )}
        >
          {title}
        </DialogTitle>
        <DialogDescription className="sr-only">{description ?? title}</DialogDescription>
      </DialogHeader>
      <div
        className={cn(
          "flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-4 sm:px-6",
          wide && "sm:px-8 sm:pt-0 sm:pb-8",
        )}
      >
        {children}
      </div>
      {footer && (
        <div
          className={cn(
            "flex items-center justify-between gap-3 border-t px-5 py-4 sm:px-6",
            wide && "sm:justify-end sm:px-8 sm:py-5",
          )}
        >
          {footer}
        </div>
      )}
    </DialogContent>
  );
}
