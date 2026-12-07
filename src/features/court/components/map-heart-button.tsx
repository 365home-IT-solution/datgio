"use client";

import { Heart } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { useCustomer } from "@/features/auth/use-account";
import { loadWishlisted, toggleWishlist } from "@/features/court/rating-actions";
import { cn } from "@/lib/utils";

/** Nút tim tròn trên ảnh bìa ngăn chi tiết: lưu sân yêu thích, chưa đăng nhập thì báo cần đăng nhập */
export function MapHeartButton({ courtId }: { courtId: number }) {
  const { customer } = useCustomer();
  const customerId = customer?.id;
  const [saved, setSaved] = useState(false);
  const [hint, setHint] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!customerId) return;
    let cancelled = false;
    void loadWishlisted(courtId).then((result) => {
      if (!cancelled && result.ok) setSaved(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, [courtId, customerId]);

  return (
    <button
      type="button"
      disabled={pending}
      aria-pressed={saved}
      aria-label={saved ? "Bỏ yêu thích" : "Lưu sân yêu thích"}
      title={hint || undefined}
      onClick={() => {
        if (!customer) return setHint("Đăng nhập để lưu sân yêu thích.");
        setHint("");
        start(async () => {
          const result = await toggleWishlist(courtId);
          if (result.ok) setSaved(result.data);
          else setHint(result.message);
        });
      }}
      className="flex size-9 items-center justify-center rounded-full bg-white/95 text-gray-600 shadow-sm hover:text-rose-500"
    >
      <Heart aria-hidden className={cn("size-4", saved && "fill-rose-500 text-rose-500")} />
    </button>
  );
}
