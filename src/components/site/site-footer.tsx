import Link from "next/link";
import { siteConfig } from "@/config/site";
import { routes } from "@/constants/routes";
import {
  getSiteConfig,
  getSiteFooter,
  type SiteFooter as DynamicFooter,
} from "@/services/backend/site-config";

/** Liên kết chân trang theo cây trang website: từ trang chủ tới mọi trang chính trong tối đa 2 lần bấm. */
const GROUPS = [
  {
    title: "Đặt sân",
    links: [
      { href: routes.sports, label: "Sân thể thao" },
      { href: routes.areas, label: "Khu vực" },
      { href: routes.pricing, label: "Bảng giá" },
      { href: routes.promotions, label: "Khuyến mãi" },
    ],
  },
  {
    title: "Hỗ trợ",
    links: [
      { href: routes.howToBook, label: "Hướng dẫn đặt sân" },
      { href: routes.blog, label: "Tin tức" },
      { href: routes.contact, label: "Liên hệ" },
    ],
  },
  {
    title: "Về datgio.vn",
    links: [
      { href: routes.about, label: "Về chúng tôi" },
      { href: routes.account, label: "Tài khoản" },
      { href: routes.partner, label: "Làm đối tác" },
    ],
  },
];

const isHttps = (value: string | null) => !!value && /^https:\/\//.test(value);

function ColumnBody({ column }: { column: DynamicFooter["columns"][number] }) {
  switch (column.contentType) {
    case "text":
      return <p className="text-sm whitespace-pre-line">{column.textContent}</p>;
    case "image":
      return column.imageContent ? (
        // eslint-disable-next-line @next/next/no-img-element -- ảnh do admin nhập đường dẫn, không qua tối ưu ảnh
        <img src={column.imageContent} alt={column.title} loading="lazy" className="max-h-24" />
      ) : null;
    case "iframe":
    case "google_map": {
      const src = column.contentType === "google_map" ? column.googleMap : column.iframeContent;
      return isHttps(src) ? (
        <iframe
          src={src ?? undefined}
          title={column.title}
          loading="lazy"
          sandbox="allow-scripts allow-same-origin allow-popups"
          referrerPolicy="no-referrer-when-downgrade"
          className="h-44 w-full rounded-xl border-0"
        />
      ) : null;
    }
    case "business": {
      const b = column.business;
      if (!b) return null;
      return (
        <address className="space-y-1 text-sm not-italic">
          <p className="font-medium">{b.name}</p>
          <p>{b.address}</p>
          <p>
            <a href={`tel:${b.phone}`} className="hover:underline">
              {b.phone}
            </a>
          </p>
          <p>
            <a href={`mailto:${b.email}`} className="hover:underline">
              {b.email}
            </a>
          </p>
          {b.taxCode && <p>MST: {b.taxCode}</p>}
        </address>
      );
    }
    case "menu":
      return (
        <ul className="space-y-2 text-sm">
          {column.menu?.items.map((item, index) => (
            <li key={`${item.title}-${index}`}>
              <a
                href={item.url ?? "#"}
                target={item.target === "_blank" ? "_blank" : undefined}
                rel={item.target === "_blank" ? "noopener noreferrer" : undefined}
                className="hover:underline"
              >
                {item.title}
              </a>
            </li>
          ))}
        </ul>
      );
    default:
      return (
        <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
          {column.social.map((item) => (
            <li key={item.url}>
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline"
              >
                {item.platform}
              </a>
            </li>
          ))}
        </ul>
      );
  }
}

export async function SiteFooter() {
  const [footer, config] = await Promise.all([getSiteFooter(), getSiteConfig()]);
  const brand = config.BRAND_NAME || siteConfig.name;

  if (footer && footer.columns.length > 0) {
    return (
      <footer
        className="relative z-10 mt-auto border-t"
        style={{
          backgroundColor: footer.backgroundColor ?? undefined,
          color: footer.baseColor ?? undefined,
        }}
      >
        <div className="mx-auto max-w-[1440px] px-4 py-10">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {footer.columns.map((column, index) => (
              <section key={`${column.title}-${index}`} className="min-w-0">
                <h2
                  className="mb-3 text-sm font-semibold"
                  style={{ color: footer.titleColor ?? undefined }}
                >
                  {column.title}
                </h2>
                <ColumnBody column={column} />
              </section>
            ))}
          </div>
          <p className="mt-10 border-t pt-6 text-sm opacity-80">© {brand}</p>
        </div>
      </footer>
    );
  }

  return (
    <footer className="relative z-10 mt-auto border-t bg-background">
      <div className="mx-auto max-w-[1440px] px-4 py-10">
        <nav aria-label="Chân trang" className="grid gap-8 sm:grid-cols-3">
          {GROUPS.map((group) => (
            <div key={group.title}>
              <h2 className="text-sm font-semibold">{group.title}</h2>
              <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="hover:text-foreground hover:underline">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <p className="mt-10 border-t pt-6 text-sm text-muted-foreground">© {brand}.</p>
      </div>
    </footer>
  );
}
