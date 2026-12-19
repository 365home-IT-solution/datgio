"use client";

import { Check, MapPinned, Phone, Share2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export type CourtContactInfo = {
  name: string;
  phone: string | null;
  zaloLink: string | null;
  /** Địa chỉ hoặc toạ độ dùng để mở chỉ đường */
  directionsQuery: string | null;
};

const telHref = (phone: string) => `tel:${phone.replace(/\s+/g, "")}`;

export const directionsHref = (query: string) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`;

/** Gọi, Zalo, Chỉ đường, Chia sẻ: những thứ khách cần ngay khi đang cân nhắc một sân. */
export function CourtQuickActions({ name, phone, zaloLink, directionsQuery }: CourtContactInfo) {
  const [copied, setCopied] = useState(false);

  const share = async () => {
    const url = window.location.href;
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: name, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Khách đóng hộp chia sẻ hoặc trình duyệt chặn clipboard: không cần báo lỗi
    }
  };

  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {phone && (
        <Button asChild variant="outline" size="sm" className="rounded-full">
          <a href={telHref(phone)}>
            <Phone aria-hidden />
            Gọi {phone}
          </a>
        </Button>
      )}
      {zaloLink && (
        <Button asChild variant="outline" size="sm" className="rounded-full">
          <a href={zaloLink} target="_blank" rel="noopener noreferrer">
            Nhắn Zalo
          </a>
        </Button>
      )}
      {directionsQuery && (
        <Button asChild variant="outline" size="sm" className="rounded-full">
          <a href={directionsHref(directionsQuery)} target="_blank" rel="noopener noreferrer">
            <MapPinned aria-hidden />
            Chỉ đường
          </a>
        </Button>
      )}
      <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={share}>
        {copied ? <Check aria-hidden /> : <Share2 aria-hidden />}
        {copied ? "Đã sao chép liên kết" : "Chia sẻ"}
      </Button>
    </div>
  );
}
