"use client";

import { Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useCustomer } from "@/features/auth/use-account";
import {
  loadMyRating,
  loadRatings,
  removeRating,
  saveRating,
} from "@/features/court/rating-actions";
import { cn } from "@/lib/utils";
import type { CourtRatings, MyRating } from "@/services/backend/court-rating";

const STARS = [1, 2, 3, 4, 5] as const;
const day = (iso: string) =>
  new Date(iso).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("flex gap-0.5", className)} role="img" aria-label={`${value} trên 5 sao`}>
      {STARS.map((star) => (
        <Star
          key={star}
          aria-hidden
          className={cn("size-4", star <= value ? "fill-current text-primary" : "text-muted")}
        />
      ))}
    </span>
  );
}

/**
 * Đánh giá của chi nhánh: điểm trung bình, phân bố sao và danh sách; khách đã có đơn thanh toán tại chi nhánh đánh giá
 * hoặc sửa đánh giá của mình ngay tại đây (như `RatingController` của 365sport).
 */
export function CourtRatingsSection({ courtId }: { courtId: number }) {
  const { customer } = useCustomer();
  const customerId = customer?.id;
  const router = useRouter();
  const [data, setData] = useState<CourtRatings | null>(null);
  const [page, setPage] = useState(1);
  const [mine, setMine] = useState<MyRating>(null);
  const [star, setStar] = useState(0);
  const [comment, setComment] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const apply = useCallback((rating: MyRating) => {
    setMine(rating);
    setStar(rating?.star ?? 0);
    setComment(rating?.comment ?? "");
  }, []);

  const reload = useCallback(
    async (nextPage: number) => {
      const result = await loadRatings(courtId, nextPage);
      if (result.ok) setData(result.data);
    },
    [courtId],
  );

  useEffect(() => {
    let cancelled = false;
    void loadRatings(courtId, page).then((result) => {
      if (!cancelled && result.ok) setData(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, [courtId, page]);

  useEffect(() => {
    if (!customerId) return;
    let cancelled = false;
    void loadMyRating(courtId).then((result) => {
      if (!cancelled && result.ok) apply(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, [courtId, customerId, apply]);

  const submit = () => {
    setMessage(null);
    if (star < 1) return setMessage("Chọn số sao.");
    start(async () => {
      const result = await saveRating(courtId, { star, comment: comment.trim() || null });
      if (!result.ok) return setMessage(result.message);
      setMessage("Đã lưu đánh giá của bạn.");
      const mineResult = await loadMyRating(courtId);
      if (mineResult.ok) apply(mineResult.data);
      await reload(1);
      setPage(1);
      // Làm mới điểm tổng ở đầu trang (render phía server)
      router.refresh();
    });
  };

  const remove = () => {
    setMessage(null);
    start(async () => {
      const result = await removeRating(courtId);
      if (!result.ok) return setMessage(result.message);
      apply(null);
      setMessage("Đã xoá đánh giá của bạn.");
      await reload(1);
      setPage(1);
      // Làm mới điểm tổng ở đầu trang (render phía server)
      router.refresh();
    });
  };

  const summary = data?.summary;
  const pages = data ? Math.max(1, Math.ceil(data.summary.total / data.pageSize)) : 1;

  return (
    <section aria-labelledby="ratings">
      <h2 id="ratings" className="text-xl font-semibold">
        Đánh giá
      </h2>
      {summary && summary.total > 0 ? (
        <div className="mt-3 flex flex-wrap items-center gap-6">
          <div>
            <p className="text-3xl font-semibold tabular-nums">{summary.average?.toFixed(1)}</p>
            <Stars value={Math.round(summary.average ?? 0)} />
            <p className="mt-1 text-sm text-muted-foreground">{summary.total} đánh giá</p>
          </div>
          <ul className="min-w-48 flex-1 space-y-1 text-sm">
            {[...STARS].reverse().map((value) => {
              const count = summary.distribution[String(value) as "1"];
              return (
                <li key={value} className="flex items-center gap-2">
                  <span className="w-8 tabular-nums">{value} sao</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                    <span
                      className="block h-full bg-primary"
                      style={{ width: `${(count / summary.total) * 100}%` }}
                    />
                  </span>
                  <span className="w-6 text-right text-muted-foreground tabular-nums">{count}</span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">Chưa có đánh giá nào.</p>
      )}

      {customer ? (
        <div className="mt-6 rounded-2xl border p-4">
          <p className="text-sm font-medium">
            {mine ? "Đánh giá của bạn" : "Viết đánh giá"}{" "}
            <span className="font-normal text-muted-foreground">
              (cần có đơn đặt sân đã thanh toán tại đây)
            </span>
          </p>
          <div className="mt-2 flex gap-1" role="group" aria-label="Chọn số sao">
            {STARS.map((value) => (
              <Button
                key={value}
                type="button"
                variant="ghost"
                size="icon"
                aria-pressed={value === star}
                aria-label={`${value} sao`}
                onClick={() => setStar(value)}
              >
                <Star
                  aria-hidden
                  className={cn("size-6", value <= star ? "fill-current text-primary" : "")}
                />
              </Button>
            ))}
          </div>
          <Textarea
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            maxLength={1000}
            rows={3}
            placeholder="Chia sẻ trải nghiệm của bạn (không bắt buộc)"
            aria-label="Nội dung đánh giá"
            className="mt-2"
          />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button type="button" className="rounded-full" disabled={pending} onClick={submit}>
              {mine ? "Cập nhật" : "Gửi đánh giá"}
            </Button>
            {mine && (
              <Button
                type="button"
                variant="outline"
                className="rounded-full"
                disabled={pending}
                onClick={remove}
              >
                Xoá đánh giá
              </Button>
            )}
            {message && (
              <p role="status" className="text-sm text-muted-foreground">
                {message}
              </p>
            )}
          </div>
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">Đăng nhập để viết đánh giá.</p>
      )}

      {data && data.items.length > 0 && (
        <ul className="mt-6 divide-y rounded-2xl border">
          {data.items.map((item) => (
            <li key={item.id} className="space-y-1 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{item.userName}</span>
                <Stars value={item.star} />
                <span className="text-xs text-muted-foreground">{day(item.createdAt)}</span>
              </div>
              {item.comment && <p className="text-sm">{item.comment}</p>}
              {item.reply && (
                <p className="rounded-xl bg-muted px-3 py-2 text-sm">
                  <span className="font-medium">Chủ sân trả lời: </span>
                  {item.reply}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav aria-label="Phân trang đánh giá" className="mt-3 flex items-center gap-3 text-sm">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Trang trước
          </Button>
          <span className="text-muted-foreground">
            Trang {page}/{pages}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full"
            disabled={page >= pages}
            onClick={() => setPage(page + 1)}
          >
            Trang sau
          </Button>
        </nav>
      )}
    </section>
  );
}
