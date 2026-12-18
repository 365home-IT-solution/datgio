"use client";

import { Layers, LocateFixed, MapPin, Search, Expand } from "lucide-react";
import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { DragScrollRow } from "@/components/site/drag-scroll-row";
import { routes } from "@/constants/routes";
import type { CourtWithCategory } from "@/features/court/all-courts";
import { CourtMapDetail } from "@/features/court/components/court-map-detail";
import type { MapCourt } from "@/features/court/components/court-map";
import {
  loadMapCourt,
  loadRoute,
  type MapCourtDetail,
  type RouteResult,
} from "@/features/court/map-actions";
import { fetchOsrmRoute } from "@/features/court/map-route";
import { cn } from "@/lib/utils";
import {
  FreeSlotFilter,
  type FreeSlotFilterState,
} from "@/features/court/components/free-slot-filter";

// Leaflet cần `window` → chỉ tải trên trình duyệt
const CourtMap = dynamic(
  () => import("@/features/court/components/court-map").then((module) => module.CourtMap),
  { ssr: false, loading: () => <div className="size-full animate-pulse bg-muted" /> },
);

/** Bề rộng ngăn trái trên màn hình lớn (px), như 365sport */
const PANEL = 560;
const DEFAULT_COLOR = "#0f766e";
/** Màu nhãn giá theo môn (khớp theo từ khoá trong tên môn) */
const SPORT_COLORS: [string, string][] = [
  ["pickleball", "#2563eb"],
  ["tennis", "#65a30d"],
  ["bàn", "#ea580c"],
  ["cầu lông", "#dc2626"],
  ["đá", "#15803d"],
  ["rổ", "#f97316"],
  ["chuyền", "#ca8a04"],
  ["bơi", "#0891b2"],
  ["golf", "#059669"],
  ["gym", "#7c3aed"],
];
const colorOf = (category: string) =>
  SPORT_COLORS.find(([keyword]) => category.toLowerCase().includes(keyword))?.[1] ?? DEFAULT_COLOR;

const money = (value: number) => `Từ ${new Intl.NumberFormat("vi-VN").format(value)}đ`;

function distanceKm(from: { lat: number; lng: number }, lat: number, lng: number) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((lat - from.lat) * rad) / 2) ** 2 +
    Math.cos(from.lat * rad) * Math.cos(lat * rad) * Math.sin(((lng - from.lng) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

const courtHref = (slug: string) => routes.court(slug);

/**
 * Trang bản đồ sân theo 365sport: bản đồ phủ cả khung, ngăn trái (tối đa 560px) là danh sách tìm kiếm hoặc chi tiết sân,
 * hàng chip tên chi nhánh phía trên, nhãn giá chấm màu theo môn, thẻ nhỏ khi rê chuột. Điện thoại: ngăn trái thành
 * tờ trượt phía dưới. Mọi hàng cuộn ngang không có thanh cuộn.
 */
export function CourtMapView({
  courts,
  tileKey,
  initialSearch = "",
  parts,
  freeFilter,
}: {
  courts: CourtWithCategory[];
  tileKey: string | null;
  /** Từ khoá có sẵn ở ô tìm kiếm (vd `?q=` của trang tìm sân `/s/`) */
  initialSearch?: string;
  /** Thành phần admin đang bật ở "Bố cục trang" (trang `/ban-do/`); không truyền thì hiện đủ */
  parts?: string[];
  /** Bật ô "Tìm sân còn trống" (trang tìm sân `/s/`); không truyền thì không hiện */
  freeFilter?: FreeSlotFilterState;
}) {
  const shows = (part: string) => !parts || parts.includes(part);
  const [search, setSearch] = useState(initialSearch);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [hoverId, setHoverId] = useState<number | null>(null);
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState("");
  const [maxKm, setMaxKm] = useState(20);
  const [satellite, setSatellite] = useState(false);
  const [showAll, setShowAll] = useState(0);
  const [panelOpen, setPanelOpen] = useState(true);
  const [detail, setDetail] = useState<{
    id: number;
    loading: boolean;
    error: string | null;
    data: MapCourtDetail | null;
  } | null>(null);
  const [route, setRoute] = useState<{
    id: number;
    loading: boolean;
    error: string | null;
    result: RouteResult | null;
  } | null>(null);

  const mapped = useMemo(
    () =>
      courts.flatMap((court) =>
        court.latitude != null && court.longitude != null
          ? [
              {
                id: court.id,
                slug: court.slug,
                name: court.name,
                address: [court.address, court.wardName, court.provinceName]
                  .filter(Boolean)
                  .join(", "),
                imageUrl: court.coverUrl,
                latitude: court.latitude,
                longitude: court.longitude,
                priceFrom: court.priceFrom,
                color: colorOf(court.categoryName),
              } satisfies MapCourt,
            ]
          : [],
      ),
    [courts],
  );
  const km = (court: CourtWithCategory) =>
    me && court.latitude != null && court.longitude != null
      ? distanceKm(me, court.latitude, court.longitude)
      : null;
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = courts.filter(
      (court) =>
        !q ||
        court.name.toLowerCase().includes(q) ||
        (court.address ?? "").toLowerCase().includes(q),
    );
    if (me) {
      const dist = (court: CourtWithCategory) =>
        court.latitude != null && court.longitude != null
          ? distanceKm(me, court.latitude, court.longitude)
          : Number.POSITIVE_INFINITY;
      list = list
        .filter((court) => maxKm >= 20 || dist(court) <= maxKm)
        .sort((a, b) => dist(a) - dist(b));
    } else {
      // Như 365sport: sân đang có khuyến mãi lên trước (sắp xếp ổn định nên giữ nguyên thứ tự còn lại)
      list = [...list].sort(
        (a, b) => Number(b.hasPromotion ?? false) - Number(a.hasPromotion ?? false),
      );
    }
    return list;
  }, [courts, search, me, maxKm]);

  const selected = courts.find((court) => court.id === selectedId) ?? null;

  const select = (court: CourtWithCategory) => {
    setSelectedId(court.id);
    setPanelOpen(true);
    setRoute(null);
    setDetail({ id: court.id, loading: true, error: null, data: null });
    void loadMapCourt(court.slug).then((result) =>
      setDetail((current) =>
        current?.id !== court.id
          ? current
          : result.ok
            ? { id: court.id, loading: false, error: null, data: result.data }
            : { id: court.id, loading: false, error: result.message, data: null },
      ),
    );
  };
  const close = () => {
    setSelectedId(null);
    setDetail(null);
    setRoute(null);
  };

  const locate = (then?: (position: { lat: number; lng: number }) => void) => {
    if (!navigator.geolocation) return setGeoError("Trình duyệt không hỗ trợ định vị.");
    setLocating(true);
    setGeoError("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const point = { lat: position.coords.latitude, lng: position.coords.longitude };
        setMe(point);
        setLocating(false);
        then?.(point);
      },
      () => {
        setLocating(false);
        setGeoError("Không lấy được vị trí. Hãy cho phép truy cập vị trí của trình duyệt.");
        setRoute((current) => current && { ...current, loading: false });
      },
      { timeout: 8000 },
    );
  };

  const directions = () => {
    if (!selected || selected.latitude == null || selected.longitude == null) return;
    const id = selected.id;
    const to = { lat: selected.latitude, lng: selected.longitude };
    setRoute({ id, loading: true, error: null, result: null });
    const draw = async (from: { lat: number; lng: number }) => {
      const result = await loadRoute({
        fromLat: from.lat,
        fromLng: from.lng,
        toLat: to.lat,
        toLng: to.lng,
      }).catch(() => null);
      const data = result?.ok ? result.data : await fetchOsrmRoute(from, to);
      setRoute((current) =>
        current?.id !== id
          ? current
          : data
            ? { id, loading: false, error: null, result: data }
            : { id, loading: false, error: "Không tìm được đường đi tới sân này.", result: null },
      );
    };
    if (me) void draw(me);
    else locate((point) => void draw(point));
  };

  const routeLine: [number, number][] | null =
    route && route.id === selectedId && route.result
      ? route.result.coordinates.map(([lng, lat]) => [lat, lng])
      : null;

  return (
    <div className="relative h-[calc(100dvh-9rem)] min-h-[34rem] w-full overflow-hidden lg:h-[calc(100dvh-8.5rem)]">
      {!selected && shows("branch_chips") && (
        <div
          className="absolute top-0 right-0 left-0 z-[500] px-3 py-2"
          style={{
            background: "linear-gradient(to bottom, rgba(255,255,255,.95), rgba(255,255,255,0))",
          }}
        >
          <DragScrollRow label="Chi nhánh" className="gap-2">
            {courts.map((court) => (
              <button
                key={court.id}
                type="button"
                onClick={() => select(court)}
                className="shrink-0 rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-gray-700 shadow-sm hover:border-primary hover:text-primary"
              >
                {court.name}
              </button>
            ))}
          </DragScrollRow>
        </div>
      )}

      {panelOpen && (
        <div
          className={cn(
            "absolute inset-x-0 bottom-0 z-[400] flex h-[48dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-gray-200 bg-white shadow-[0_-8px_30px_rgba(0,0,0,0.14)]",
            "lg:inset-y-0 lg:right-auto lg:left-0 lg:h-auto lg:rounded-none lg:border-t-0 lg:border-r lg:shadow-lg",
            !selected && shows("branch_chips") && "lg:pt-14",
          )}
          style={{ maxWidth: PANEL }}
        >
          <div className="relative flex h-6 shrink-0 items-center justify-center lg:hidden">
            <span className="h-1 w-10 rounded-full bg-gray-300" />
            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              aria-label="Thu gọn để xem bản đồ"
              className="absolute top-0.5 right-3 text-xs text-gray-400"
            >
              Thu gọn
            </button>
          </div>

          {selected ? (
            <CourtMapDetail
              key={selected.id}
              loading={detail?.id === selected.id && detail.loading}
              error={detail?.id === selected.id ? detail.error : null}
              data={detail?.id === selected.id ? detail.data : null}
              name={selected.name}
              categoryName={selected.categoryName}
              routeState={{
                loading: route?.id === selected.id && route.loading,
                error: route?.id === selected.id ? route.error : null,
                result: route?.id === selected.id ? route.result : null,
              }}
              hasMe={me !== null}
              onClose={close}
              onDirections={directions}
            />
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="border-b border-gray-100 p-3">
                <div className="flex items-center gap-2 rounded-full border border-gray-200 px-3 py-2">
                  <Search aria-hidden className="size-4 shrink-0 text-gray-400" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    type="text"
                    placeholder="Tìm kiếm sân quanh đây."
                    aria-label="Tìm kiếm sân"
                    className="w-full border-0 bg-transparent p-0 text-sm text-gray-800 placeholder-gray-400 focus:outline-none"
                  />
                </div>
                {shows("near_me") && (
                  <button
                    type="button"
                    disabled={locating}
                    onClick={() => locate()}
                    className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-primary disabled:opacity-60"
                  >
                    <LocateFixed aria-hidden className="size-3.5" />
                    {me ? "Cập nhật vị trí của tôi" : "Tìm sân gần đây"}
                  </button>
                )}
                {geoError && (
                  <p role="alert" className="mt-1 text-xs text-red-500">
                    {geoError}
                  </p>
                )}
                {freeFilter && <FreeSlotFilter {...freeFilter} />}
              </div>

              {me && shows("near_me") && (
                <div className="border-b border-gray-100 px-4 py-3">
                  <p className="mb-2 text-sm font-semibold text-gray-800">
                    Khoảng cách {maxKm >= 20 ? "(không giới hạn)" : `(${maxKm} km)`}
                  </p>
                  <input
                    type="range"
                    min={1}
                    max={20}
                    step={1}
                    value={maxKm}
                    onChange={(event) => setMaxKm(Number(event.target.value))}
                    aria-label="Khoảng cách tối đa (km)"
                    className="h-1.5 w-full cursor-pointer accent-primary"
                  />
                  <div className="mt-1 flex justify-between text-[11px] text-gray-400">
                    <span>1 km</span>
                    <span>20 km</span>
                  </div>
                </div>
              )}

              <ul className="flex-1 [scrollbar-width:none] overflow-y-auto [&::-webkit-scrollbar]:hidden">
                {filtered.map((court) => {
                  const distance = km(court);
                  return (
                    <li key={court.id}>
                      <button
                        type="button"
                        onClick={() => select(court)}
                        onMouseEnter={() => setHoverId(court.id)}
                        onMouseLeave={() => setHoverId(null)}
                        onFocus={() => setHoverId(court.id)}
                        onBlur={() => setHoverId(null)}
                        className="flex w-full items-start gap-3 border-b border-gray-50 px-4 py-3 text-left hover:bg-gray-50"
                      >
                        <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-gray-400" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-gray-900">
                            {court.name}
                          </span>
                          <span className="block text-xs text-gray-500">
                            {[court.address, court.wardName, court.provinceName]
                              .filter(Boolean)
                              .join(", ")}
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          {distance !== null && (
                            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-600">
                              {distance.toFixed(1)} km
                            </span>
                          )}
                          {court.hasPromotion && (
                            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                              Đang giảm giá
                            </span>
                          )}
                          {court.priceFrom !== null && (
                            <span className="text-[11px] font-bold text-primary">
                              {money(court.priceFrom)}
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
                {filtered.length === 0 && (
                  <li className="p-4 text-center text-sm text-gray-400">
                    Không tìm thấy sân phù hợp.
                  </li>
                )}
              </ul>
            </div>
          )}
        </div>
      )}

      {!panelOpen && (
        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          className="absolute bottom-4 left-1/2 z-[450] -translate-x-1/2 rounded-full bg-white px-5 py-2 text-sm font-semibold shadow-lg lg:hidden"
        >
          Xem danh sách sân
        </button>
      )}

      {shows("satellite") && (
        <button
          type="button"
          onClick={() => setSatellite((value) => !value)}
          aria-pressed={satellite}
          aria-label="Đổi lớp bản đồ"
          title={satellite ? "Bản đồ đường phố" : "Ảnh vệ tinh"}
          className="absolute top-3 right-3 z-[450] flex size-10 items-center justify-center rounded-lg bg-white text-gray-700 shadow-md hover:bg-gray-50"
        >
          <Layers aria-hidden className="size-5" />
        </button>
      )}
      {shows("overview") && (
        <button
          type="button"
          onClick={() => setShowAll((value) => value + 1)}
          aria-label="Xem toàn Việt Nam"
          title="Toàn Việt Nam, gồm Hoàng Sa và Trường Sa"
          className={cn(
            "absolute right-3 z-[450] flex size-10 items-center justify-center rounded-lg bg-white text-gray-700 shadow-md hover:bg-gray-50",
            shows("satellite") ? "top-[3.75rem]" : "top-3",
          )}
        >
          <Expand aria-hidden className="size-5" />
        </button>
      )}

      <CourtMap
        courts={mapped}
        selectedId={selectedId}
        hoverId={hoverId}
        onSelect={(id) => {
          const court = courts.find((item) => item.id === id);
          if (court) select(court);
        }}
        onHover={setHoverId}
        me={me}
        route={routeLine}
        tileKey={tileKey}
        satellite={satellite}
        padLeft={panelOpen ? PANEL : 0}
        courtHref={courtHref}
        showAllToken={showAll}
      />
    </div>
  );
}
