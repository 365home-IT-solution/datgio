import Script from "next/script";
import type { SiteConfig } from "@/services/backend/site-config";

type Part = { kind: "html"; html: string } | { kind: "script"; src?: string; code?: string };

/**
 * Tách mã nhúng do admin dán thành thẻ script (chạy bằng next/script) và phần HTML còn lại (noscript, ảnh pixel).
 * Chỉ admin cấu hình được; React không chạy script chèn bằng innerHTML nên phải tách ra.
 */
function parseEmbed(source: string): Part[] {
  const parts: Part[] = [];
  const pattern = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let last = 0;
  for (const match of source.matchAll(pattern)) {
    const before = source.slice(last, match.index).trim();
    if (before) parts.push({ kind: "html", html: before });
    const src = /\bsrc\s*=\s*["']([^"']+)["']/i.exec(match[1] ?? "")?.[1];
    if (src && /^(https:)?\/\//.test(src)) parts.push({ kind: "script", src });
    else if (!src && match[2]?.trim()) parts.push({ kind: "script", code: match[2] });
    last = (match.index ?? 0) + match[0].length;
  }
  const rest = source.slice(last).trim();
  if (rest) parts.push({ kind: "html", html: rest });
  return parts;
}

function Embed({ source, id }: { source: string | null; id: string }) {
  if (!source) return null;
  return parseEmbed(source).map((part, index) =>
    part.kind === "html" ? (
      <div key={`${id}-${index}`} dangerouslySetInnerHTML={{ __html: part.html }} />
    ) : part.src ? (
      <Script key={`${id}-${index}`} src={part.src} strategy="afterInteractive" />
    ) : (
      <Script key={`${id}-${index}`} id={`${id}-${index}`} strategy="afterInteractive">
        {part.code}
      </Script>
    ),
  );
}

/** Google Analytics, Tag Manager và các đoạn mã tuỳ chỉnh theo cấu hình ở Cài đặt > Mã theo dõi */
export function SiteEmbedsTop({ config }: { config: SiteConfig }) {
  const gtm = config.GTM_ENABLED === "on" && config.GTM_ID ? config.GTM_ID : null;
  return (
    <>
      {gtm && (
        <noscript>
          <iframe
            src={`https://www.googletagmanager.com/ns.html?id=${encodeURIComponent(gtm)}`}
            height="0"
            width="0"
            style={{ display: "none", visibility: "hidden" }}
            title="Google Tag Manager"
          />
        </noscript>
      )}
      <Embed source={config.SCRIPT_BODY_TOP ?? null} id="embed-top" />
    </>
  );
}

export function SiteEmbedsBottom({ config }: { config: SiteConfig }) {
  const ga = config.GA_ENABLED === "on" && config.GA_ID ? config.GA_ID : null;
  const gtm = config.GTM_ENABLED === "on" && config.GTM_ID ? config.GTM_ID : null;
  return (
    <>
      {ga && (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga)}`}
            strategy="afterInteractive"
          />
          <Script id="ga-init" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config',${JSON.stringify(ga)});`}
          </Script>
        </>
      )}
      {gtm && (
        <Script id="gtm-init" strategy="afterInteractive">
          {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s);j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer',${JSON.stringify(gtm)});`}
        </Script>
      )}
      <Embed source={config.SCRIPT_HEADER ?? null} id="embed-head" />
      <Embed source={config.SCRIPT_BODY_BOTTOM ?? null} id="embed-bottom" />
    </>
  );
}
