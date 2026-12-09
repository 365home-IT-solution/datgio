import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { redirectIfMoved } from "@/services/wordpress/redirects";

/**
 * Mọi URL không khớp route nào: hỏi WordPress xem URL đã chuyển đi đâu chưa
 * (URL cũ khi chuyển từ WordPress sang Next, permalink cũ, redirect mới thêm sau deploy).
 * Không có → 404.
 */
export const metadata: Metadata = { robots: { index: false } };

const RESERVED = new Set([
  "admin",
  "api",
  "preview",
  "_next",
  // Đường dẫn của WordPress: không đem đi hỏi WordPress
  "wp-admin",
  "wp-includes",
  "wp-login.php",
]);

// Cache Components cần >= 1 param; placeholder trả 404
export function generateStaticParams() {
  return [{ missing: ["__placeholder__"] }];
}

export default function MissingPage({ params }: PageProps<"/[...missing]">) {
  return (
    <Suspense>
      <Resolve params={params} />
    </Suspense>
  );
}

async function Resolve({
  params,
}: Pick<PageProps<"/[...missing]">, "params">): Promise<React.ReactNode> {
  const { missing } = await params;
  if (!RESERVED.has(missing[0])) {
    const path = `/${missing.map(encodeURIComponent).join("/")}/`;
    await redirectIfMoved(path);
  }
  notFound();
}
