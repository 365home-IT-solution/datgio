import type { Metadata } from "next";
import { loadAdmin } from "@/features/admin/admin-api";
import { HomeLayoutEditor } from "@/features/admin/components/home-layout-editor";

export const metadata: Metadata = { title: "Bố cục trang chủ" };

/**
 * Bố cục trang chủ website: kéo thả để đổi thứ tự các khối và bật hoặc tắt từng khối. Khách thấy thay đổi ngay sau khi
 * lưu. Chưa lưu lần nào thì trang chủ dùng thứ tự mặc định.
 */
export default async function SiteLayoutsPage() {
  const layout = await loadAdmin((api, token) => api.homeLayout(token));
  return (
    <>
      <section className="rounded-3xl bg-background p-5">
        <h1 className="truncate text-xl font-semibold">Bố cục trang chủ</h1>
        <p className="text-sm text-muted-foreground">
          Kéo các khối để đổi thứ tự, gạt công tắc để ẩn hoặc hiện trên trang chủ website. Bấm Lưu
          thì khách thấy ngay.
        </p>
      </section>
      <HomeLayoutEditor key={layout.updatedAt ?? "default"} layout={layout} />
    </>
  );
}
