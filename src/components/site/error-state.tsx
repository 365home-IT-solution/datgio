"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/**
 * Màn hình báo lỗi chung cho `error.tsx`: thông báo tiếng Việt, nút thử lại và đường về. Không hiện nội dung lỗi (ở bản
 * production Next.js đã giấu), chỉ hiện mã `digest` để đối chiếu log server khi khách báo lỗi.
 */
export function ErrorState({
  error,
  retry,
  homeHref = "/",
  homeLabel = "Về trang chủ",
}: {
  error: unknown;
  retry: () => void;
  homeHref?: string;
  homeLabel?: string;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest =
    error instanceof Error && "digest" in error && typeof error.digest === "string"
      ? error.digest
      : null;

  return (
    <main className="grid min-h-[60dvh] place-items-center px-4 py-12 text-center">
      <div className="max-w-md">
        <p className="text-sm font-medium text-primary">Lỗi</p>
        <h1 className="mt-2 text-3xl font-bold">Đã có lỗi xảy ra</h1>
        <p className="mt-2 text-muted-foreground">
          Trang tạm thời không tải được. Bạn bấm thử lại; nếu vẫn lỗi, vui lòng quay lại sau ít
          phút.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Button type="button" className="rounded-full px-5" onClick={() => retry()}>
            Thử lại
          </Button>
          <Button asChild variant="outline" className="rounded-full px-5">
            <Link href={homeHref}>{homeLabel}</Link>
          </Button>
        </div>
        {digest && <p className="mt-6 text-xs text-muted-foreground">Mã lỗi: {digest}</p>}
      </div>
    </main>
  );
}
