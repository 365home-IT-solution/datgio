import Link from "next/link";
import { isExternal, safeHref } from "@/lib/safe-url";
import type { SiteMenuItem } from "@/services/backend/public-content";

const LINK =
  "inline-flex h-10 items-center rounded-full px-3.5 text-sm font-medium transition-colors duration-200 hover:bg-muted";

function MenuLink({ item, className }: { item: SiteMenuItem; className?: string }) {
  const href = safeHref(item.url);
  if (!href) return <span className={className}>{item.title}</span>;
  return (
    <Link
      href={href}
      prefetch={false}
      {...(item.target === "_blank" || isExternal(href)
        ? { target: "_blank", rel: "noopener noreferrer" }
        : {})}
      className={className}
    >
      {item.title}
    </Link>
  );
}

/** Menu header do admin dựng ở CMS: mục cấp 1 là liên kết, mục có con mở danh sách khi rê chuột hoặc focus. */
export function HeaderMenu({ items }: { items: SiteMenuItem[] }) {
  return (
    <nav aria-label="Menu chính" className="hidden items-center gap-1 lg:flex">
      {items.map((item, index) => (
        <div key={`${item.title}-${index}`} className="group relative">
          <MenuLink item={item} className={LINK} />
          {item.children.length > 0 && (
            <ul className="invisible absolute top-full left-0 z-50 min-w-48 rounded-2xl border bg-popover p-2 opacity-0 shadow-lg transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
              {item.children.map((child, childIndex) => (
                <li key={`${child.title}-${childIndex}`}>
                  <MenuLink
                    item={child}
                    className="block rounded-xl px-3 py-2 text-sm hover:bg-muted"
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </nav>
  );
}
