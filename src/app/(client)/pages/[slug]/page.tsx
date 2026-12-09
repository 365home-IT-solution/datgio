import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { PageFrame } from "@/features/court/components/page-frame";
import { AppPageSections } from "@/features/site-content/app-page-sections";
import { getAppPage } from "@/services/backend/public-content";

// Cache Components cần >= 1 param; mã thật được dựng khi có người xem lần đầu
export function generateStaticParams() {
  return [{ slug: "home" }];
}

export async function generateMetadata({ params }: PageProps<"/pages/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const page = await getAppPage(slug);
  if (!page) return { title: "Không tìm thấy trang", robots: { index: false } };
  return { title: page.name, description: page.description ?? undefined };
}

async function Content({ params }: Pick<PageProps<"/pages/[slug]">, "params">) {
  const { slug } = await params;
  const page = await getAppPage(slug);
  if (!page) notFound();
  return (
    <PageFrame
      trail={[{ name: page.name, path: routes.appPage(slug) }]}
      title={page.name}
      description={page.description}
    >
      <div className="mt-8">
        <AppPageSections page={page} />
      </div>
    </PageFrame>
  );
}

/** Trang ghép sẵn do admin dựng ở mục Trang ứng dụng (khối banner, sân, khuyến mãi). */
export default function AppPageRoute({ params }: PageProps<"/pages/[slug]">) {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-[1440px] px-4" aria-hidden />}>
      <Content params={params} />
    </Suspense>
  );
}
