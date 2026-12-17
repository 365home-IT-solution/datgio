import type { Metadata } from "next";
import Link from "next/link";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { LayoutEditor } from "@/features/admin/components/layout-editor";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Bố cục trang" };

const PAGES = [
  "home",
  "court_detail",
  "partner_signup",
  "how_to_book",
  "about",
  "contact",
  "areas",
  "map",
] as const;

/**
 * Bố cục các trang website: chọn trang, kéo thả để đổi thứ tự các khối và bật hoặc tắt từng khối. Khách thấy thay đổi
 * ngay sau khi lưu. Trang chưa lưu lần nào thì dùng thứ tự mặc định.
 */
export default async function SiteLayoutsPage({ searchParams }: PageProps<"/admin/site-layouts">) {
  const params = await searchParams;
  const page = PAGES.find((key) => key === params.page) ?? "home";
  const [layout, previewPath] = await loadAdmin(async (api, token) => {
    const paths = {
      home: routes.home,
      partner_signup: routes.partner,
      how_to_book: routes.howToBook,
      about: routes.about,
      contact: routes.contact,
      areas: routes.areas,
      map: routes.map,
    };
    // Trang chi tiết sân không có đường dẫn cố định: xem thử bằng một sân bất kỳ
    const preview =
      page === "court_detail"
        ? api.courts(token, { limit: 1 }).then(
            (list) => (list.items[0] ? routes.court(list.items[0].slug) : null),
            () => null,
          )
        : Promise.resolve(paths[page]);
    return Promise.all([api.pageLayout(token, page), preview]);
  });
  return (
    <>
      <section className="flex flex-col gap-4 rounded-3xl bg-background p-5">
        <div>
          <h1 className="truncate text-xl font-semibold">Bố cục trang</h1>
          <p className="text-sm text-muted-foreground">
            Chọn trang, kéo các khối để đổi thứ tự, gạt công tắc để ẩn hoặc hiện. Bấm Lưu thì khách
            thấy ngay.
          </p>
        </div>
        <nav aria-label="Trang cần sắp xếp" className="flex flex-wrap gap-2">
          {layout.pages.map((item) => (
            <Link
              key={item.key}
              prefetch={false}
              href={`${routes.adminSiteLayouts}?page=${item.key}`}
              aria-current={item.key === page ? "page" : undefined}
              className={cn(
                "rounded-full border px-4 py-2 text-sm",
                item.key === page
                  ? "border-foreground bg-foreground text-background"
                  : "hover:bg-muted",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </section>
      <LayoutEditor key={page} layout={layout} previewPath={previewPath} />
    </>
  );
}
