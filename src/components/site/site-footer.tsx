import Link from "next/link";
import { siteConfig } from "@/config/site";
import { routes } from "@/constants/routes";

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
    title: "Về 365home",
    links: [
      { href: routes.about, label: "Về chúng tôi" },
      { href: routes.account, label: "Tài khoản" },
      { href: routes.partner, label: "Làm đối tác" },
    ],
  },
];

export function SiteFooter() {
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
        <p className="mt-10 border-t pt-6 text-sm text-muted-foreground">
          © {siteConfig.name}. Nội dung quản lý bằng WordPress.
        </p>
      </div>
    </footer>
  );
}
