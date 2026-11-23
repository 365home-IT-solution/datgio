"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Nút sao chép một giá trị (mã đơn, số tiền...); đổi thành "Đã sao chép" trong 2 giây. */
export function CopyButton({
  value,
  label,
  className,
}: {
  value: string;
  /** Tên giá trị cho trình đọc màn hình, vd "nội dung chuyển khoản" */
  label: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Trình duyệt chặn clipboard: người dùng vẫn chọn và chép tay được
    }
  };

  return (
    <Button
      type="button"
      variant="ghost"
      onClick={copy}
      aria-label={copied ? `Đã sao chép ${label}` : `Sao chép ${label}`}
      className={cn(
        "h-8 shrink-0 gap-1.5 rounded-lg bg-muted px-3 text-sm font-medium hover:bg-muted/70",
        className,
      )}
    >
      {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
      {copied ? "Đã sao chép" : "Sao chép"}
    </Button>
  );
}
