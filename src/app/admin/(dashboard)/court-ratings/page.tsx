import type { Metadata } from "next";
import Link from "next/link";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { CourtRatingActions } from "@/features/admin/components/court-rating-actions";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { formatDateTime } from "@/features/admin/format";

export const metadata: Metadata = { title: "Đánh giá" };

const COLS = "md:grid-cols-[minmax(0,1fr)_5rem_minmax(0,1.6fr)_7rem_6rem]";
const FILTERS = [
  { value: "", label: "Tất cả" },
  { value: "unanswered", label: "Chưa trả lời" },
  { value: "hidden", label: "Đã ẩn" },
] as const;

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Kiểm duyệt đánh giá sân (như RatingAdminController của 365sport): trả lời công khai, ẩn đánh giá vi phạm, xoá */
export default async function CourtRatingsPage({
  searchParams,
}: PageProps<"/admin/court-ratings">) {
  const params = await searchParams;
  const asked = one(params.filter);
  const filter = FILTERS.find((item) => item.value === asked)?.value ?? "";
  const page = Math.max(1, Number(one(params.page)) || 1);
  const data = await loadAdmin((api, token) =>
    api.courtRatings(token, {
      hidden: filter === "hidden" ? "1" : undefined,
      replied: filter === "unanswered" ? "0" : undefined,
      page,
    }),
  );
  const link = (nextFilter: string, nextPage = 1) => {
    const query = new URLSearchParams();
    if (nextFilter) query.set("filter", nextFilter);
    if (nextPage > 1) query.set("page", String(nextPage));
    const text = query.toString();
    return text ? `${routes.adminCourtRatings}?${text}` : routes.adminCourtRatings;
  };
  const pages = Math.max(1, Math.ceil(data.total / data.limit));

  return (
    <>
      <section className="rounded-3xl bg-background p-5">
        <h1 className="text-xl font-semibold">Đánh giá</h1>
        <p className="text-sm text-muted-foreground">
          Đánh giá của khách về chi nhánh. Đánh giá bị ẩn không hiện công khai và không tính vào
          điểm trung bình.{" "}
          {data.unanswered > 0 ? (
            <strong>{data.unanswered} đánh giá chưa trả lời.</strong>
          ) : (
            "Đã trả lời hết."
          )}
        </p>
      </section>

      <ListCard
        label="Danh sách đánh giá"
        toolbar={
          <FilterPill
            label="Lọc"
            options={FILTERS.map((item) => ({
              label: item.label,
              href: link(item.value),
              active: item.value === filter,
            }))}
          />
        }
      >
        <TableHead cols={COLS} labels={["Khách", "Sao", "Nội dung", "Trạng thái", ""]} />
        {data.items.length === 0 ? (
          <EmptyRows>Chưa có đánh giá nào.</EmptyRows>
        ) : (
          data.items.map((row) => (
            <TableRow key={row.id} cols={COLS}>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">
                  {row.customerName ?? "Khách"}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {row.courtName} · {formatDateTime(row.createdAt)}
                </span>
              </span>
              <span className="text-sm tabular-nums">{row.star} sao</span>
              <span className="hidden min-w-0 md:block">
                <span className="block truncate text-sm">{row.comment ?? "Không có nội dung"}</span>
                {row.reply && (
                  <span className="block truncate text-xs text-muted-foreground">
                    Đã trả lời: {row.reply}
                  </span>
                )}
              </span>
              <span>
                {row.hidden ? (
                  <StatusPill tone="bad">Đã ẩn</StatusPill>
                ) : row.reply ? (
                  <StatusPill tone="good">Đã trả lời</StatusPill>
                ) : (
                  <StatusPill tone="warn">Chưa trả lời</StatusPill>
                )}
              </span>
              <span className="md:text-right">
                <CourtRatingActions rating={row} />
              </span>
            </TableRow>
          ))
        )}
        <nav
          aria-label="Phân trang"
          className="flex items-center justify-between gap-3 px-2 pt-4 text-sm"
        >
          <span className="text-muted-foreground">
            Trang {data.page}/{pages} · {data.total} đánh giá
          </span>
          <span className="flex gap-3">
            {data.page > 1 && (
              <Link prefetch={false} href={link(filter, data.page - 1)} className="underline">
                Trang trước
              </Link>
            )}
            {data.page < pages && (
              <Link prefetch={false} href={link(filter, data.page + 1)} className="underline">
                Trang sau
              </Link>
            )}
          </span>
        </nav>
      </ListCard>
    </>
  );
}
