"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useRef } from "react";
import { MAP_ATTRIBUTION, MAP_TILE_URL } from "@/constants/map";

/** Ghim tròn màu thương hiệu có biểu tượng ngôi nhà, đặt giữa toạ độ */
const PIN = L.divIcon({
  className: "",
  iconSize: [0, 0],
  iconAnchor: [0, 0],
  html: `<span class="absolute -translate-x-1/2 -translate-y-1/2 flex size-20 items-center justify-center rounded-full bg-primary/20"><span class="flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg"><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg></span></span>`,
});

/**
 * Bản đồ vị trí một chỗ ở. Chỉ chạy trên trình duyệt (Leaflet cần `window`): nạp qua
 * `next/dynamic` với `ssr: false` ở component cha.
 */
export function RoomMap({ position, label }: { position: [number, number]; label: string }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    // Không cuộn bản đồ bằng con lăn chuột để không "bắt" thao tác cuộn trang
    const map = L.map(container, { scrollWheelZoom: false }).setView(position, 15);
    L.tileLayer(MAP_TILE_URL, { attribution: MAP_ATTRIBUTION, maxZoom: 19 }).addTo(map);
    L.marker(position, { icon: PIN, title: label, keyboard: false }).addTo(map);
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container);
    return () => {
      observer.disconnect();
      map.remove();
    };
  }, [position, label]);

  return <div ref={containerRef} className="isolate size-full font-sans" />;
}
