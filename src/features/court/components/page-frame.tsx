import Link from "next/link";
import { JsonLd } from "@/components/seo/json-ld";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { absoluteUrl } from "@/config/site";
import { routes } from "@/constants/routes";

export type Crumb = { name: string; path: string };

/**
 * Khung chung của các trang nội dung: đường dẫn (breadcrumb) kèm JSON-LD `BreadcrumbList`, rồi tiêu đề h1 và mô
 * tả. Mục cuối của `trail` là trang hiện tại.
 */
export function PageFrame({
  trail,
  title,
  description,
  extraSchema = [],
  children,
}: {
  trail: Crumb[];
  title: string;
  description?: string | null;
  extraSchema?: unknown[];
  children: React.ReactNode;
}) {
  const crumbs: Crumb[] = [{ name: "Trang chủ", path: routes.home }, ...trail];
  const schema = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: crumbs.map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: item.name,
        item: absoluteUrl(item.path),
      })),
    },
    ...extraSchema,
  ];
  const current = crumbs[crumbs.length - 1];
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:py-12">
      <JsonLd data={schema} />
      <Breadcrumb aria-label="Đường dẫn">
        <BreadcrumbList>
          {crumbs.slice(0, -1).map((item) => (
            <span key={item.path} className="contents">
              <BreadcrumbItem>
                <BreadcrumbLink asChild>
                  <Link href={item.path}>{item.name}</Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
            </span>
          ))}
          <BreadcrumbItem>
            <BreadcrumbPage>{current.name}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <h1 className="mt-4 text-2xl font-semibold sm:text-3xl">{title}</h1>
      {description && (
        <p className="mt-3 max-w-3xl whitespace-pre-line text-muted-foreground">{description}</p>
      )}
      {children}
    </div>
  );
}
