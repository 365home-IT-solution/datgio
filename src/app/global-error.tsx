"use client";

import "./globals.css";
import { ErrorState } from "@/components/site/error-state";

/** Lỗi ngay ở layout gốc: thay cả trang nên phải tự có `<html>`, `<body>` và nạp CSS chung */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="vi">
      <body className="bg-background text-foreground antialiased">
        <title>Đã có lỗi xảy ra | datgio.vn</title>
        <ErrorState error={error} retry={retry} />
      </body>
    </html>
  );
}
