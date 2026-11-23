"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { routes } from "@/constants/routes";
import { DIALOG_MOTION } from "@/features/partner/dashboard/bottom-dialog";
import { BusinessIllustration } from "@/features/partner/dashboard/business-illustration";
import { isProfileComplete } from "@/features/partner/partner-data";
import { usePartnerStore } from "@/features/partner/partner-store";
import { cn } from "@/lib/utils";

/**
 * Nhắc thêm thông tin doanh nghiệp khi đã có bài đăng mà chưa đủ (ẩn ở chính trang Tài khoản).
 * Máy tính: thẻ giữa dải đầu trang. Điện thoại: thẻ nổi ngay trên thanh điều hướng dưới cùng (ẩn khi
 * đang có thanh thao tác `data-floating-bar`). Bấm vào thẻ mở popup giới thiệu và nút sang trang nhập thông tin.
 */
export function ProfileBanner() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const hasListings = usePartnerStore((state) => state.listings.length > 0);
  const profile = usePartnerStore((state) => state.profile);
  if (!hasListings || isProfileComplete(profile) || pathname === routes.partnerAccount) {
    return null;
  }

  return (
    <div className="max-md:fixed max-md:inset-x-0 max-md:bottom-16 max-md:z-30 md:border-b md:bg-muted/60 md:px-4 md:py-5 max-md:[body:has([data-floating-bar])_&]:hidden">
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className="mx-auto flex h-auto w-full max-w-md items-center justify-start gap-4 bg-card p-4 text-left whitespace-normal shadow-sm transition-shadow hover:bg-card hover:shadow-md max-md:max-w-none max-md:rounded-t-3xl max-md:rounded-b-none max-md:border-t max-md:shadow-[0_-4px_16px_color-mix(in_oklab,var(--foreground)_8%,transparent)] md:rounded-2xl"
          >
            <span className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-muted">
              <BusinessIllustration size={48} />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="text-xs font-normal text-muted-foreground">Tài khoản của bạn</span>
              <span className="truncate text-base font-semibold">
                Thêm thông tin doanh nghiệp của bạn
              </span>
              <span className="truncate text-sm font-normal text-muted-foreground">
                Cần thực hiện để nhận tiền chi trả
              </span>
            </span>
          </Button>
        </DialogTrigger>
        <DialogContent
          className={cn(
            "flex max-h-[92dvh] flex-col items-center gap-6 overflow-y-auto px-8 pt-8 pb-10 text-center sm:max-w-[30rem] sm:rounded-[2rem]",
            DIALOG_MOTION,
          )}
        >
          <p className="text-sm text-muted-foreground">Cần thực hiện để nhận tiền chi trả</p>
          <BusinessIllustration size={200} className="-my-2" />
          <DialogTitle className="font-heading text-3xl leading-tight font-semibold tracking-tight text-balance">
            Thêm thông tin doanh nghiệp của bạn
          </DialogTitle>
          <DialogDescription className="-mt-2 text-base text-muted-foreground">
            Hãy chia sẻ thông tin đăng ký và một số thông tin cơ bản về doanh nghiệp của bạn.
          </DialogDescription>
          <Button
            asChild
            size="lg"
            className="h-12 rounded-xl bg-foreground px-6 text-base text-background hover:bg-foreground/90"
          >
            <Link href={routes.partnerAccount} onClick={() => setOpen(false)}>
              Thêm thông tin chi tiết
            </Link>
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
