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
import type { PopupSettings } from "@/features/site-content/popup-settings";

const SEEN_KEY = "site-popup-seen";
const SEEN_AT_KEY = "site-popup-seen-at";
const DAY_MS = 24 * 60 * 60 * 1000;

/** Đã đến lúc hiện lại chưa, theo tần suất admin chọn (mặc định mỗi phiên một lần). Trình duyệt chặn lưu trữ thì vẫn hiện. */
function dueToShow(frequency: PopupSettings["frequency"]): boolean {
  try {
    if (frequency === "always") return true;
    if (frequency === "session") return sessionStorage.getItem(SEEN_KEY) !== "1";
    const at = Number(localStorage.getItem(SEEN_AT_KEY));
    if (!at) return true;
    return frequency === "day" ? Date.now() - at > DAY_MS : false;
  } catch {
    return true;
  }
}

function markShown(frequency: PopupSettings["frequency"]) {
  try {
    if (frequency === "session") sessionStorage.setItem(SEEN_KEY, "1");
    else if (frequency !== "always") localStorage.setItem(SEEN_AT_KEY, String(Date.now()));
  } catch {
    // Trình duyệt chặn lưu trữ: chỉ không nhớ được là đã xem
  }
}

/**
 * Popup trang chủ: ảnh do admin chọn ở mục Popup; tiêu đề, nút, lúc hiện (ngay, sau N giây, khi cuộn, khi sắp rời trang)
 * và tần suất hiện lại đặt ở Cài đặt > Thương hiệu > Popup. Bấm đóng thì sang ảnh kế, hết ảnh thì thôi.
 */
export function SitePopup({
  items,
  settings,
}: {
  items: SitePopupImage[];
  settings: PopupSettings;
}) {
  const [index, setIndex] = useState(-1);
  const { mode, delaySeconds, scrollPercent, frequency } = settings;

  useEffect(() => {
    if (items.length === 0 || !dueToShow(frequency)) return;
    let done = false;
    const cleanups: (() => void)[] = [];
    const open = () => {
      if (done) return;
      done = true;
      markShown(frequency);
      cleanups.forEach((cleanup) => cleanup());
      setIndex(0);
    };
    const wait = (ms: number) => {
      const timer = setTimeout(open, ms);
      cleanups.push(() => clearTimeout(timer));
    };
    if (mode === "delay") wait(delaySeconds * 1000);
    else if (mode === "scroll") {
      const onScroll = () => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        if (max > 0 && (window.scrollY / max) * 100 >= scrollPercent) open();
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      cleanups.push(() => window.removeEventListener("scroll", onScroll));
    } else if (mode === "exit") {
      // Rời trang chỉ phát hiện được bằng chuột trên máy tính; điện thoại hiện sau 20 giây
      if (window.matchMedia("(hover: hover)").matches) {
        const onLeave = (event: MouseEvent) => {
          if (event.clientY <= 0) open();
        };
        document.addEventListener("mouseout", onLeave);
        cleanups.push(() => document.removeEventListener("mouseout", onLeave));
      } else wait(20_000);
    } else wait(1200);
    return () => {
      done = true;
      cleanups.forEach((cleanup) => cleanup());
    };
  }, [items.length, mode, delaySeconds, scrollPercent, frequency]);

  const current = items[index];
  if (!current) return null;
  const href = safeHref(current.url);
  const buttonHref = safeHref(settings.buttonUrl);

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
          <DialogTitle
            className={
              settings.title
                ? "mb-3 rounded-2xl bg-background px-4 py-3 text-center text-lg font-semibold"
                : "sr-only"
            }
          >
            {settings.title || "Thông báo"}
          </DialogTitle>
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
          {settings.buttonText && buttonHref && (
            <Button asChild className="mt-3 h-12 w-full rounded-xl text-base">
              <Link
                href={buttonHref}
                {...(settings.buttonTarget === "_blank" || isExternal(buttonHref)
                  ? { target: "_blank", rel: "noopener noreferrer" }
                  : {})}
                onClick={() => setIndex(-1)}
              >
                {settings.buttonText}
              </Link>
            </Button>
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
