import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Providers } from "@/components/providers";
import { SiteEmbedsBottom, SiteEmbedsTop } from "@/components/seo/site-embeds";
import { rssAlternate, siteConfig } from "@/config/site";
import { getSiteConfig } from "@/services/backend/site-config";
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
  const [seo, config] = await Promise.all([getSeoSettings(), getSiteConfig()]);
  const brand = config.BRAND_NAME || siteConfig.name;
  const description = config.SEO_DESCRIPTION || siteConfig.description;
  const robots = config.SEO_ROBOTS?.split(",").map((value) => value.trim());
  const robotsIndex = robots?.[0] !== "noindex";
  const robotsFollow = robots?.[1] !== "nofollow";
  const ogImage = config.OG_IMAGE ?? "/og-default.png";
  const { google, bing, yandex, baidu, pinterest } = seo.verification;
  const googleVerification = config.GOOGLE_SITE_VERIFICATION || google;
  const other: Record<string, string> = {};
  if (bing) other["msvalidate.01"] = bing;
  if (baidu) other["baidu-site-verification"] = baidu;
  if (pinterest) other["p:domain_verify"] = pinterest;

  return {
    // Canonical / OG tương đối được resolve theo domain này
    metadataBase: new URL(siteConfig.url),
    title: { default: config.SEO_TITLE || brand, template: `%s | ${brand}` },
    description,
    ...(config.SEO_KEYWORDS && { keywords: config.SEO_KEYWORDS }),
    ...(config.SEO_AUTHOR && { authors: [{ name: config.SEO_AUTHOR }] }),
    ...(config.SITE_FAVICON && { icons: { icon: config.SITE_FAVICON } }),
    openGraph: {
      siteName: brand,
      locale: config.OG_LOCALE || siteConfig.locale,
      type: "website",
      ...(config.OG_TITLE && { title: config.OG_TITLE }),
      ...(config.OG_DESCRIPTION && { description: config.OG_DESCRIPTION }),
      ...(ogImage && { images: [ogImage] }),
    },
    twitter: {
      card: config.TWITTER_CARD === "summary" ? "summary" : "summary_large_image",
      ...(config.TWITTER_TITLE && { title: config.TWITTER_TITLE }),
      ...(config.TWITTER_DESCRIPTION && { description: config.TWITTER_DESCRIPTION }),
      ...((config.TWITTER_IMAGE || ogImage) && { images: [config.TWITTER_IMAGE ?? ogImage!] }),
      ...(config.TWITTER_SITE && { site: config.TWITTER_SITE }),
      ...(config.TWITTER_CREATOR && { creator: config.TWITTER_CREATOR }),
    },
    verification: { google: googleVerification, yandex, other },
    alternates: {
      types: rssAlternate,
    },
    // WordPress → Cài đặt → Đọc → "Ngăn chặn công cụ tìm kiếm": chặn index toàn site
    ...(!seo.blog_public || config.SITE_ACTIVE === "off"
      ? { robots: { index: false, follow: false } }
      : config.SEO_ROBOTS && { robots: { index: robotsIndex, follow: robotsFollow } }),
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fcfcfa" },
    { media: "(prefers-color-scheme: dark)", color: "#1b1d22" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const config = await getSiteConfig();
  return (
    <html lang="vi" className={`${inter.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <SiteEmbedsTop config={config} />
        <Providers>{children}</Providers>
        <SiteEmbedsBottom config={config} />
      </body>
    </html>
  );
}
