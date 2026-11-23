"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { House } from "lucide-react";
import { useEffect, useRef } from "react";
import { MAP_ATTRIBUTION, MAP_DEFAULT_VIEW, MAP_TILE_URL } from "@/constants/map";
import { cn } from "@/lib/utils";

/** Bán kính vùng gần đúng (m) khi đối tác chưa muốn hiện vị trí chính xác. */
const APPROXIMATE_RADIUS = 500;

const HOUSE_SVG =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M12 3 2 11.5h3V21h5.5v-6h3v6H19v-9.5h3z"/></svg>';
const HOUSE_PIN = `<span class="flex size-11 -translate-x-1/2 -translate-y-full items-center justify-center rounded-full bg-foreground text-background shadow-lg">${HOUSE_SVG}</span>`;

/**
 * Bản đồ vị trí chỗ ở (Leaflet, chỉ chạy trên trình duyệt: nạp qua `next/dynamic` với `ssr: false`).
 *
 * - `pin`: ghim cố định giữa khung, đối tác kéo bản đồ để đặt lại vị trí → `onMove(tâm mới)`.
 * - `display`: xem trước khách thấy gì: ghim chính xác hoặc vòng tròn khu vực gần đúng.
 */
export function DraftLocationMap({
  mode,
  position,
  exact = true,
  onMove,
  className,
}: {
  mode: "pin" | "display";
  position: [number, number] | null;
  exact?: boolean;
  onMove?: (position: [number, number]) => void;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.Layer | null>(null);
  const onMoveRef = useRef(onMove);
  useEffect(() => {
    onMoveRef.current = onMove;
  });
  // Toạ độ ban đầu: chỉ dùng khi tạo bản đồ, các lần sau bản đồ tự giữ khung nhìn
  const initialRef = useRef(position);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const start = initialRef.current;
    // Nút phóng to ở góc phải: góc trái phía trên dành cho ô địa chỉ
    const map = L.map(container, { zoomControl: false }).setView(
      start ?? MAP_DEFAULT_VIEW.center,
      start ? (mode === "pin" ? 17 : 15) : MAP_DEFAULT_VIEW.zoom,
    );
    L.control
      .zoom({ position: "topright", zoomInTitle: "Phóng to", zoomOutTitle: "Thu nhỏ" })
      .addTo(map);
    L.tileLayer(MAP_TILE_URL, { attribution: MAP_ATTRIBUTION, maxZoom: 19 }).addTo(map);
    if (mode === "pin") {
      map.on("moveend", () => {
        const center = map.getCenter();
        onMoveRef.current?.([Number(center.lat.toFixed(6)), Number(center.lng.toFixed(6))]);
      });
    }
    mapRef.current = map;
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container);
    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, [mode]);

  // Chế độ xem trước: vẽ lại ghim / vòng tròn khi đổi tuỳ chọn hiển thị
  useEffect(() => {
    const map = mapRef.current;
    if (!map || mode !== "display" || !position) return;
    layerRef.current?.remove();
    layerRef.current = exact
      ? L.marker(position, {
          interactive: false,
          keyboard: false,
          icon: L.divIcon({ className: "", iconSize: [0, 0], html: HOUSE_PIN }),
        }).addTo(map)
      : L.circle(position, {
          radius: APPROXIMATE_RADIUS,
          color: "currentColor",
          weight: 2,
          fillOpacity: 0.15,
          className: "text-foreground",
        }).addTo(map);
    map.setView(position, exact ? 16 : 15);
  }, [mode, position, exact]);

  return (
    <div className={cn("relative isolate overflow-hidden rounded-3xl border", className)}>
      <div ref={containerRef} className="absolute inset-0 z-0" />
      {mode === "pin" && (
        // Ghim cố định ở tâm: mũi ghim chạm đúng điểm giữa bản đồ
        <div aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 z-[500]">
          <span className="flex size-11 -translate-x-1/2 -translate-y-full items-center justify-center rounded-full bg-foreground text-background shadow-lg">
            <House className="size-5" />
          </span>
        </div>
      )}
    </div>
  );
}
