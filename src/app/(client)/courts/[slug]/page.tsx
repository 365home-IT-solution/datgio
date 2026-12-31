import { MapPin, Star } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { absoluteUrl } from "@/config/site";
import { routes } from "@/constants/routes";
import { CourtQuickActions } from "@/features/court/components/court-quick-actions";
import { COURT_BOOKING_ANCHOR, CourtStickyBar } from "@/features/court/components/court-sticky-bar";
import { LazyBookingBoard } from "@/features/court/components/lazy-booking-board";
import { CourtRatingsSection } from "@/features/court/components/court-ratings";
import { WishlistButton } from "@/features/court/components/wishlist-button";
import { PageFrame } from "@/features/court/components/page-frame";
import { SlotPriceList } from "@/features/court/components/slot-price-list";
import { getAllCourtSlugs, getPublicContact, getPublicCourt } from "@/services/backend/catalog";
import { readOrDefer } from "@/services/backend/defer-to-request";
import { ratingApi } from "@/services/backend/court-rating";
import { getPageSections, type SectionKey } from "@/services/backend/site-layout";

const PLACEHOLDER = "__placeholder__";

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;

/** Prerender các sân đang hiển thị lúc build (không có backend thì chỉ có placeholder, trả 404 khi vào). */
export async function generateStaticParams() {
  const slugs = await getAllCourtSlugs();
  return slugs.length > 0 ? slugs.map((slug) => ({ slug })) : [{ slug: PLACEHOLDER }];
}

export async function generateMetadata({ params }: PageProps<"/courts/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  if (slug === PLACEHOLDER) return { title: "Không tìm thấy sân", robots: { index: false } };
  // Lỗi kết nối khác với "không có sân": tiêu đề tab khớp trang lỗi hiện ra (error.tsx)
  const court = await getPublicCourt(slug).catch(() => undefined);
  if (court === undefined) return { title: "Đã có lỗi xảy ra", robots: { index: false } };
  if (!court) return { title: "Không tìm thấy sân", robots: { index: false } };
  const place = [court.wardName, court.provinceName].filter(Boolean).join(", ");
  const description =
    court.shortDescription ??
    `Đặt sân ${court.category.name} ${court.name}${place ? ` tại ${place}` : ""}: xem giá theo khung giờ, tiện ích và đặt lịch online.`;
  const image = court.photos[0]?.urls.large ?? undefined;
  return {
    title: `${court.name} - Sân ${court.category.name}${place ? ` ${place}` : ""}`,
    description,
    alternates: { canonical: routes.court(slug) },
    openGraph: {
      title: court.name,
      description,
      type: "website",
      ...(image && { images: [image] }),
    },
  };
}

export default function CourtPage(props: PageProps<"/courts/[slug]">) {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-[1440px] px-4" aria-hidden />}>
      <CourtView params={props.params} />
    </Suspense>
  );
}

async function CourtView({ params }: Pick<PageProps<"/courts/[slug]">, "params">) {
  const { slug } = await params;
  const court = await readOrDefer(slug, () => getPublicCourt(slug));
  if (!court) notFound();

  const place = [court.address, court.wardName, court.provinceName].filter(Boolean).join(", ");
  const cover = court.photos[0];
  const rest = court.photos.slice(1, 5);
  const sections = await getPageSections("court_detail");
  const [contact, ratings] = await Promise.all([
    getPublicContact(),
    ratingApi.list(court.id, 1).catch(() => null),
  ]);
  const phone = court.hotline ?? contact.phone;
  const directionsQuery =
    court.latitude !== null && court.longitude !== null
      ? `${court.latitude},${court.longitude}`
      : place || null;
  const summary = ratings?.summary;

  const blocks: Record<SectionKey<"court_detail">, React.ReactNode> = {
    gallery: cover && (
      <div key="gallery" className="mt-6 grid gap-2 sm:grid-cols-4 sm:grid-rows-2">
        <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-muted sm:col-span-2 sm:row-span-2 sm:aspect-auto">
          {cover.urls.large && (
            <Image
              src={cover.urls.large}
              alt={cover.altText ?? `Ảnh ${court.name}`}
              fill
              unoptimized
              priority
              sizes="(min-width: 640px) 50vw, 100vw"
              className="object-cover"
            />
          )}
        </div>
        {rest.map((photo) => (
          <div
            key={photo.id}
            className="relative hidden aspect-[4/3] overflow-hidden rounded-2xl bg-muted sm:block"
          >
            {photo.urls.medium && (
              <Image
                src={photo.urls.medium}
                alt={photo.altText ?? `Ảnh ${court.name}`}
                fill
                unoptimized
                sizes="25vw"
                className="object-cover"
              />
            )}
          </div>
        ))}
      </div>
    ),
    booking: (
      <div key="booking" id={COURT_BOOKING_ANCHOR} className="mt-8 scroll-mt-20">
        {court.priceFrom !== null && (
          <p className="mb-3 text-sm text-muted-foreground">
            Giá từ{" "}
            <span className="text-xl font-semibold text-foreground">{money(court.priceFrom)}</span>
          </p>
        )}
        <LazyBookingBoard
          single
          courts={[
            {
              id: court.id,
              name: court.name,
              slug: court.slug,
              unitCount: court.units.length,
              provinceName: court.provinceName,
            },
          ]}
        />
        <p className="mt-3 text-center text-sm text-muted-foreground">
          Cần hỗ trợ?{" "}
          <Link href={routes.howToBook} className="underline">
            Hướng dẫn đặt sân
          </Link>{" "}
          ·{" "}
          <Link href={routes.contact} className="underline">
            Liên hệ
          </Link>
        </p>
      </div>
    ),
    description: court.description && (
      <section key="description" className="mt-10">
        <h2 className="text-xl font-semibold">Giới thiệu</h2>
        <p className="mt-3 whitespace-pre-line text-muted-foreground">{court.description}</p>
      </section>
    ),
    contact_info: (court.wifi || court.hotline || court.mapUrl || court.video) && (
      <section key="contact_info" className="mt-10">
        <h2 className="text-xl font-semibold">Thông tin liên hệ</h2>
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-[8rem_1fr]">
          {court.hotline && (
            <>
              <dt className="text-muted-foreground">Hotline</dt>
              <dd className="font-medium">{court.hotline}</dd>
            </>
          )}
          {court.wifi && (
            <>
              <dt className="text-muted-foreground">Wifi</dt>
              <dd className="font-medium">{court.wifi}</dd>
            </>
          )}
          {court.mapUrl && (
            <>
              <dt className="text-muted-foreground">Bản đồ</dt>
              <dd>
                <a
                  href={court.mapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium underline"
                >
                  Xem trên bản đồ
                </a>
              </dd>
            </>
          )}
          {court.video && (
            <>
              <dt className="text-muted-foreground">Video</dt>
              <dd>
                <a
                  href={court.video.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium underline"
                >
                  {court.video.title || "Xem video giới thiệu"}
                </a>
              </dd>
            </>
          )}
        </dl>
      </section>
    ),
    price_table: court.units.some((unit) => unit.slots.length > 0) && (
      <section key="price_table" className="mt-10">
        <h2 className="text-xl font-semibold">Khung giờ và giá</h2>
        <p className="mt-1 text-sm text-muted-foreground">Đơn vị: đồng cho cả khung giờ.</p>
        {court.units.map((unit) => (
          <div key={unit.id} className="mt-4">
            <h3 className="mb-2 font-medium">{unit.name}</h3>
            <SlotPriceList slots={unit.slots} />
          </div>
        ))}
      </section>
    ),
    units: court.units.length > 0 && (
      <section key="units" className="mt-10">
        <h2 className="text-xl font-semibold">Sân chơi ({court.units.length})</h2>
        <ul className="mt-3 flex flex-wrap gap-2">
          {court.units.map((unit) => (
            <li key={unit.id} className="rounded-full border px-3 py-1 text-sm">
              {unit.name}
            </li>
          ))}
        </ul>
      </section>
    ),
    amenities: court.amenities.length > 0 && (
      <section key="amenities" className="mt-10">
        <h2 className="text-xl font-semibold">Tiện ích</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {court.amenities.map((item) => (
            <li key={item.id} className="text-muted-foreground">
              {item.name}
            </li>
          ))}
        </ul>
      </section>
    ),
    services: court.services.length > 0 && (
      <section key="services" className="mt-10">
        <h2 className="text-xl font-semibold">Dịch vụ thêm</h2>
        <ul className="mt-3 divide-y rounded-2xl border">
          {court.services.map((item) => (
            <li key={item.id} className="flex justify-between gap-3 px-4 py-3 text-sm">
              <span>{item.name}</span>
              <span className="font-medium tabular-nums">
                {item.price > 0 ? money(item.price) : "Miễn phí"}
                {item.unit && item.price > 0 ? ` / ${item.unit}` : ""}
              </span>
            </li>
          ))}
        </ul>
      </section>
    ),
    ratings: (
      <div key="ratings" className="mt-10">
        <CourtRatingsSection courtId={court.id} />
      </div>
    ),
    cancellation: court.cancellationTiers && (
      <section key="cancellation" className="mt-10">
        <h2 className="text-xl font-semibold">Chính sách huỷ</h2>
        <ul className="mt-3 list-disc pl-5 text-muted-foreground">
          {[...court.cancellationTiers]
            .sort((a, b) => b.hoursBefore - a.hoursBefore)
            .map((tier) => (
              <li key={tier.hoursBefore}>
                Huỷ trước {tier.hoursBefore} giờ: hoàn {tier.refundPercent}% tiền đã trả.
              </li>
            ))}
        </ul>
      </section>
    ),
  };

  return (
    <PageFrame
      trail={[
        { name: "Sân thể thao", path: routes.sports },
        { name: court.name, path: routes.court(slug) },
      ]}
      title={court.name}
      description={court.shortDescription}
      extraSchema={[
        {
          "@context": "https://schema.org",
          "@type": "SportsActivityLocation",
          name: court.name,
          url: absoluteUrl(routes.court(slug)),
          ...(cover?.urls.large && { image: cover.urls.large }),
          ...(court.shortDescription && { description: court.shortDescription }),
          ...(court.priceFrom !== null && { priceRange: `Từ ${money(court.priceFrom)}` }),
          address: {
            "@type": "PostalAddress",
            streetAddress: court.address ?? undefined,
            addressLocality: court.wardName ?? undefined,
            addressRegion: court.provinceName ?? undefined,
            addressCountry: "VN",
          },
          ...(court.latitude !== null &&
            court.longitude !== null && {
              geo: {
                "@type": "GeoCoordinates",
                latitude: court.latitude,
                longitude: court.longitude,
              },
            }),
        },
      ]}
    >
      {place && (
        <p className="mt-3 flex gap-1.5 text-sm text-muted-foreground">
          <MapPin aria-hidden className="mt-0.5 size-4 shrink-0" />
          {place}
        </p>
      )}

      {summary && summary.total > 0 && summary.average !== null && (
        <a
          href="#ratings"
          className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline"
        >
          <Star aria-hidden className="size-4 fill-current text-primary" />
          {summary.average.toFixed(1)}
          <span className="font-normal text-muted-foreground">({summary.total} đánh giá)</span>
        </a>
      )}

      <CourtQuickActions
        name={court.name}
        phone={phone}
        zaloLink={contact.zaloLink}
        directionsQuery={directionsQuery}
      />

      <div className="mt-3">
        <WishlistButton courtId={court.id} />
      </div>

      {sections.map((key) => blocks[key])}

      <div className="h-20 lg:hidden" aria-hidden />
      <CourtStickyBar
        priceFrom={court.priceFrom !== null ? money(court.priceFrom) : null}
        phone={phone}
      />
    </PageFrame>
  );
}
