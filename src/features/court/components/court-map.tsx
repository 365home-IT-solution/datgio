"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useRef } from "react";
import { MAP_ATTRIBUTION, MAP_DEFAULT_VIEW, MAP_TILE_URL } from "@/constants/map";
import { VN_ARCHIPELAGOS, VN_BOUNDS, VN_ISLANDS } from "@/constants/vn-islands";

export type MapCourt = {
  id: number;
  slug: string;
  name: string;
  address: string;
  imageUrl: string | null;
  latitude: number;
  longitude: number;
  priceFrom: number | null;
  /** Màu nhãn giá theo môn */
  color: string;
};

const price = (court: MapCourt) =>
  court.priceFrom === null
    ? court.name
    : `Từ ${new Intl.NumberFormat("vi-VN").format(court.priceFrom)}đ`;

const esc = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Nhãn giá có chấm màu theo môn (như 365sport): nền trắng, đậm lên khi đang chọn hoặc rê chuột */
function pillIcon(court: MapCourt, active: boolean) {
  return L.divIcon({
    className: `map-price-icon${active ? " is-active" : ""}`,
    html: `<div class="map-price-pill" style="--pill:${court.color}"><i></i>${esc(price(court))}</div>`,
    iconSize: [0, 0],
  });
}

function cardHtml(court: MapCourt, href: string) {
  const image = court.imageUrl
    ? `<img src="${esc(court.imageUrl)}" alt="" style="width:100%;height:110px;object-fit:cover;display:block">`
    : `<div style="height:60px;background:#f3f4f6"></div>`;
  return `<div style="width:220px">${image}<div style="padding:8px 10px 10px">
    <div style="font-weight:700;font-size:13px;color:#111827;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(court.name)}</div>
    <div style="font-size:12px;color:#6b7280;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(court.address)}</div>
    ${court.priceFrom !== null ? `<div style="font-weight:800;font-size:14px;color:var(--primary);margin-top:4px">${esc(price(court))} <span style="font-weight:500;font-size:11px;color:#6b7280">/ giờ</span></div>` : ""}
    <a href="${esc(href)}" style="display:block;margin-top:8px;text-align:center;background:var(--primary);color:#fff;border-radius:8px;padding:6px 0;font-size:12px;font-weight:700">Xem sân →</a>
  </div></div>`;
}

/**
 * Bản đồ sân như trang bản đồ của 365sport: nền CARTO Voyager (có khoá) hoặc Esri, nhãn giá chấm màu theo môn, thẻ nhỏ
 * (ảnh, tên, giá, Xem sân) khi rê chuột, nút phóng to thu nhỏ góc dưới phải, nút đổi vệ tinh, vị trí khách và tuyến đường.
 */
export function CourtMap({
  courts,
  selectedId,
  hoverId,
  onSelect,
  onHover,
  me,
  route,
  tileKey,
  satellite,
  padLeft,
  courtHref,
  showAllToken,
}: {
  courts: MapCourt[];
  selectedId: number | null;
  hoverId: number | null;
  onSelect: (id: number) => void;
  onHover: (id: number | null) => void;
  me: { lat: number; lng: number } | null;
  /** [lat, lng] */
  route: [number, number][] | null;
  tileKey: string | null;
  satellite: boolean;
  /** Bề rộng ngăn trái che bản đồ (px) để dồn nhãn đang chọn ra giữa phần còn thấy */
  padLeft: number;
  courtHref: (slug: string) => string;
  /** Tăng lên mỗi lần khách bấm "Toàn Việt Nam" để đưa bản đồ về khung nhìn gồm cả Hoàng Sa, Trường Sa */
  showAllToken: number;
}) {
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef(new Map<number, L.Marker>());
  const baseRef = useRef<{ street: L.TileLayer; sat: L.TileLayer } | null>(null);
  const meRef = useRef<L.CircleMarker | null>(null);
  const routeRef = useRef<L.Polyline | null>(null);
  const popupRef = useRef<L.Popup | null>(null);
  const handlers = useRef({ onSelect, onHover });
  useEffect(() => {
    handlers.current = { onSelect, onHover };
  });

  // Khởi tạo bản đồ một lần
  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    const markers = markersRef.current;
    const map = L.map(el, { zoomControl: false }).setView(
      MAP_DEFAULT_VIEW.center,
      MAP_DEFAULT_VIEW.zoom,
    );
    const street = L.tileLayer(
      tileKey
        ? `https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key=${encodeURIComponent(tileKey)}`
        : MAP_TILE_URL,
      {
        maxZoom: 19,
        attribution: tileKey ? "&copy; OpenStreetMap contributors &copy; CARTO" : MAP_ATTRIBUTION,
      },
    );
    const sat = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      { maxZoom: 19, attribution: "Tiles &copy; Esri" },
    );
    street.addTo(map);
    L.control.zoom({ position: "bottomright" }).addTo(map);
    // Nhãn Hoàng Sa, Trường Sa của Việt Nam: tên hai quần đảo luôn hiện, các đảo chính hiện khi phóng to
    const label = (text: string, position: [number, number], className: string) =>
      L.marker(position, {
        icon: L.divIcon({
          className: "",
          html: `<span class="${className}">${text}</span>`,
          iconSize: [0, 0],
        }),
        interactive: false,
        keyboard: false,
      });
    for (const item of VN_ARCHIPELAGOS) label(item.name, item.position, "island-label").addTo(map);
    const islands = L.layerGroup(
      VN_ISLANDS.map((item) => label(item.name, item.position, "island-dot")),
    );
    const syncIslands = () => {
      if (map.getZoom() >= 7) islands.addTo(map);
      else islands.remove();
    };
    map.on("zoomend", syncIslands);
    syncIslands();
    baseRef.current = { street, sat };
    mapRef.current = map;
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(el);
    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      baseRef.current = null;
      meRef.current = null;
      routeRef.current = null;
      popupRef.current = null;
      markers.clear();
    };
  }, [tileKey]);

  // Nền đường phố hoặc vệ tinh
  useEffect(() => {
    const map = mapRef.current;
    const base = baseRef.current;
    if (!map || !base) return;
    if (satellite) {
      map.removeLayer(base.street);
      base.sat.addTo(map);
    } else {
      map.removeLayer(base.sat);
      base.street.addTo(map);
    }
  }, [satellite, tileKey]);

  // Đặt lại các nhãn giá khi danh sách sân đổi
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const markers = markersRef.current;
    markers.forEach((marker) => marker.remove());
    markers.clear();
    for (const court of courts) {
      const marker = L.marker([court.latitude, court.longitude], {
        icon: pillIcon(court, false),
        riseOnHover: true,
        keyboard: true,
        title: court.name,
      })
        .addTo(map)
        .on("click", () => handlers.current.onSelect(court.id))
        .on("mouseover", () => handlers.current.onHover(court.id))
        .on("mouseout", () => handlers.current.onHover(null));
      markers.set(court.id, marker);
    }
    if (courts.length > 0) {
      const bounds = L.latLngBounds(courts.map((c) => [c.latitude, c.longitude]));
      // Sân trải khắp cả nước thì khung nhìn gồm luôn Hoàng Sa, Trường Sa
      if (bounds.getNorth() - bounds.getSouth() > 8) bounds.extend(L.latLngBounds(VN_BOUNDS));
      map.fitBounds(bounds, {
        paddingTopLeft: [padLeft + 40, 70],
        paddingBottomRight: [40, 40],
        maxZoom: 14,
      });
    }
    // padLeft chỉ dùng cho lần dựng này; đổi bề rộng ngăn trái không dựng lại nhãn
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courts]);

  // Nhãn đậm lên khi đang chọn hoặc rê chuột; thẻ nhỏ hiện theo sân đang rê
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    for (const court of courts) {
      const marker = markersRef.current.get(court.id);
      if (!marker) continue;
      const active = court.id === selectedId || court.id === hoverId;
      marker.setIcon(pillIcon(court, active));
      marker.setZIndexOffset(active ? 1000 : 0);
    }
    popupRef.current?.remove();
    popupRef.current = null;
    const court = courts.find((item) => item.id === hoverId);
    if (court && court.id !== selectedId) {
      popupRef.current = L.popup({
        closeButton: false,
        autoPan: false,
        offset: [0, -14],
        className: "map-venue-card",
        minWidth: 220,
      })
        .setLatLng([court.latitude, court.longitude])
        .setContent(cardHtml(court, courtHref(court.slug)))
        .openOn(map);
    }
  }, [selectedId, hoverId, courts, courtHref]);

  // Chọn một sân: đưa nhãn ra giữa phần bản đồ còn thấy bên phải ngăn trái
  useEffect(() => {
    const map = mapRef.current;
    if (!map || showAllToken === 0) return;
    map.fitBounds(L.latLngBounds(VN_BOUNDS), {
      paddingTopLeft: [padLeft + 20, 20],
      paddingBottomRight: [20, 20],
    });
    // chỉ chạy khi khách bấm nút Toàn Việt Nam
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showAllToken]);

  useEffect(() => {
    const map = mapRef.current;
    const court = courts.find((item) => item.id === selectedId);
    if (!map || !court) return;
    map.stop();
    map.setView([court.latitude, court.longitude], Math.max(map.getZoom(), 15), { animate: true });
    if (padLeft > 0) map.panBy([-padLeft / 2, 0], { animate: false });
    // chỉ chạy khi đổi sân được chọn
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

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
      })
        .addTo(map)
        .bindPopup("Vị trí của bạn");
    }
  }, [me]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    routeRef.current?.remove();
    routeRef.current = null;
    if (route && route.length > 1) {
      routeRef.current = L.polyline(route, { color: "#2563eb", weight: 5, opacity: 0.85 }).addTo(
        map,
      );
      map.fitBounds(routeRef.current.getBounds(), {
        paddingTopLeft: [padLeft + 40, 60],
        paddingBottomRight: [40, 60],
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route]);

  return <div ref={elRef} className="relative z-0 size-full font-sans" />;
}
