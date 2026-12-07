"use client";

import Link from "next/link";
import { useState } from "react";
import { CourtCard } from "@/features/court/components/court-card";
import { routes } from "@/constants/routes";
import { cn } from "@/lib/utils";
import type { PublicCourt } from "@/services/backend/catalog";

export type VenueItem = PublicCourt & { categorySlug: string };

const ALL = "";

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

/** Lưới sân nổi bật có hai hàng chip lọc: khu vực (tỉnh thành có sân) và môn thể thao, lọc ngay không tải lại trang */
export function VenueGridFilter({
  courts,
  categories,
}: {
  courts: VenueItem[];
  categories: { slug: string; name: string }[];
}) {
  const [province, setProvince] = useState(ALL);
  const [category, setCategory] = useState(ALL);
  const provinces = [
    ...new Set(courts.flatMap((court) => (court.provinceName ? [court.provinceName] : []))),
  ];
  const shown = courts.filter(
    (court) =>
      (province === ALL || court.provinceName === province) &&
      (category === ALL || court.categorySlug === category),
  );

  return (
    <div>
      {provinces.length > 1 && (
        <div className="-mx-4 flex [scrollbar-width:none] gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
          <Chip active={province === ALL} onClick={() => setProvince(ALL)}>
            Tất cả khu vực
          </Chip>
          {provinces.map((name) => (
            <Chip key={name} active={province === name} onClick={() => setProvince(name)}>
              {name}
            </Chip>
          ))}
        </div>
      )}
      {categories.length > 1 && (
        <div className="-mx-4 mt-2 flex [scrollbar-width:none] gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
          <Chip active={category === ALL} onClick={() => setCategory(ALL)}>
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
      )}
      {shown.length === 0 ? (
        <p className="mt-6 text-muted-foreground">Chưa có sân phù hợp bộ lọc này.</p>
      ) : (
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {shown.map((court) => (
            <li key={court.id}>
              <CourtCard court={court} />
            </li>
          ))}
        </ul>
      )}
      <p className="mt-6 text-center">
        <Link href={routes.sports} className="text-sm font-medium underline underline-offset-4">
          Xem tất cả sân
        </Link>
      </p>
    </div>
  );
}
