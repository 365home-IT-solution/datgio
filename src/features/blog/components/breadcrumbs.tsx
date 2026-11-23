import Link from "next/link";
import { JsonLd } from "@/components/seo/json-ld";
import { absoluteUrl } from "@/config/site";

export type Crumb = { name: string; href?: string };

/**
 * Breadcrumb hiển thị + JSON-LD BreadcrumbList.
 * @param withSchema false khi schema của plugin SEO đã có BreadcrumbList (tránh trùng).
 */
export function Breadcrumbs({
  items,
  withSchema = true,
}: {
  items: Crumb[];
  withSchema?: boolean;
}) {
  return (
    <>
      {withSchema && (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: items.map((item, index) => ({
              "@type": "ListItem",
              position: index + 1,
              name: item.name,
              ...(item.href && { item: absoluteUrl(item.href) }),
            })),
          }}
        />
      )}
      <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {items.map((item, index) => {
            const last = index === items.length - 1;
            return (
              <li key={`${item.name}-${index}`} className="flex items-center gap-2">
                {item.href && !last ? (
                  <Link href={item.href} className="hover:text-foreground hover:underline">
                    {item.name}
                  </Link>
                ) : (
                  <span aria-current={last ? "page" : undefined} className="line-clamp-1">
                    {item.name}
                  </span>
                )}
                {!last && <span aria-hidden>›</span>}
              </li>
            );
          })}
        </ol>
      </nav>
    </>
  );
}

/** Schema của plugin SEO (graph Yoast / Rank Math) đã có BreadcrumbList chưa? */
export function schemaHasBreadcrumb(schema: unknown): boolean {
  return JSON.stringify(schema ?? "").includes('"BreadcrumbList"');
}
