import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { backendFetch } from "./client";
import type { PublicCourt } from "./catalog";

/** Banner và popup do admin quản lý (API công khai `GET /public/banners`, `GET /public/popups`) */
export type SiteBanner = {
  id: number;
  title: string | null;
  description: string | null;
  url: string | null;
  imageUrl: string;
};
export type SitePopupImage = { id: number; imageUrl: string; url: string | null };

/** Trang ghép sẵn (API `GET /public/app-pages/:slug`) */
export type AppPageSection =
  | { type: "banner"; items: SiteBanner[] }
  | (AppSectionBase & { type: "court_list"; courts: PublicCourt[] })
  | (AppSectionBase & { type: "promotion_list"; promotions: AppPromotion[] });
type AppSectionBase = {
  title: string | null;
  subtitle: string | null;
  layout: string;
  showArrow: boolean;
  viewAllUrl: string | null;
};
export type AppPromotion = {
  id: number;
  name: string;
  description: string | null;
  label: string | null;
  type: "percentage" | "fixed";
  value: number;
  endAt: string;
};
export type AppPage = {
  slug: string;
  name: string;
  description: string | null;
  sections: AppPageSection[];
};

/** Menu theo vị trí (API `GET /public/menus/:location`) */
export type SiteMenuItem = {
  title: string;
  url: string | null;
  target: string;
  children: SiteMenuItem[];
};

/** Bộ hỏi đáp (API `GET /public/faqs/:slug`) */
export type SiteFaq = {
  name: string;
  slug: string;
  items: { question: string; answer: string }[];
};

/** Biểu mẫu CMS (API `GET /public/forms/:id`, `POST /public/forms/:id/submit`) */
export type CmsFormField = {
  type: string;
  label: string;
  name: string;
  options: unknown;
  isRequired: boolean;
  minLength: number | null;
  maxLength: number | null;
};
export type CmsForm = {
  id: number;
  name: string;
  submitButtonText: string | null;
  successMessage: string | null;
  errorMessage: string | null;
  fields: CmsFormField[];
};

/*
 * Mọi hàm đọc: backend lỗi hoặc chưa cấu hình thì trả giá trị rỗng ngay trong hàm cache (ném lỗi ra ngoài làm hỏng
 * prerender, xem `getSiteConfig`). 404 là "chưa có nội dung" nên cũng trả rỗng.
 */

export async function getBanners(): Promise<SiteBanner[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("site-banners");
  try {
    return await backendFetch<SiteBanner[]>("/public/banners", { method: "GET" });
  } catch {
    return [];
  }
}

export async function getPopups(): Promise<SitePopupImage[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("site-popups");
  try {
    return await backendFetch<SitePopupImage[]>("/public/popups", { method: "GET" });
  } catch {
    return [];
  }
}

/** Trang ghép sẵn theo mã; chưa có hoặc đã tắt thì `null` */
export async function getAppPage(slug: string, province?: string): Promise<AppPage | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("app-pages");
  const query = province ? `?province=${encodeURIComponent(province)}` : "";
  try {
    return await backendFetch<AppPage>(`/public/app-pages/${encodeURIComponent(slug)}${query}`, {
      method: "GET",
    });
  } catch {
    return null;
  }
}

export async function getMenu(location: string): Promise<SiteMenuItem[] | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("site-menus");
  try {
    const menu = await backendFetch<{ items: SiteMenuItem[] }>(
      `/public/menus/${encodeURIComponent(location)}`,
      { method: "GET" },
    );
    return menu.items;
  } catch {
    return null;
  }
}

export async function getFaq(slug: string): Promise<SiteFaq | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("site-faqs");
  try {
    return await backendFetch<SiteFaq>(`/public/faqs/${encodeURIComponent(slug)}`, {
      method: "GET",
    });
  } catch {
    return null;
  }
}

export async function getCmsForm(id: number): Promise<CmsForm | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("site-forms");
  try {
    return await backendFetch<CmsForm>(`/public/forms/${id}`, { method: "GET" });
  } catch {
    return null;
  }
}

/** Gửi biểu mẫu: không cache; lỗi nghiệp vụ (thiếu trường, gửi quá nhiều) ném `BackendError` để nơi gọi hiện cho khách */
export function submitCmsForm(
  id: number,
  values: Record<string, string | string[]>,
  forwardedFor: string | null,
): Promise<{ message?: string }> {
  return backendFetch<{ message?: string }>(`/public/forms/${id}/submit`, {
    body: values,
    forwardedFor,
  });
}
