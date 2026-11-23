"use client";

import { Heart } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Nút lưu chỗ ở yêu thích. Chưa có tài khoản khách nên chỉ giữ trạng thái trên trang. */
export function FavoriteButton({ name, className }: { name: string; className?: string }) {
  const [saved, setSaved] = useState(false);

  return (
    <Button
      type="button"
      variant="secondary"
      size="icon-sm"
      aria-pressed={saved}
      aria-label={saved ? `Bỏ lưu ${name}` : `Lưu ${name}`}
      onClick={() => setSaved((value) => !value)}
      className={cn("rounded-full bg-card/90 shadow-sm backdrop-blur hover:bg-card", className)}
    >
      <Heart className={cn(saved && "fill-destructive text-destructive")} />
    </Button>
  );
}
