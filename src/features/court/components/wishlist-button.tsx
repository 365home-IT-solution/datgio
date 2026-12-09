"use client";

import { Heart } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useCustomer } from "@/features/auth/use-account";
import { loadWishlisted, toggleWishlist } from "@/features/court/rating-actions";
import { cn } from "@/lib/utils";

/** Nút lưu yêu thích chi nhánh; khách chưa đăng nhập bấm thì báo cần đăng nhập */
export function WishlistButton({ courtId }: { courtId: number }) {
  const { customer } = useCustomer();
  const customerId = customer?.id;
  const [saved, setSaved] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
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

  const toggle = () => {
    if (!customer) return setMessage("Đăng nhập để lưu sân yêu thích.");
    setMessage(null);
    start(async () => {
      const result = await toggleWishlist(courtId);
      if (result.ok) setSaved(result.data);
      else setMessage(result.message);
    });
  };

  return (
    <div className="flex items-center gap-3">
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="rounded-full"
        aria-pressed={saved}
        disabled={pending}
        onClick={toggle}
      >
        <Heart aria-hidden className={cn(saved && "fill-current text-primary")} />
        {saved ? "Đã yêu thích" : "Yêu thích"}
      </Button>
      {message && (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      )}
    </div>
  );
}
