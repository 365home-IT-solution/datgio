import { KeyRound, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { findLocation } from "@/constants/locations";
import { routes } from "@/constants/routes";
import { BookingCard, MobileBookingBar } from "@/features/room/components/booking-card";
import { BookingDialog } from "@/features/room/components/booking-dialog";
import { ExtraServices } from "@/features/room/components/extra-services";
import { RoomActions } from "@/features/room/components/room-actions";
import { RoomAmenities } from "@/features/room/components/room-amenities";
import {
  RoomBookingProvider,
  SLOT_CALENDAR_ID,
} from "@/features/room/components/room-booking-context";
import { RoomDescription } from "@/features/room/components/room-description";
import { RoomGallery } from "@/features/room/components/room-gallery";
import { RoomLocation } from "@/features/room/components/room-location";
import { RoomFaq, RoomPolicies } from "@/features/room/components/room-policies";
import { RoomReviews } from "@/features/room/components/room-reviews";
import { RoomSlotCalendar } from "@/features/room/components/room-slot-calendar";
import type { RoomDetail } from "@/features/room/room-detail";
import { getRoom, getRoomPaths } from "@/features/room/rooms";
import { StarIcon } from "@/features/search/components/star-icon";
import { formatRating, isGuestFavorite, ratingLabel } from "@/features/search/listing";
import { ROOM_TYPES } from "@/features/search/search-params";
import { cn } from "@/lib/utils";

type RoomPageProps = PageProps<"/[roomType]/[location]/[property]/[room]">;

/** Dựng sẵn các phòng lúc build. Cache Components yêu cầu >= 1 param; placeholder sẽ trả 404. */
export function generateStaticParams() {
  const paths = getRoomPaths();
  return paths.length > 0
    ? paths
    : [{ roomType: "homestay", location: "__", property: "__", room: "__placeholder__" }];
}

export async function generateMetadata({ params }: RoomPageProps): Promise<Metadata> {
  const result = getRoom(await params);
  if (!result) return { title: "Không tìm thấy phòng", robots: { index: false } };
  const { room, isSample } = result;
  return {
    title: `Phòng ${room.name} – ${room.listing.name}, ${room.listing.area}`,
    description: room.tagline,
    // Dữ liệu mẫu không bao giờ được index
    robots: isSample ? { index: false, follow: false } : undefined,
  };
}

export default function RoomPage(props: RoomPageProps) {
  return (
    <Suspense fallback={<RoomSkeleton />}>
      <RoomView params={props.params} />
    </Suspense>
  );
}

async function RoomView({ params }: Pick<RoomPageProps, "params">) {
  const result = getRoom(await params);
  if (!result) notFound();
  const { room, isSample } = result;
  const { listing } = room;
  const location = findLocation(listing.locationSlug);
  const backHref = routes.search(listing.locationSlug);
  const typeLabel = ROOM_TYPES.find((type) => type.value === listing.roomType)?.label ?? "Chỗ ở";
  const sampleNote = isSample
    ? "Dữ liệu mẫu (chỉ khi chạy dev): tên, giá, mô tả và đánh giá là hư cấu."
    : null;

  return (
    // data-compact-header: header chung thu gọn (máy tính) và ẩn trên điện thoại (ảnh có nút quay
    // lại); data-header-line: giữ đường kẻ dưới header như mẫu. Nội dung rộng tối đa 1120px.
    <article
      data-compact-header
      data-header-line
      className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-10 lg:pt-6"
    >
      <RoomBookingProvider room={room}>
        {/* Máy tính: đường dẫn + tiêu đề + chia sẻ / lưu trên lưới ảnh */}
        <div className="mb-6 hidden lg:block">
          <nav aria-label="Đường dẫn" className="text-sm text-muted-foreground">
            <ol className="flex flex-wrap items-center gap-1.5">
              <li>
                <Link href={routes.home} className="hover:text-foreground hover:underline">
                  Trang chủ
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li>
                <Link href={backHref} className="hover:text-foreground hover:underline">
                  {location?.name ?? listing.area}
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li>{listing.name}</li>
            </ol>
          </nav>
          <div className="mt-2 flex items-end justify-between gap-6">
            <h1 className="text-[26px] leading-tight font-semibold">
              Phòng {room.name} · {listing.name}
            </h1>
            <RoomActions name={room.name} className="shrink-0" />
          </div>
          {sampleNote && <p className="mt-1 text-xs text-muted-foreground">{sampleNote}</p>}
        </div>

        <RoomGallery photos={room.photos} name={room.name} backHref={backHref} />

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,23rem)] lg:gap-20">
          <div className="min-w-0">
            {/* Điện thoại: khối thông tin bo góc phủ lên mép dưới ảnh */}
            <header className="relative -mx-4 -mt-6 rounded-t-3xl bg-background px-4 pt-7 text-center sm:-mx-6 sm:px-6 lg:mx-0 lg:mt-0 lg:rounded-none lg:px-0 lg:pt-8 lg:text-left">
              <h1 className="text-2xl leading-tight font-semibold lg:hidden">
                Phòng {room.name} · {listing.name}
              </h1>
              <p className="mt-3 text-lg font-medium lg:mt-0 lg:text-[22px]">
                {typeLabel} tại {listing.area}
              </p>
              <p className="mt-1 flex flex-wrap items-center justify-center gap-x-2 text-muted-foreground lg:justify-start">
                <span className="inline-flex items-center gap-1">
                  <Users aria-hidden className="size-4" />
                  Tối đa {room.maxGuests} khách
                </span>
                <span aria-hidden>·</span>
                <span>{room.slots.length} khung giờ mỗi ngày</span>
              </p>
              {sampleNote && (
                <p className="mt-2 text-xs text-muted-foreground lg:hidden">{sampleNote}</p>
              )}
            </header>

            <RatingSummary room={room} />

            <div className="flex items-center gap-4 border-b py-6">
              <span
                aria-hidden
                className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-lg font-semibold text-primary-foreground"
              >
                {listing.name.charAt(0)}
              </span>
              <div className="min-w-0">
                <p className="font-semibold">Thuộc {listing.name}</p>
                <p className="text-sm text-muted-foreground">{listing.longDescription}</p>
              </div>
            </div>

            <div className="flex gap-4 border-b py-6">
              <KeyRound aria-hidden className="mt-0.5 size-6 shrink-0" strokeWidth={1.5} />
              <div>
                <p className="font-semibold">Tự nhận phòng</p>
                <p className="text-sm text-muted-foreground">
                  Nhận mã cửa và hướng dẫn qua ứng dụng sau khi thanh toán, không cần gặp chủ nhà.
                </p>
              </div>
            </div>

            <Section title="Giới thiệu" first>
              <RoomDescription room={room} />
            </Section>
            <Section title="Tiện nghi phòng">
              <RoomAmenities amenities={room.amenities} />
            </Section>
            <Section title="Dịch vụ thêm" description="Chọn trước, mang lên phòng khi bạn tới.">
              <ExtraServices />
            </Section>
            <Section
              id={SLOT_CALENDAR_ID}
              title="Lịch đặt phòng"
              description="Chọn một hoặc nhiều khung giờ phù hợp với bạn."
            >
              <RoomSlotCalendar />
            </Section>
          </div>

          <aside aria-label="Đặt phòng" className="hidden lg:block">
            <div className="sticky top-28 pt-8">
              <BookingCard />
            </div>
          </aside>
        </div>

        <Section title="Đánh giá" wide>
          <RoomReviews room={room} />
        </Section>
        <Section title="Nơi bạn sẽ đến" wide>
          <RoomLocation area={listing.area} name={listing.name} position={listing.position} />
        </Section>
        <Section title="Những điều cần biết" wide>
          <RoomPolicies />
        </Section>
        <Section title="Câu hỏi thường gặp" wide>
          <RoomFaq roomName={room.name} />
        </Section>

        <MobileBookingBar />
        <BookingDialog />
      </RoomBookingProvider>
    </article>
  );
}

/**
 * Ô điểm đánh giá dưới tiêu đề: nhãn ("Được khách yêu thích" khi đủ điểm, không thì xếp hạng như
 * "Rất tốt"), điểm, số đánh giá.
 */
function RatingSummary({ room }: { room: RoomDetail }) {
  const { listing } = room;
  return (
    <div className="mt-6 flex items-center gap-6 rounded-2xl border p-4 lg:p-5">
      <p className="flex-1 text-center leading-tight font-semibold lg:text-left">
        {isGuestFavorite(listing) ? (
          <>
            Được khách
            <br />
            yêu thích
          </>
        ) : (
          ratingLabel(listing.rating)
        )}
      </p>
      <div className="flex items-center gap-6">
        <div className="text-center">
          <p className="text-lg leading-tight font-semibold">{formatRating(listing.rating)}</p>
          <p className="flex justify-center gap-0.5" aria-hidden>
            {Array.from({ length: 5 }, (_, index) => (
              <StarIcon key={index} className="size-2.5" />
            ))}
          </p>
          <p className="sr-only">Điểm đánh giá {formatRating(listing.rating)} trên 10</p>
        </div>
        <span aria-hidden className="h-10 w-px bg-border" />
        <div className="text-center">
          <p className="text-lg leading-tight font-semibold">
            {listing.reviewCount.toLocaleString("vi-VN")}
          </p>
          <p className="text-xs">đánh giá</p>
        </div>
      </div>
    </div>
  );
}

function Section({
  id,
  title,
  description,
  first = false,
  wide = false,
  children,
}: {
  id?: string;
  title: string;
  description?: string;
  /** Mục đầu ngay sau phần giới thiệu nhanh: không có đường kẻ trên */
  first?: boolean;
  /** Mục rộng hết khung (dưới cột thẻ đặt phòng) */
  wide?: boolean;
  children: React.ReactNode;
}) {
  const headingId = `${id ?? title}-heading`.replace(/\s+/g, "-");
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cn("scroll-mt-28 py-10", !first && "border-t", wide && "lg:py-12")}
    >
      <h2 id={headingId} className="text-[22px] font-semibold">
        {title}
      </h2>
      {description && <p className="mt-1 text-muted-foreground">{description}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}

function RoomSkeleton() {
  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 lg:px-10">
      <div className="h-8 w-2/3 animate-pulse rounded-xl bg-muted" />
      <div className="mt-6 h-[clamp(240px,38vw,460px)] animate-pulse rounded-3xl bg-muted" />
    </div>
  );
}
