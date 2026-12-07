"use client";

import { LocateFixed, MapPin, Navigation } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import type { CourtWithCategory } from "@/features/court/all-courts";
import { cn } from "@/lib/utils";

// Leaflet cần `window` → chỉ tải trên trình duyệt
const CourtMap = dynamic(
  () => import("@/features/court/components/court-map").then((module) => module.CourtMap),
  { ssr: false, loading: () => <div className="size-full animate-pulse bg-muted" /> },
);

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;

/** Khoảng cách đường chim bay (km) giữa hai toạ độ */
function distanceKm(a: { lat: number; lng: number }, lat: number, lng: number) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(lat * rad) * Math.sin(((lng - a.lng) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium whitespace-nowrap transition-colors",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "bg-card hover:border-primary/40 hover:bg-primary/5",
      )}
    >
      {children}
    </button>
  );
}

/**
 * Trang bản đồ sân (như /ban-do của 365sport): bản đồ nhãn giá, danh sách sân bên cạnh, lọc theo môn, "Gần tôi" xếp
 * theo khoảng cách từ vị trí khách và nút Chỉ đường mở Google Maps.
 */
export function CourtMapView({
  courts,
  categories,
}: {
  courts: CourtWithCategory[];
  categories: { slug: string; name: string }[];
}) {
  const [category, setCategory] = useState("");
  const [activeId, setActiveId] = useState<number | null>(null);
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState("");

  const shown = useMemo(() => {
    const list = courts.filter((court) => !category || court.categorySlug === category);
    if (!me) return list;
    const dist = (court: CourtWithCategory) =>
      court.latitude != null && court.longitude != null
        ? distanceKm(me, court.latitude, court.longitude)
        : Number.POSITIVE_INFINITY;
    return [...list].sort((a, b) => dist(a) - dist(b));
  }, [courts, category, me]);
  const mapped = useMemo(
    () =>
      shown.flatMap((court) =>
        court.latitude != null && court.longitude != null
          ? [
              {
                id: court.id,
                name: court.name,
                latitude: court.latitude,
                longitude: court.longitude,
                priceFrom: court.priceFrom,
              },
            ]
          : [],
      ),
    [shown],
  );

  const locate = () => {
    if (!navigator.geolocation) return setGeoError("Trình duyệt không hỗ trợ định vị.");
    setLocating(true);
    setGeoError("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setMe({ lat: position.coords.latitude, lng: position.coords.longitude });
        setLocating(false);
      },
      () => {
        setLocating(false);
        setGeoError("Không lấy được vị trí. Hãy cho phép truy cập vị trí của trình duyệt.");
      },
      { timeout: 8000 },
    );
  };

  return (
    <div className="mx-auto flex max-w-[1440px] flex-col gap-4 px-4 py-6 lg:h-[calc(100dvh-6rem)] lg:py-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-2 text-xl font-semibold sm:text-2xl">Bản đồ sân</h1>
        <div className="-mx-4 flex min-w-0 flex-1 [scrollbar-width:none] gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
          <Chip active={category === ""} onClick={() => setCategory("")}>
            Tất cả
          </Chip>
          {categories.map((item) => (
            <Chip
              key={item.slug}
              active={category === item.slug}
              onClick={() => setCategory(item.slug)}
            >
              {item.name}
            </Chip>
          ))}
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={locating}
          onClick={locate}
          className="rounded-full"
        >
          <LocateFixed aria-hidden />
          {me ? "Cập nhật vị trí" : "Gần tôi"}
        </Button>
      </div>
      {geoError && (
        <p role="alert" className="text-sm text-destructive">
          {geoError}
        </p>
      )}

      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[24rem_minmax(0,1fr)]">
        <div className="relative order-first h-80 overflow-hidden rounded-2xl border lg:order-last lg:h-auto">
          <CourtMap courts={mapped} activeId={activeId} onSelect={setActiveId} me={me} />
        </div>
        <ul className="flex min-h-0 flex-col gap-3 lg:overflow-y-auto lg:pr-1">
          {shown.length === 0 && <li className="text-muted-foreground">Chưa có sân phù hợp.</li>}
          {shown.map((court) => {
            const km =
              me && court.latitude != null && court.longitude != null
                ? distanceKm(me, court.latitude, court.longitude)
                : null;
            const hasPoint = court.latitude != null && court.longitude != null;
            return (
              <li
                key={court.id}
                onMouseEnter={() => setActiveId(court.id)}
                className={cn(
                  "rounded-2xl border bg-card p-4 transition-colors",
                  activeId === court.id && "border-primary ring-1 ring-primary",
                )}
              >
                <p className="text-xs font-medium text-primary">{court.categoryName}</p>
                <h2 className="font-semibold">
                  <Link href={routes.court(court.slug)} className="hover:underline">
                    {court.name}
                  </Link>
                </h2>
                <p className="mt-1 flex gap-1.5 text-sm text-muted-foreground">
                  <MapPin aria-hidden className="mt-0.5 size-4 shrink-0" />
                  {[court.address, court.wardName, court.provinceName].filter(Boolean).join(", ")}
                </p>
                <p className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>
                    {court.priceFrom !== null ? (
                      <strong>Từ {money(court.priceFrom)}</strong>
                    ) : (
                      "Chưa có giá"
                    )}
                    {km !== null && (
                      <span className="text-muted-foreground"> · {km.toFixed(1)} km</span>
                    )}
                  </span>
                  <span className="flex gap-2">
                    {hasPoint && (
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${court.latitude},${court.longitude}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium hover:bg-muted"
                      >
                        <Navigation aria-hidden className="size-3.5" />
                        Chỉ đường
                      </a>
                    )}
                    <Link
                      href={routes.court(court.slug)}
                      className="inline-flex items-center rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
                    >
                      Đặt sân
                    </Link>
                  </span>
                </p>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
