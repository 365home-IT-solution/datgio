import type { Metadata } from "next";

export const metadata: Metadata = { title: "Không có quyền" };

/** Vai trò của tài khoản chưa được cấp quyền cho trang vừa mở (backend trả 403) */
export default function ForbiddenPage() {
  return (
    <section className="rounded-3xl bg-background p-8">
      <h1 className="text-xl font-semibold">Bạn chưa có quyền vào mục này</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Chọn một mục khác ở menu. Cần thêm quyền thì liên hệ quản trị viên để được gán vai trò phù
        hợp.
      </p>
    </section>
  );
}
