"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogPortal,
  DialogTitle,
} from "@/components/ui/dialog";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import { isExternal, safeHref } from "@/lib/safe-url";
import type { SitePopupImage } from "@/services/backend/public-content";

const SEEN_KEY = "site-popup-seen";

/** Mỗi phiên trình duyệt chỉ hiện một lần; bấm đóng thì sang ảnh kế, hết ảnh thì thôi. */
export function SitePopup({ items }: { items: SitePopupImage[] }) {
  const [index, setIndex] = useState(-1);

  useEffect(() => {
    if (items.length === 0) return;
    try {
      if (sessionStorage.getItem(SEEN_KEY) === "1") return;
      sessionStorage.setItem(SEEN_KEY, "1");
    } catch {
      // Trình duyệt chặn sessionStorage: vẫn hiện, chỉ không nhớ được là đã xem
    }
    const timer = setTimeout(() => setIndex(0), 1200);
    return () => clearTimeout(timer);
  }, [items.length]);

  const current = items[index];
  if (!current) return null;
  const href = safeHref(current.url);

  const image = (
    <Image
      src={current.imageUrl}
      alt="Thông báo từ datgio.vn"
      width={720}
      height={720}
      unoptimized
      className="h-auto max-h-[80dvh] w-full rounded-2xl object-contain"
    />
  );

  return (
    <Dialog
      open
      onOpenChange={(open) =>
        !open && setIndex((value) => (value + 1 < items.length ? value + 1 : -1))
      }
    >
      <DialogPortal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 z-50 w-[min(26rem,calc(100%-2rem))] -translate-x-1/2 -translate-y-1/2 outline-none"
        >
          <DialogTitle className="sr-only">Thông báo</DialogTitle>
          <DialogDescription className="sr-only">
            Thông báo và ưu đãi từ datgio.vn
          </DialogDescription>
          {href ? (
            <Link
              href={href}
              {...(isExternal(href) && { target: "_blank", rel: "noopener noreferrer" })}
              onClick={() => setIndex(-1)}
            >
              {image}
            </Link>
          ) : (
            image
          )}
          <DialogClose asChild>
            <Button
              type="button"
              size="icon"
              variant="secondary"
              className="absolute -top-3 -right-3 size-9 rounded-full shadow-md"
            >
              <X aria-hidden />
              <span className="sr-only">Đóng</span>
            </Button>
          </DialogClose>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
