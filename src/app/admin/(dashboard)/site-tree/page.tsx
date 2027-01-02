import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { routes } from "@/constants/routes";
import { loadAdmin, requirePlatformAdmin } from "@/features/admin/admin-api";
import { ListCard, TableHead, TableRow } from "@/features/admin/components/list-ui";

export const metadata: Metadata = { title: "Cấu trúc website" };

type Node = {
  depth: 0 | 1;
  label: string;
  /** Đường dẫn công khai; có `[slug]` thì là trang động */
  url: string;
  /** Trang công khai mở được ngay (không phải mẫu động) */
  href?: string;
  source: string;
  manage?: { label: string; href: string };
};

/** Cây trang website công khai (Site Tree đề xuất). Mỗi nhánh cho biết nội dung lấy từ đâu và quản lý ở đâu. */
const TREE: Node[] = [
  {
    depth: 0,
    label: "Trang chủ",
    url: "/",
    href: routes.home,
    source: "Chọn môn, ưu đãi, gợi ý",
    manage: { label: "Môn thể thao", href: routes.adminCourtCatalog },
  },
  {
    depth: 0,
    label: "Sân thể thao",
    url: "/san-the-thao/",
    href: routes.sports,
    source: "Danh mục môn đang bật",
    manage: { label: "Môn thể thao", href: routes.adminCourtCatalog },
  },
  {
    depth: 1,
    label: "Từng môn",
    url: "/san-the-thao/[môn]/",
    source: "Danh sách sân của môn",
    manage: { label: "Danh sách sân", href: routes.adminCourts },
  },
  {
    depth: 0,
    label: "Khu vực (SEO local)",
    url: "/khu-vuc/",
    href: routes.areas,
    source: "Tỉnh, phường có sân",
    manage: { label: "Khu vực", href: routes.adminAreas },
  },
  {
    depth: 1,
    label: "Từng khu vực",
    url: "/khu-vuc/[khu-vực]/",
    source: "Sân theo khu vực",
    manage: { label: "Danh sách sân", href: routes.adminCourts },
  },
  {
    depth: 0,
    label: "Chi tiết sân",
    url: "/san/[tên-sân]/",
    source: "Ảnh, bảng giá, tiện ích, dịch vụ",
    manage: { label: "Danh sách sân", href: routes.adminCourts },
  },
  {
    depth: 0,
    label: "Bảng giá",
    url: "/bang-gia/",
    href: routes.pricing,
    source: "Bảng giá của các sân",
    manage: { label: "Bảng giá nâng cao", href: routes.adminPriceBoards },
  },
  {
    depth: 0,
    label: "Khuyến mãi",
    url: "/khuyen-mai/",
    href: routes.promotions,
    source: "Mã giảm giá công khai đang chạy",
    manage: { label: "Khuyến mãi trên website", href: routes.adminPromotions },
  },
  {
    depth: 0,
    label: "Tin tức (blog SEO)",
    url: "/tin-tuc/",
    href: routes.blog,
    source: "Bài viết WordPress",
    manage: { label: "Kiểm tra SEO", href: routes.adminSeo },
  },
  {
    depth: 1,
    label: "Từng bài viết",
    url: "/tin-tuc/[slug-bài-viết]/",
    source: "Bài viết WordPress",
  },
  {
    depth: 0,
    label: "Hướng dẫn đặt sân",
    url: "/huong-dan-dat-san/",
    href: routes.howToBook,
    source: "Nội dung trong code, SEO ở WordPress",
    manage: { label: "Kiểm tra SEO", href: routes.adminSeo },
  },
  {
    depth: 0,
    label: "Về chúng tôi",
    url: "/ve-chung-toi/",
    href: routes.about,
    source: "Nội dung trong code, SEO ở WordPress",
    manage: { label: "Kiểm tra SEO", href: routes.adminSeo },
  },
  {
    depth: 0,
    label: "Liên hệ",
    url: "/lien-he/",
    href: routes.contact,
    source: "Điện thoại, Zalo, Messenger đã cấu hình",
  },
  {
    depth: 0,
    label: "Tài khoản",
    url: "/tai-khoan/",
    href: routes.account,
    source: "Thông tin và lịch sử đặt sân của khách",
    manage: { label: "Khách hàng", href: routes.adminCustomers },
  },
];

const COLS = "md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_minmax(0,1.4fr)_10rem]";

/**
 * Cấu trúc website: cây trang công khai theo Site Tree đã chốt, kèm nguồn nội dung và nơi quản lý. Mọi trang cách
 * trang chủ tối đa 3 lần bấm (trang chủ, danh mục lớn, trang chi tiết).
 */
export default async function SiteTreePage() {
  await requirePlatformAdmin();
  // Chỉ để kiểm tra quyền admin như các trang khác
  await loadAdmin(async () => null);
  return (
    <>
      <section className="rounded-3xl bg-background p-5">
        <h1 className="truncate text-xl font-semibold">Cấu trúc website</h1>
        <p className="text-sm text-muted-foreground">
          Trang chủ, danh mục lớn rồi trang chi tiết: tối đa 3 lần bấm tới bất kỳ trang nào.
        </p>
      </section>

      <ListCard label="Cây trang website">
        <TableHead cols={COLS} labels={["Trang", "Đường dẫn", "Nội dung", "Quản lý"]} />
        {TREE.map((node) => (
          <TableRow key={node.url} cols={COLS}>
            <span className={`min-w-0 truncate text-sm font-medium ${node.depth ? "pl-6" : ""}`}>
              {node.depth ? "└ " : ""}
              {node.label}
            </span>
            <span className="hidden min-w-0 truncate font-mono text-xs md:block">
              {node.href ? (
                <Link
                  href={node.href}
                  target="_blank"
                  className="inline-flex items-center gap-1 hover:underline"
                >
                  {node.url}
                  <ExternalLink aria-hidden className="size-3" />
                </Link>
              ) : (
                node.url
              )}
            </span>
            <span className="hidden min-w-0 text-sm text-muted-foreground md:block">
              {node.source}
            </span>
            <span className="text-sm">
              {node.manage ? (
                <Link href={node.manage.href} className="underline">
                  {node.manage.label}
                </Link>
              ) : (
                <span className="text-muted-foreground">-</span>
              )}
            </span>
          </TableRow>
        ))}
      </ListCard>
    </>
  );
}
