import {
  CircleCheck,
  KeyRound,
  type LucideIcon,
  MapPin,
  MessageSquare,
  SprayCan,
  Tag,
} from "lucide-react";
import {
  REVIEW_CATEGORIES,
  reviewMonth,
  type ReviewCategory,
  type RoomDetail,
} from "@/features/room/room-detail";
import { StarIcon } from "@/features/search/components/star-icon";
import { formatRating, isGuestFavorite, ratingLabel } from "@/features/search/listing";

const CATEGORY_ICONS: Record<ReviewCategory, LucideIcon> = {
  cleanliness: SprayCan,
  accuracy: CircleCheck,
  checkin: KeyRound,
  communication: MessageSquare,
  location: MapPin,
  value: Tag,
};

/**
 * Đánh giá: điểm chung lớn ở giữa, điểm từng hạng mục, rồi các đánh giá gần đây (2 cột trên máy
 * tính). Điểm theo thang 10 như thẻ chỗ ở.
 */
export function RoomReviews({ room }: { room: RoomDetail }) {
  const { listing } = room;
  return (
    <div>
      <div className="text-center">
        <p className="text-6xl font-semibold tracking-tight sm:text-7xl">
          {formatRating(listing.rating)}
        </p>
        <p className="mt-2 text-lg font-semibold">
          {isGuestFavorite(listing) ? "Được khách yêu thích" : ratingLabel(listing.rating)}
        </p>
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
          Dựa trên {listing.reviewCount.toLocaleString("vi-VN")} đánh giá của khách đã ở tại{" "}
          {listing.name}.
        </p>
      </div>

      <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-3 lg:grid-cols-6 lg:divide-x">
        {REVIEW_CATEGORIES.map((category) => {
          const Icon = CATEGORY_ICONS[category.id];
          return (
            <div key={category.id} className="flex flex-col gap-1 lg:px-4 lg:first:pl-0">
              <dt className="text-sm">{category.label}</dt>
              <dd className="flex items-end justify-between gap-2 font-semibold lg:flex-col lg:items-start">
                {formatRating(room.categoryScores[category.id])}
                <Icon aria-hidden className="size-7 lg:mt-4" strokeWidth={1.5} />
              </dd>
            </div>
          );
        })}
      </dl>

      <h3 className="mt-12 text-lg font-semibold">Đánh giá gần đây</h3>
      <ul className="mt-6 grid gap-x-16 gap-y-10 md:grid-cols-2">
        {room.reviews.map((review) => (
          <li key={review.id}>
            <div className="flex items-center gap-3">
              <span
                aria-hidden
                className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-lg font-semibold text-primary"
              >
                {review.author.charAt(0)}
              </span>
              <div>
                <p className="font-semibold">{review.author}</p>
                <p className="text-sm text-muted-foreground">{reviewMonth(review.date)}</p>
              </div>
            </div>
            <p className="mt-3 flex items-center gap-1 text-sm font-medium">
              <StarIcon className="size-3" />
              <span className="sr-only">Điểm</span>
              {formatRating(review.score)}
            </p>
            <p className="mt-1 leading-relaxed">{review.comment}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
