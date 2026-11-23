import "server-only";
import { cache } from "react";
import { env } from "@/config/env";
import { checkLinks, getLinkIndex } from "@/features/seo/link-check";
import { routes } from "@/constants/routes";
import {
  auditPost,
  auditSettings,
  getPostsForAudit,
  isRestApiPublic,
  type Check,
} from "@/features/seo/seo-audit";
import { wpDateToIso } from "@/services/wordpress/format";
import { getSeoPages } from "@/services/wordpress/seo-pages";
import { getSeoSettings } from "@/services/wordpress/settings";

/** Một dòng trong bảng Kiểm tra SEO — chỉ dữ liệu cần hiển thị (không có nội dung bài). */
export type AuditRow = {
  id: number;
  title: string;
  score: number;
  errors: number;
  warnings: number;
  brokenLinks: number;
  focusKeyword: string | null;
  noindex: boolean;
  modified: string;
  viewUrl: string;
  editUrl: string | null;
  checks: Check[];
};

export type SeoReport = {
  siteChecks: Check[];
  rows: AuditRow[];
  average: number;
  brokenTotal: number;
  brokenPosts: number;
  linkCheckAvailable: boolean;
  timezone: string;
};

/** Chấm SEO thiết lập WordPress + 30 bài mới nhất. Dùng chung (cache theo request). */
export const getSeoReport = cache(async (): Promise<SeoReport> => {
  const [settings, seoPages, posts, linkIndex, apiPublic] = await Promise.all([
    getSeoSettings(),
    getSeoPages().catch(() => []),
    getPostsForAudit().catch(() => []),
    getLinkIndex().catch(() => null),
    isRestApiPublic(),
  ]);

  const linkChecks = await Promise.all(
    posts.map((post) =>
      linkIndex ? checkLinks(post.content.rendered, linkIndex) : Promise.resolve(undefined),
    ),
  );

  const rows = posts
    .map((post, i): AuditRow => {
      const audit = auditPost(post, linkChecks[i]);
      const broken = linkChecks[i]?.issues.filter((issue) => issue.kind === "broken").length ?? 0;
      return {
        id: post.id,
        title: audit.title,
        score: audit.score,
        errors: audit.checks.filter((c) => c.status === "error").length,
        warnings: audit.checks.filter((c) => c.status === "warn").length,
        brokenLinks: broken,
        focusKeyword: post.nextjs_seo?.focus_keyword ?? null,
        noindex: Boolean(post.nextjs_seo?.noindex),
        modified: wpDateToIso(post.modified_gmt, post.modified_gmt),
        viewUrl: routes.post(post.slug),
        editUrl: env.wordpressUrl
          ? `${env.wordpressUrl}/wp-admin/post.php?post=${post.id}&action=edit`
          : null,
        checks: audit.checks,
      };
    })
    .sort((a, b) => a.score - b.score);

  return {
    siteChecks: auditSettings(settings, seoPages, apiPublic),
    rows,
    average: rows.length ? Math.round(rows.reduce((s, r) => s + r.score, 0) / rows.length) : 0,
    brokenTotal: rows.reduce((s, r) => s + r.brokenLinks, 0),
    brokenPosts: rows.filter((r) => r.brokenLinks > 0).length,
    linkCheckAvailable: linkIndex !== null,
    timezone: settings.timezone,
  };
});
