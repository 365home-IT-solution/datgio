"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useRef } from "react";
import { MAP_ATTRIBUTION, MAP_DEFAULT_VIEW, MAP_TILE_URL } from "@/constants/map";
import { formatVnd, listingPrice, type Listing } from "@/features/search/listing";
import type { BookingMode } from "@/features/search/search-params";
import { cn } from "@/lib/utils";

const PIN_BASE =
  "absolute bottom-1.5 left-0 -translate-x-1/2 rounded-full border px-2.5 py-1 text-xs font-semibold whitespace-nowrap shadow-md transition-colors group-focus-visible:ring-3 group-focus-visible:ring-ring";
const PIN_IDLE = "border-border bg-card text-foreground hover:border-primary";
const PIN_ACTIVE = "border-primary bg-primary text-primary-foreground";

/**
 * Nhãn giá đặt ngay trên toạ độ: khung icon 0×0, nhãn tự canh giữa phía trên điểm.
 * Khung 0×0 nên viền focus bàn phím phải vẽ trên nhãn (`group-focus-visible`), không trên khung.
 */
function priceIcon(price: number, active: boolean) {
  return L.divIcon({
    className: "group outline-none",
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    html: `<span class="${cn(PIN_BASE, active ? PIN_ACTIVE : PIN_IDLE)}">${formatVnd(price)}</span>`,
  });
}

/**
 * Bản đồ nhãn giá. Chỉ chạy trên trình duyệt (Leaflet cần `window`): nạp qua `next/dynamic`
 * với `ssr: false` ở component cha.
 */
export function ListingMap({
  listings,
  mode,
  activeId,
  onSelect,
  className,
}: {
  listings: Listing[];
  mode: BookingMode;
  activeId: string | null;
  onSelect: (id: string) => void;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef(new Map<string, L.Marker>());
  // Giữ hàm mới nhất mà không phải gắn lại sự kiện cho mọi nhãn mỗi lần render
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const markers = markersRef.current;
    const map = L.map(container).setView(MAP_DEFAULT_VIEW.center, MAP_DEFAULT_VIEW.zoom);
    L.tileLayer(MAP_TILE_URL, {
      attribution: MAP_ATTRIBUTION,
      maxZoom: 19,
    }).addTo(map);
    mapRef.current = map;
    // Cửa sổ mở có hiệu ứng và cột bộ lọc ẩn/hiện được → báo Leaflet đo lại kích thước
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container);
    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      markers.clear();
    };
  }, []);

  // Đặt lại nhãn và khung nhìn khi danh sách (đã lọc) hoặc hình thức đặt thay đổi
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const markers = markersRef.current;
    markers.forEach((marker) => marker.remove());
    markers.clear();

    for (const listing of listings) {
      const marker = L.marker(listing.position, {
        icon: priceIcon(listingPrice(listing, mode), false),
        title: listing.name,
        keyboard: true,
      })
        .on("click", () => onSelectRef.current(listing.id))
        .addTo(map);
      // Nhãn là nút bấm được bằng bàn phím: đặt tên đầy đủ cho trình đọc màn hình
      marker
        .getElement()
        ?.setAttribute("aria-label", `${listing.name}, ${formatVnd(listingPrice(listing, mode))}`);
      markers.set(listing.id, marker);
    }

    if (listings.length > 0) {
      map.fitBounds(L.latLngBounds(listings.map((listing) => listing.position)), {
        padding: [56, 56],
        maxZoom: 15,
      });
    } else {
      map.setView(MAP_DEFAULT_VIEW.center, MAP_DEFAULT_VIEW.zoom);
    }
  }, [listings, mode]);

  // Làm nổi nhãn của chỗ ở đang chọn / đang rê chuột trong danh sách
  useEffect(() => {
    for (const listing of listings) {
      const marker = markersRef.current.get(listing.id);
      if (!marker) continue;
      const active = listing.id === activeId;
      marker.setIcon(priceIcon(listingPrice(listing, mode), active));
      marker.setZIndexOffset(active ? 1000 : 0);
    }
  }, [activeId, listings, mode]);

  return <div ref={containerRef} className={cn("isolate size-full font-sans", className)} />;
}
