import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-[60dvh] place-items-center px-4 text-center">
      <div>
        <p className="text-sm font-medium text-primary">404</p>
        <h1 className="mt-2 text-3xl font-bold">Không tìm thấy trang</h1>
        <p className="mt-2 text-muted-foreground">
          Trang bạn tìm có thể đã bị xoá hoặc đổi địa chỉ.
        </p>
        <Link href="/" className="mt-6 inline-block text-primary hover:underline">
          ← Về trang chủ
        </Link>
      </div>
    </main>
  );
}
