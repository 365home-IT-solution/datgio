import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { PageFrame } from "@/features/court/components/page-frame";
import { cn } from "@/lib/utils";
import { getPublicPromotions } from "@/services/backend/catalog";
import { getPosts } from "@/services/wordpress/api";
import { featuredImage, postExcerpt, postTitle, wpDateToIso } from "@/services/wordpress/format";
import { pageMetadata } from "@/services/wordpress/seo-pages";

/** SEO: WordPress → "SEO trang" có đường dẫn "/kham-pha/". Thiếu thì dùng giá trị trong code. */
export function generateMetadata(): Promise<Metadata> {
  return pageMetadata(routes.explore, {
    title: "Khám phá",
    description: "Thông báo mới và ưu đãi đặt sân thể thao đang diễn ra.",
  });
}

const TABS = [
  { value: "", label: "Tất cả" },
  { value: "post", label: "Thông báo" },
  { value: "promo", label: "Ưu đãi" },
] as const;

type Item = {
  key: string;
  type: "post" | "promo";
  date: string;
  title: string;
  summary: string;
  href: string;
  image: string | null;
};

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;
const day = (iso: string) =>
  new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(iso));

/** Bài viết và mã ưu đãi trộn theo ngày mới nhất; nguồn nào lỗi thì bỏ nguồn đó */
async function feed(): Promise<Item[]> {
  const [posts, promotions] = await Promise.all([
    getPosts({ perPage: 12 }).catch(() => null),
    getPublicPromotions(),
  ]);
  return [
    ...(posts?.items ?? []).map((post): Item => ({
      key: `post-${post.id}`,
      type: "post",
      date: wpDateToIso(post.date_gmt, post.date),
      title: postTitle(post),
      summary: postExcerpt(post, 140),
      href: routes.post(post.slug),
      image: featuredImage(post)?.src ?? null,
    })),
    ...promotions.map((promo): Item => ({
      key: `promo-${promo.id}`,
      type: "promo",
      date: promo.startAt,
      title: promo.name,
      summary: `${promo.type === "percentage" ? `Giảm ${promo.value}%` : `Giảm ${money(promo.value)}`} · Mã ${promo.code}`,
      href: routes.promotions,
      image: null,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));
}

async function Feed({ searchParams }: Pick<PageProps<"/explore">, "searchParams">) {
  await connection();
  const { tab: asked } = await searchParams;
  const tab = TABS.find((item) => item.value === asked)?.value ?? "";
  const items = (await feed()).filter((item) => !tab || item.type === tab);

  return (
    <>
      <nav aria-label="Lọc nội dung" className="mt-6 flex flex-wrap gap-2">
        {TABS.map((item) => (
          <Link
            key={item.value}
            href={item.value ? `${routes.explore}?tab=${item.value}` : routes.explore}
            aria-current={item.value === tab ? "page" : undefined}
            className={cn(
              "rounded-full border px-4 py-1.5 text-sm font-semibold",
              item.value === tab
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-card hover:border-primary/40",
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>
      {items.length === 0 ? (
        <p className="mt-10 text-muted-foreground">Chưa có nội dung nào.</p>
      ) : (
        <ul className="mt-6 grid items-start gap-5 lg:grid-cols-2">
          {items.map((item) => (
            <li key={item.key} className="overflow-hidden rounded-2xl border bg-card">
              {item.image && (
                <div className="relative aspect-[16/9] bg-muted">
                  <Image
                    src={item.image}
                    alt=""
                    fill
                    sizes="(min-width: 1024px) 50vw, 100vw"
                    className="object-cover"
                  />
                </div>
              )}
              <div className="p-4">
                <p className="text-xs font-medium text-primary">
                  {item.type === "promo" ? "Ưu đãi" : "Thông báo"} · {day(item.date)}
                </p>
                <h2 className="mt-1 font-semibold">{item.title}</h2>
                {item.summary && (
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{item.summary}</p>
                )}
                <p className="mt-3 text-right">
                  <Link
                    href={item.href}
                    className="rounded-full border px-4 py-1.5 text-xs font-semibold hover:bg-muted"
                  >
                    Xem chi tiết
                  </Link>
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Trang Khám phá (như explore-feed của 365sport). */
export default function ExplorePage({ searchParams }: PageProps<"/explore">) {
  return (
    <PageFrame
      trail={[{ name: "Khám phá", path: routes.explore }]}
      title="Khám phá"
      description="Thông báo mới và ưu đãi đang diễn ra."
    >
      <Suspense fallback={<div className="mt-8 h-64" aria-hidden />}>
        <Feed searchParams={searchParams} />
      </Suspense>
    </PageFrame>
  );
}
