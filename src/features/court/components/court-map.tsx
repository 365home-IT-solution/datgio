"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useRef } from "react";
import { MAP_ATTRIBUTION, MAP_DEFAULT_VIEW, MAP_TILE_URL } from "@/constants/map";
import { cn } from "@/lib/utils";

export type MapCourt = {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  priceFrom: number | null;
};

const PIN_BASE =
  "absolute bottom-1.5 left-0 -translate-x-1/2 rounded-full border px-2.5 py-1 text-xs font-semibold whitespace-nowrap shadow-md transition-colors group-focus-visible:ring-3 group-focus-visible:ring-ring";
const PIN_IDLE = "border-border bg-card text-foreground hover:border-primary";
const PIN_ACTIVE = "border-primary bg-primary text-primary-foreground";

const shortPrice = (value: number | null) =>
  value === null ? "Sân" : `${Math.round(value / 1000)}k`;

function pinIcon(court: MapCourt, active: boolean) {
  return L.divIcon({
    className: "group outline-none",
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    html: `<span class="${cn(PIN_BASE, active ? PIN_ACTIVE : PIN_IDLE)}">${shortPrice(court.priceFrom)}</span>`,
  });
}

/** Bản đồ nhãn giá của các sân; chọn nhãn thì báo ra ngoài, vị trí khách (nếu có) hiện thành chấm xanh */
export function CourtMap({
  courts,
  activeId,
  onSelect,
  me,
  className,
}: {
  courts: MapCourt[];
  activeId: number | null;
  onSelect: (id: number) => void;
  me: { lat: number; lng: number } | null;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef(new Map<number, L.Marker>());
  const meRef = useRef<L.CircleMarker | null>(null);
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const markers = markersRef.current;
    const map = L.map(container).setView(MAP_DEFAULT_VIEW.center, MAP_DEFAULT_VIEW.zoom);
    L.tileLayer(MAP_TILE_URL, { attribution: MAP_ATTRIBUTION, maxZoom: 19 }).addTo(map);
    mapRef.current = map;
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container);
    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      meRef.current = null;
      markers.clear();
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const markers = markersRef.current;
    markers.forEach((marker) => marker.remove());
    markers.clear();
    for (const court of courts) {
      const marker = L.marker([court.latitude, court.longitude], {
        icon: pinIcon(court, false),
        title: court.name,
        keyboard: true,
      })
        .on("click", () => onSelectRef.current(court.id))
        .addTo(map);
      marker
        .getElement()
        ?.setAttribute("aria-label", `${court.name}, ${shortPrice(court.priceFrom)}`);
      markers.set(court.id, marker);
    }
    if (courts.length > 0) {
      map.fitBounds(L.latLngBounds(courts.map((court) => [court.latitude, court.longitude])), {
        padding: [56, 56],
        maxZoom: 15,
      });
    } else {
      map.setView(MAP_DEFAULT_VIEW.center, MAP_DEFAULT_VIEW.zoom);
    }
  }, [courts]);

  useEffect(() => {
    for (const court of courts) {
      const marker = markersRef.current.get(court.id);
      if (!marker) continue;
      const active = court.id === activeId;
      marker.setIcon(pinIcon(court, active));
      marker.setZIndexOffset(active ? 1000 : 0);
    }
    const active = courts.find((court) => court.id === activeId);
    if (active) mapRef.current?.panTo([active.latitude, active.longitude]);
  }, [activeId, courts]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    meRef.current?.remove();
    meRef.current = null;
    if (me) {
      meRef.current = L.circleMarker([me.lat, me.lng], {
        radius: 8,
        color: "#ffffff",
        weight: 3,
        fillColor: "#2563eb",
        fillOpacity: 1,
      }).addTo(map);
    }
  }, [me]);

  return <div ref={containerRef} className={cn("isolate size-full font-sans", className)} />;
}
