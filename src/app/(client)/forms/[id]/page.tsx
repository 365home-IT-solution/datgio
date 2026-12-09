import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { PageFrame } from "@/features/court/components/page-frame";
import { CmsForm } from "@/features/site-content/cms-form";
import { getCmsForm } from "@/services/backend/public-content";

export const metadata: Metadata = { title: "Biểu mẫu", robots: { index: false, follow: false } };

// Cache Components cần >= 1 param
export function generateStaticParams() {
  return [{ id: "0" }];
}

async function Content({ params }: Pick<PageProps<"/forms/[id]">, "params">) {
  const { id } = await params;
  const formId = Number(id);
  const form = Number.isInteger(formId) && formId > 0 ? await getCmsForm(formId) : null;
  if (!form) notFound();
  return (
    <PageFrame trail={[{ name: form.name, path: routes.cmsForm(form.id) }]} title={form.name}>
      <div className="mt-8 max-w-xl">
        <CmsForm form={form} />
      </div>
    </PageFrame>
  );
}

/** Biểu mẫu do admin dựng ở CMS > Biểu mẫu; gắn vào menu bằng đường dẫn `/forms/<mã>/`. */
export default function CmsFormPage({ params }: PageProps<"/forms/[id]">) {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-[1440px] px-4" aria-hidden />}>
      <Content params={params} />
    </Suspense>
  );
}
