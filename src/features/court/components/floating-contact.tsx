"use client";

import { MessageCircle, Phone, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { LEGACY_PATHS } from "@/constants/legacy-paths";
import type { PublicContact } from "@/services/backend/catalog";

/**
 * Nút liên hệ nổi (như `contact-link` của 365sport): mở danh sách Gọi, Zalo, Messenger đã cấu hình ở Cài đặt vận hành.
 * Trang sân đã có hàng nút liên hệ và thanh đặt sân riêng nên ẩn ở đó.
 */
export function FloatingContact({ contact }: { contact: PublicContact }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const channels = [
    contact.phone && {
      label: `Gọi ${contact.phone}`,
      href: `tel:${contact.phone.replace(/\s+/g, "")}`,
    },
    contact.zaloLink && { label: "Nhắn Zalo", href: contact.zaloLink },
    contact.messengerLink && { label: "Nhắn Messenger", href: contact.messengerLink },
  ].filter((item): item is { label: string; href: string } => Boolean(item));

  if (channels.length === 0 || pathname.startsWith(`${LEGACY_PATHS.courts.url}/`)) return null;

  return (
    <div className="fixed right-4 bottom-20 z-30 flex flex-col items-end gap-2 lg:bottom-6 compact-page:hidden">
      {open && (
        <ul id="floating-contact-list" className="flex flex-col items-end gap-2">
          {channels.map((channel) => (
            <li key={channel.label}>
              <Button asChild variant="outline" className="rounded-full bg-background shadow-md">
                <a href={channel.href} target="_blank" rel="noopener noreferrer">
                  {channel.href.startsWith("tel:") ? (
                    <Phone aria-hidden />
                  ) : (
                    <MessageCircle aria-hidden />
                  )}
                  {channel.label}
                </a>
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Button
        type="button"
        size="icon"
        className="size-12 rounded-full shadow-lg"
        aria-expanded={open}
        aria-controls="floating-contact-list"
        aria-label={open ? "Đóng liên hệ" : "Liên hệ nhanh"}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? <X aria-hidden /> : <MessageCircle aria-hidden />}
      </Button>
    </div>
  );
}
