import type { Prisma } from "../generated/prisma/client.js";

/**
 * Tính lại `media_files.is_used` cho các ảnh: `true` khi còn được gắn ở đâu đó (`media_attachments`, ảnh
 * chia sẻ trong `seo_metas`, ảnh bìa phòng và sân, ảnh danh mục sân, ảnh đại diện bài viết, banner, popup và khuyến mãi), ngược lại `false` để cronjob dọn.
 * Gọi trong cùng transaction với thao tác gắn / gỡ ảnh.
 */
export async function syncMediaUsage(db: Prisma.TransactionClient, ids: bigint[]): Promise<void> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return;

  const [attachments, seo, rooms, courts, categories, posts, banners, popups, promotions] =
    await Promise.all([
      db.media_attachments.findMany({
        where: { media_file_id: { in: unique } },
        select: { media_file_id: true },
      }),
      db.seo_metas.findMany({
        where: { og_image_id: { in: unique } },
        select: { og_image_id: true },
      }),
      db.rooms.findMany({
        where: { thumbnail_id: { in: unique } },
        select: { thumbnail_id: true },
      }),
      db.courts.findMany({
        where: { thumbnail_id: { in: unique } },
        select: { thumbnail_id: true },
      }),
      db.sport_categories.findMany({
        where: { image_id: { in: unique } },
        select: { image_id: true },
      }),
      db.posts.findMany({
        where: { featured_image_id: { in: unique } },
        select: { featured_image_id: true },
      }),
      db.banners.findMany({ where: { image_id: { in: unique } }, select: { image_id: true } }),
      db.popup_images.findMany({ where: { image_id: { in: unique } }, select: { image_id: true } }),
      db.court_promotions.findMany({
        where: { image_id: { in: unique } },
        select: { image_id: true },
      }),
    ]);

  const used = new Set<bigint>();
  for (const row of attachments) used.add(row.media_file_id);
  for (const row of seo) if (row.og_image_id !== null) used.add(row.og_image_id);
  for (const row of rooms) if (row.thumbnail_id !== null) used.add(row.thumbnail_id);
  for (const row of courts) if (row.thumbnail_id !== null) used.add(row.thumbnail_id);
  for (const row of categories) if (row.image_id !== null) used.add(row.image_id);
  for (const row of posts) if (row.featured_image_id !== null) used.add(row.featured_image_id);
  for (const row of banners) if (row.image_id !== null) used.add(row.image_id);
  for (const row of popups) if (row.image_id !== null) used.add(row.image_id);
  for (const row of promotions) if (row.image_id !== null) used.add(row.image_id);

  const now = new Date();
  const inUse = unique.filter((id) => used.has(id));
  const free = unique.filter((id) => !used.has(id));
  if (inUse.length) {
    await db.media_files.updateMany({
      where: { id: { in: inUse }, is_used: false },
      data: { is_used: true, updated_at: now },
    });
  }
  if (free.length) {
    await db.media_files.updateMany({
      where: { id: { in: free }, is_used: true },
      data: { is_used: false, updated_at: now },
    });
  }
}
