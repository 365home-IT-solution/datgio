import { JsonLd } from "@/components/seo/json-ld";
import { getSeoPageSeo } from "@/services/wordpress/seo-pages";

/** JSON-LD (WebPage, Breadcrumb...) của trang nghiệp vụ, lấy từ "SEO trang" trong WordPress. */
export async function PageSchema({ path }: { path: string }) {
  const seo = await getSeoPageSeo(path);
  return <JsonLd data={seo?.schema} />;
}
