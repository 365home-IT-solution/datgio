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

/**
 * Backend lỗi (hoặc không có lúc build) thì trả giá trị mặc định ngay trong hàm cache: ném lỗi ra ngoài làm hỏng
 * prerender dù nơi gọi có bắt, còn rút ngắn cache (`cacheLife("seconds")`) thì bị coi là cache miss khi prerender.
 * Giá trị mặc định chỉ nằm trong cache vài phút.
 */
async function getSiteConfig(): Promise<SiteConfig> {
  "use cache";
  cacheLife("minutes");
  cacheTag("site-config");
  try {
    return await backendFetch<SiteConfig>("/public/site-config", { method: "GET" });
  } catch {
    return {};
  }
}

/** Chân trang admin đang bật; chưa bật hoặc backend lỗi thì `null` (dùng chân trang mặc định) */
async function getSiteFooter(): Promise<SiteFooter | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("site-footer");
  try {
    return await backendFetch<SiteFooter | null>("/public/footer", { method: "GET" });
  } catch {
    return null;
  }
}

export { getSiteConfig, getSiteFooter };
