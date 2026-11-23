import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Providers } from "@/components/providers";
import { rssAlternate, siteConfig } from "@/config/site";
import { getSeoSettings } from "@/services/wordpress/settings";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "vietnamese"],
  display: "swap",
});

/**
 * Metadata toàn site. Tên/mô tả site do Next.js quản lý (siteConfig);
 * thiết lập SEO (mã xác minh, hiển thị với công cụ tìm kiếm) lấy từ WordPress.
 */
export async function generateMetadata(): Promise<Metadata> {
  const seo = await getSeoSettings();
  const { google, bing, yandex, baidu, pinterest } = seo.verification;
  const other: Record<string, string> = {};
  if (bing) other["msvalidate.01"] = bing;
  if (baidu) other["baidu-site-verification"] = baidu;
  if (pinterest) other["p:domain_verify"] = pinterest;

  return {
    // Canonical / OG tương đối được resolve theo domain này
    metadataBase: new URL(siteConfig.url),
    title: { default: siteConfig.name, template: `%s | ${siteConfig.name}` },
    description: siteConfig.description,
    openGraph: { siteName: siteConfig.name, locale: siteConfig.locale, type: "website" },
    verification: { google, yandex, other },
    alternates: {
      types: rssAlternate,
    },
    // WordPress → Cài đặt → Đọc → "Ngăn chặn công cụ tìm kiếm": chặn index toàn site
    ...(!seo.blog_public && { robots: { index: false, follow: false } }),
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fcfcfa" },
    { media: "(prefers-color-scheme: dark)", color: "#1b1d22" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className={`${inter.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
