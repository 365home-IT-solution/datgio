"use client";

import { Dialog as DialogPrimitive } from "radix-ui";
import { MODAL_OVERLAY } from "@/components/site/site-modal";
import {
  Dialog,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAccountStore } from "@/features/account/account-store";
import { AuthFlow } from "@/features/account/components/auth-flow";
import { cn } from "@/lib/utils";

/**
 * Cửa sổ "Đăng nhập hoặc đăng ký" kiểu Airbnb, gắn một lần trong layout khách; mở từ bất kỳ đâu bằng
 * `useAccountStore().openAuth()`. Máy tính: hộp 480px bo 32px giữa màn hình; điện thoại: toàn màn hình.
 */
export function AuthDialog() {
  const open = useAccountStore((state) => state.authOpen);
  const step = useAccountStore((state) => state.authStep);
  const setOpen = useAccountStore((state) => state.setAuthOpen);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogPortal>
        <DialogOverlay className={MODAL_OVERLAY} />
        <DialogPrimitive.Content
          // Focus vào khung cửa sổ (không vào nút đóng) để khỏi hiện viền focus ngay khi mở
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (event.currentTarget as HTMLElement).focus();
          }}
          className={cn(
            "fixed inset-0 z-50 flex flex-col bg-background text-foreground outline-none",
            "duration-300 ease-out data-open:animate-in data-open:slide-in-from-bottom data-closed:animate-out data-closed:slide-out-to-bottom",
            "sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[calc(100dvh-5rem)] sm:w-[min(480px,calc(100%-4rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:overflow-hidden sm:rounded-[32px] sm:shadow-[0_0_0_1px_rgb(0_0_0/0.02),0_8px_24px_rgb(0_0_0/0.1)] sm:data-open:fade-in-0 sm:data-open:slide-in-from-bottom-16 sm:data-closed:fade-out-0 sm:data-closed:slide-out-to-bottom-16",
          )}
        >
          <DialogDescription className="sr-only">
            Đăng nhập hoặc tạo tài khoản datgio.vn bằng số điện thoại.
          </DialogDescription>
          <AuthFlow
            initialStep={step}
            titleAs={DialogTitle}
            onClose={() => setOpen(false)}
            onDone={() => setOpen(false)}
          />
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
