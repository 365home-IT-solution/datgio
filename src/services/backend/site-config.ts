import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { backendFetch } from "./client";

/** Cấu hình chung do admin nhập ở Cài đặt (API công khai `GET /public/site-config`); khoá chưa nhập là null */
export type SiteConfig = Record<string, string | null>;

export type FooterMenuItem = { title: string; url: string | null; target: string };
export type SiteFooter = {
  name: string;
  titleColor: string | null;
  backgroundColor: string | null;
  baseColor: string | null;
  columns: {
    title: string;
    contentType: string;
    textContent: string | null;
    imageContent: string | null;
    iframeContent: string | null;
    googleMap: string | null;
    social: { platform: string; icon: string | null; url: string }[];
    business: {
      name: string;
      address: string;
      phone: string;
      email: string;
      website: string | null;
      taxCode: string | null;
      description: string | null;
      image: string | null;
    } | null;
    menu: { items: (FooterMenuItem & { children: FooterMenuItem[] })[] } | null;
  }[];
};

async function fetchSiteConfig(): Promise<SiteConfig> {
  "use cache";
  cacheLife("minutes");
  cacheTag("site-config");
  // Lỗi (backend tạm mất) ném ra ngoài để không cache cấu hình rỗng
  return backendFetch<SiteConfig>("/public/site-config", { method: "GET" });
}

/** Cấu hình chung của website; backend lỗi thì trả rỗng để trang vẫn hiển thị với giá trị mặc định */
export async function getSiteConfig(): Promise<SiteConfig> {
  try {
    return await fetchSiteConfig();
  } catch {
    return {};
  }
}

async function fetchSiteFooter(): Promise<SiteFooter | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("site-footer");
  return backendFetch<SiteFooter | null>("/public/footer", { method: "GET" });
}

/** Chân trang admin đang bật; chưa bật hoặc backend lỗi thì `null` (dùng chân trang mặc định) */
export async function getSiteFooter(): Promise<SiteFooter | null> {
  try {
    return await fetchSiteFooter();
  } catch {
    return null;
  }
}
