import { MapPin } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { routes } from "@/constants/routes";
import type { PublicCourt } from "@/services/backend/catalog";

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;

/** Thẻ sân trong danh sách (danh mục môn, khu vực); bấm vào mở trang chi tiết `/san/<slug>/` */
export function CourtCard({ court }: { court: PublicCourt }) {
  const place = [court.address, court.wardName, court.provinceName].filter(Boolean).join(", ");
  return (
    <article className="relative flex h-full flex-col overflow-hidden rounded-2xl border">
      <div className="relative aspect-[4/3] bg-muted">
        {court.coverUrl && (
          <Image
            src={court.coverUrl}
            alt={`Ảnh ${court.name}`}
            fill
            unoptimized
            sizes="(min-width: 1024px) 384px, (min-width: 640px) 50vw, 100vw"
            className="object-cover"
          />
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="text-lg font-semibold">
          <Link href={routes.court(court.slug)} className="after:absolute after:inset-0">
            {court.name}
          </Link>
        </h3>
        {place && (
          <p className="flex gap-1.5 text-sm text-muted-foreground">
            <MapPin aria-hidden className="mt-0.5 size-4 shrink-0" />
            {place}
          </p>
        )}
        {court.shortDescription && (
          <p className="line-clamp-2 text-sm text-muted-foreground">{court.shortDescription}</p>
        )}
        <p className="mt-auto pt-2 text-sm">
          {court.unitCount} sân chơi
          {court.priceFrom !== null && (
            <>
              {" · "}
              <span className="font-semibold">Từ {money(court.priceFrom)}</span>
            </>
          )}
          {court.hasPromotion && (
            <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
              Đang giảm giá
            </span>
          )}
        </p>
      </div>
    </article>
  );
}
