import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckList } from "@/features/admin/components/check-list";
import { withPostImages } from "@/features/admin/admin-posts";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { SeoPostList } from "@/features/admin/components/seo-post-list";
import { isSeoView } from "@/features/admin/seo-views";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePlatformAdmin } from "@/features/admin/admin-api";
import { isRestApiPublic } from "@/features/seo/seo-audit";
import { getSeoReport } from "@/features/seo/seo-report";
import { getSiteInfo } from "@/services/wordpress/api";
import { getSeoSettings } from "@/services/wordpress/settings";
import { PurgeCacheButton } from "../purge-cache-button";

export const metadata: Metadata = { title: "Kiểm tra SEO" };

export default async function SeoAuditPage({ searchParams }: PageProps<"/admin/seo">) {
  await requirePlatformAdmin();
  const [report, { view }] = await Promise.all([getSeoReport(), searchParams]);
  const rows = await withPostImages(report.rows);
  const siteErrors = report.siteChecks.filter((c) => c.status === "error").length;
  const siteWarnings = report.siteChecks.filter((c) => c.status === "warn").length;

  return (
    <>
      <AdminPageHeader
        title="Kiểm tra SEO"
        description={
          <>
            Thiết lập WordPress và {report.rows.length} bài mới nhất · điểm trung bình{" "}
            <strong className="font-semibold text-foreground">{report.average}/100</strong>
            {report.linkCheckAvailable &&
              ` · ${report.brokenTotal} link nội bộ hỏng trong ${report.brokenPosts} bài`}
            . Bấm vào bài để xem từng tiêu chí và cách sửa.
          </>
        }
      />

      <SeoPostList
        rows={rows}
        timezone={report.timezone}
        initialView={isSeoView(view) ? view : "all"}
      />

      <div className="grid grid-cols-1 gap-4 @5xl/main:grid-cols-3">
        <Card id="site-settings" className="scroll-mt-28 @5xl/main:col-span-2">
          <CardHeader>
            <CardTitle>Thiết lập WordPress</CardTitle>
            <CardDescription>Ảnh hưởng tới toàn bộ website</CardDescription>
            <CardAction className="flex gap-1">
              {siteErrors > 0 && <Badge variant="destructive">{siteErrors} lỗi</Badge>}
              {siteWarnings > 0 && <Badge variant="outline">{siteWarnings} cảnh báo</Badge>}
              {siteErrors + siteWarnings === 0 && <Badge>Đạt hết</Badge>}
            </CardAction>
          </CardHeader>
          <CardContent>
            <CheckList checks={report.siteChecks} />
          </CardContent>
        </Card>
        <Suspense fallback={<Skeleton className="min-h-64 rounded-2xl" />}>
          <SystemCard />
        </Suspense>
      </div>
    </>
  );
}

async function SystemCard() {
  const [site, settings, apiPublic] = await Promise.all([
    getSiteInfo().catch(() => null),
    getSeoSettings(),
    isRestApiPublic(),
  ]);
  const rows: [string, React.ReactNode][] = [
    [
      "WordPress",
      site ? <Badge>Đã kết nối</Badge> : <Badge variant="destructive">Chưa kết nối</Badge>,
    ],
    [
      "Plugin SEO",
      <Badge key="p" variant="secondary">
        {settings.provider === "rankmath"
          ? "Rank Math"
          : settings.provider === "yoast"
            ? "Yoast SEO"
            : "Chưa có"}
      </Badge>,
    ],
    [
      "Hiển thị với Google",
      settings.blog_public ? (
        <Badge variant="secondary">Cho phép</Badge>
      ) : (
        <Badge variant="destructive">Đang chặn</Badge>
      ),
    ],
    [
      "REST API",
      apiPublic === null ? (
        <Badge variant="outline">Không rõ</Badge>
      ) : apiPublic ? (
        <Badge variant="destructive">Công khai</Badge>
      ) : (
        <Badge variant="secondary">Đã khoá</Badge>
      ),
    ],
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle>Hệ thống</CardTitle>
        <CardDescription>WordPress và cache nội dung</CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="divide-y text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between py-2">
              <dt className="text-muted-foreground">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
      <CardFooter className="mt-auto flex-col items-start gap-2">
        <p className="text-xs text-muted-foreground">
          WordPress tự làm mới website khi đăng bài. Chỉ xoá cache khi cần làm mới thủ công.
        </p>
        <PurgeCacheButton />
      </CardFooter>
    </Card>
  );
}
