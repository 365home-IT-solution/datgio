"use client";

import { ArrowLeft, Clock, MapPin, Navigation, Share2, Star, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { DragScrollRow } from "@/components/site/drag-scroll-row";
import { routes } from "@/constants/routes";
import { formatMinute } from "@/features/admin/court-booking";
import { MapHeartButton } from "@/features/court/components/map-heart-button";
import { formatDistance, formatDuration } from "@/features/court/map-route";
import type { MapCourtDetail, RouteResult } from "@/features/court/map-actions";
import { cn } from "@/lib/utils";

const TABS = [
  { key: "info", label: "Thông tin" },
  { key: "directions", label: "Chỉ đường" },
  { key: "membership", label: "Gói hội viên" },
  { key: "services", label: "Dịch vụ" },
  { key: "gallery", label: "Hình ảnh" },
  { key: "policy", label: "Điều khoản & quy định" },
  { key: "reviews", label: "Đánh giá" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)}đ`;

const CELL: Record<string, string> = {
  free: "border border-gray-200 bg-white",
  booked: "bg-red-400",
  held: "bg-red-300",
  blocked: "bg-gray-300",
  past: "bg-gray-100",
};
const CELL_LABEL: Record<string, string> = {
  free: "Trống",
  booked: "Đã đặt",
  held: "Đang giữ",
  blocked: "Khoá",
  past: "Hết giờ",
};

/**
 * Ngăn chi tiết sân của trang bản đồ (như 365sport): ảnh bìa với nút chia sẻ, yêu thích, chỉ đường và Đặt lịch; điểm
 * đánh giá, tên, môn, địa chỉ, giờ mở cửa; các tab Thông tin (khung giờ hôm nay), Chỉ đường, Gói hội viên, Dịch vụ,
 * Hình ảnh, Điều khoản và Đánh giá. Hàng tab và bảng giờ không có thanh cuộn: nắm kéo hoặc bấm nút hai đầu.
 */
export function CourtMapDetail({
  loading,
  error,
  data,
  name,
  categoryName,
  routeState,
  hasMe,
  onClose,
  onDirections,
}: {
  loading: boolean;
  error: string | null;
  data: MapCourtDetail | null;
  name: string;
  categoryName: string;
  routeState: { loading: boolean; error: string | null; result: RouteResult | null };
  hasMe: boolean;
  onClose: () => void;
  onDirections: () => void;
}) {
  const [tab, setTab] = useState<TabKey>("info");
  const detail = data?.detail;
  const times = data?.today?.units[0]?.cells.map((cell) => formatMinute(cell.start)) ?? [];
  const hours = (() => {
    const cells = data?.today?.units.flatMap((unit) => unit.cells) ?? [];
    if (cells.length === 0) return null;
    return `${formatMinute(Math.min(...cells.map((c) => c.start)))} - ${formatMinute(Math.max(...cells.map((c) => c.end)))}`;
  })();
  const href = detail ? routes.court(detail.slug) : routes.sports;
  const cover = detail?.photos[0]?.urls.large ?? detail?.photos[0]?.urls.medium ?? null;
  const place = detail
    ? [detail.address, detail.wardName, detail.provinceName].filter(Boolean).join(", ")
    : "";

  const share = async () => {
    if (!detail) return;
    const url = `${window.location.origin}${href}`;
    try {
      if (navigator.share) await navigator.share({ title: detail.name, url });
      else await navigator.clipboard.writeText(url);
    } catch {
      // Người dùng đóng hộp chia sẻ hoặc trình duyệt chặn clipboard: không cần báo lỗi
    }
  };

  return (
    <div className="flex min-h-0 flex-1 [scrollbar-width:none] flex-col overflow-y-auto [&::-webkit-scrollbar]:hidden">
      <div className="flex items-center gap-2 border-b border-gray-100 p-3">
        <button
          type="button"
          onClick={onClose}
          aria-label="Quay lại danh sách"
          className="flex size-8 shrink-0 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100"
        >
          <ArrowLeft aria-hidden className="size-4" />
        </button>
        <span className="flex-1 truncate text-sm font-semibold text-gray-900">{name}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng"
          className="flex size-8 shrink-0 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100"
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>

      <div className="relative h-40 w-full shrink-0 bg-gray-100">
        {cover && (
          <Image src={cover} alt={name} fill unoptimized sizes="600px" className="object-cover" />
        )}
        <div className="absolute inset-x-3 bottom-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => void share()}
            aria-label="Chia sẻ"
            className="flex size-9 items-center justify-center rounded-full bg-white/95 text-gray-600 shadow-sm hover:text-gray-900"
          >
            <Share2 aria-hidden className="size-4" />
          </button>
          {detail && <MapHeartButton courtId={detail.id} />}
          <button
            type="button"
            onClick={() => {
              setTab("directions");
              onDirections();
            }}
            disabled={routeState.loading}
            aria-label="Chỉ đường"
            className="flex size-9 items-center justify-center rounded-full bg-white/95 text-gray-600 shadow-sm hover:text-primary disabled:opacity-60"
          >
            <Navigation
              aria-hidden
              className={cn("size-4", routeState.loading && "animate-pulse")}
            />
          </button>
          <Link
            href={href}
            className="ml-auto rounded-full bg-primary px-4 py-2 text-xs font-extrabold text-primary-foreground uppercase shadow-sm hover:brightness-95"
          >
            Đặt lịch
          </Link>
        </div>
      </div>

      <div className="px-3 pt-3">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
          <Star aria-hidden className="size-3.5 fill-current" />
          {data && data.rating.average !== null
            ? `${data.rating.average} (${data.rating.total} đánh giá)`
            : "Chưa có đánh giá"}
        </span>
      </div>

      <div className="px-3 pt-3">
        <p className="text-base font-extrabold text-gray-900">{name}</p>
        {categoryName && (
          <span className="mt-1 inline-block rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-600">
            {categoryName}
          </span>
        )}
      </div>

      {loading && <p className="p-4 text-sm text-gray-400">Đang tải thông tin sân...</p>}
      {error && (
        <p role="alert" className="p-4 text-sm text-red-500">
          {error}
        </p>
      )}

      {detail && (
        <>
          <div className="mx-3 mt-3 space-y-2 rounded-xl border border-gray-100 bg-gray-50 p-3 text-sm">
            <p className="flex items-start gap-2 text-gray-700">
              <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-gray-400" />
              <span>{place}</span>
            </p>
            {hours && (
              <p className="flex items-center gap-2 text-gray-700">
                <Clock aria-hidden className="size-4 shrink-0 text-gray-400" />
                <span>{hours}</span>
              </p>
            )}
          </div>

          <div className="sticky top-0 z-10 mt-4 border-b border-gray-100 bg-white">
            <DragScrollRow label="Thông tin sân" role="tablist" className="gap-4 px-3 text-sm">
              {TABS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.key}
                  onClick={() => setTab(item.key)}
                  className={cn(
                    "shrink-0 border-b-2 pt-1 pb-2 font-semibold whitespace-nowrap transition",
                    tab === item.key
                      ? "border-primary text-primary"
                      : "border-transparent text-gray-500",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </DragScrollRow>
          </div>

          <div className="flex-1 p-3">
            {tab === "info" && (
              <div>
                <p className="text-sm text-gray-600">{detail.description || "Chưa có mô tả."}</p>
                <p className="mt-1 mb-3 text-xs text-gray-400">
                  {detail.units.length} sân con đang mở đặt lịch.
                </p>
                <p className="mb-2 text-xs font-bold tracking-wide text-gray-500 uppercase">
                  Khung giờ hôm nay
                </p>
                {data?.today && data.today.units.length > 0 ? (
                  <div className="rounded-lg border border-gray-100">
                    <DragScrollRow label="Khung giờ hôm nay" className="gap-0 p-0">
                      <table className="w-full border-collapse text-[11px]">
                        <thead>
                          <tr>
                            <th className="sticky left-0 z-10 bg-gray-50 px-2 py-1.5 text-left font-bold text-gray-600">
                              Sân
                            </th>
                            {times.map((time, index) => (
                              <th
                                key={`${time}-${index}`}
                                className="bg-gray-50 px-1.5 py-1.5 text-center font-bold whitespace-nowrap text-gray-500"
                              >
                                {time}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {data.today.units.map((unit) => (
                            <tr key={unit.id} className="border-t border-gray-100">
                              <td className="sticky left-0 z-10 bg-white px-2 py-1 font-semibold whitespace-nowrap text-gray-800">
                                {unit.name}
                              </td>
                              {unit.cells.map((cell, index) => (
                                <td key={index} className="p-0.5">
                                  <div
                                    className={cn("h-5 w-8 rounded", CELL[cell.state])}
                                    title={`${formatMinute(cell.start)} - ${formatMinute(cell.end)}: ${CELL_LABEL[cell.state]}`}
                                  />
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </DragScrollRow>
                  </div>
                ) : (
                  <p className="text-xs text-gray-400">Chưa có khung giờ để hiển thị.</p>
                )}
                <Link
                  href={href}
                  className="mt-3 block w-full rounded-lg bg-primary py-2.5 text-center text-sm font-bold text-primary-foreground hover:opacity-90"
                >
                  Xem đầy đủ &amp; đặt lịch
                </Link>
              </div>
            )}

            {tab === "directions" && (
              <div>
                {routeState.loading && (
                  <p className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-sm text-gray-500">
                    Đang tìm đường đi...
                  </p>
                )}
                {routeState.error && !routeState.loading && (
                  <p className="text-xs font-medium text-red-500">{routeState.error}</p>
                )}
                {routeState.result && !routeState.loading && (
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
                    <p className="mb-2 text-xs font-bold tracking-wide text-gray-500 uppercase">
                      Hướng dẫn đi đường
                    </p>
                    <p className="mb-2 text-xs font-semibold text-primary">
                      {routeState.result.distance !== null &&
                        formatDistance(routeState.result.distance)}
                      {routeState.result.duration !== null &&
                        ` · khoảng ${formatDuration(routeState.result.duration)}`}
                    </p>
                    <ol className="space-y-2 text-sm">
                      {routeState.result.steps.map((step, index) => (
                        <li key={index} className="flex items-start gap-2">
                          <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-bold text-primary">
                            {index + 1}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-gray-800">{step.instruction}</span>
                            <span className="block text-xs text-gray-400">
                              {formatDistance(step.distance)}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
                {!routeState.loading && !routeState.error && !routeState.result && (
                  <div className="py-8 text-center">
                    <Navigation aria-hidden className="mx-auto mb-2 size-8 text-gray-300" />
                    <p className="text-sm text-gray-400">
                      {hasMe
                        ? "Bấm nút bên dưới để xem hướng dẫn đi đường."
                        : "Bấm nút bên dưới, cho phép xem vị trí để vẽ đường đi."}
                    </p>
                    <button
                      type="button"
                      onClick={onDirections}
                      className="mt-3 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90"
                    >
                      Chỉ đường
                    </button>
                  </div>
                )}
              </div>
            )}

            {tab === "membership" && <p className="text-sm text-gray-400">Chưa có gói hội viên.</p>}

            {tab === "services" && (
              <div className="space-y-4 text-sm">
                {detail.services.length > 0 ? (
                  <ul className="divide-y divide-gray-100 rounded-lg border border-gray-100">
                    {detail.services.map((service) => (
                      <li key={service.id} className="flex justify-between gap-3 px-3 py-2">
                        <span>{service.name}</span>
                        <span className="font-semibold">
                          {money(service.price)}
                          {service.unit ? ` / ${service.unit}` : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-gray-400">Chưa có dịch vụ.</p>
                )}
                {detail.amenities.length > 0 && (
                  <p className="text-gray-600">
                    <strong>Tiện ích:</strong>{" "}
                    {detail.amenities.map((item) => item.name).join(", ")}
                  </p>
                )}
              </div>
            )}

            {tab === "gallery" &&
              (detail.photos.length > 0 ? (
                <div className="grid grid-cols-3 gap-2">
                  {detail.photos.map((photo) => (
                    <div
                      key={photo.id}
                      className="relative aspect-square overflow-hidden rounded-lg bg-gray-100"
                    >
                      {photo.urls.medium && (
                        <Image
                          src={photo.urls.medium}
                          alt={photo.altText ?? name}
                          fill
                          unoptimized
                          sizes="200px"
                          className="object-cover"
                        />
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-400">Chưa có hình ảnh.</p>
              ))}

            {tab === "policy" && (
              <div className="text-sm text-gray-600">
                {detail.cancellationTiers && detail.cancellationTiers.length > 0 ? (
                  <>
                    <p className="mb-2 font-semibold text-gray-800">Hoàn tiền khi huỷ</p>
                    <ul className="space-y-1">
                      {detail.cancellationTiers.map((tier) => (
                        <li key={tier.hoursBefore}>
                          Huỷ trước {tier.hoursBefore} giờ: hoàn {tier.refundPercent}%
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="text-gray-400">Áp dụng chính sách huỷ mặc định của hệ thống.</p>
                )}
              </div>
            )}

            {tab === "reviews" && (
              <div className="text-sm text-gray-600">
                <p>
                  {data && data.rating.average !== null
                    ? `${data.rating.average}/5 từ ${data.rating.total} đánh giá.`
                    : "Chưa có đánh giá."}
                </p>
                <Link
                  href={href}
                  className="mt-2 inline-block font-semibold text-primary underline"
                >
                  Xem chi tiết đánh giá
                </Link>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
