import { JsonLd } from "@/components/seo/json-ld";
import { absoluteUrl, siteConfig } from "@/config/site";
import { getSeoSettings } from "@/services/wordpress/settings";

/**
 * JSON-LD Organization + WebSite cho toàn website.
 * Tên/URL do Next.js quản lý; logo, mạng xã hội (sameAs), loại tổ chức lấy từ plugin SEO.
 * Dùng cùng `@id` với schema Yoast (`<site>/#organization`, `/#website`) để Google gộp thực thể.
 */
export async function SiteSchema() {
  const seo = await getSeoSettings();
  const org = seo.organization;
  const isPerson = org?.type === "Person";
  const orgId = absoluteUrl(isPerson ? "/#person" : "/#organization");

  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": isPerson ? "Person" : "Organization",
            "@id": orgId,
            name: org?.name ?? siteConfig.name,
            url: absoluteUrl("/"),
            [isPerson ? "image" : "logo"]: {
              "@type": "ImageObject",
              url: org?.logo ?? absoluteUrl("/logo.webp"),
            },
            ...(seo.social.length > 0 && { sameAs: seo.social }),
          },
          {
            "@type": "WebSite",
            "@id": absoluteUrl("/#website"),
            url: absoluteUrl("/"),
            name: siteConfig.name,
            inLanguage: "vi-VN",
            publisher: { "@id": orgId },
          },
        ],
      }}
    />
  );
}
