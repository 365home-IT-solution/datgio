import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  Initial,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { formatDateTime } from "@/features/admin/format";
import { loadSkills } from "@/features/player-skill/load";
import { GENERAL_SPORT } from "@/types/player-skill";

export const metadata: Metadata = { title: "Trình độ người chơi" };

const COLS = "md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_9rem_9rem]";
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Trình độ người chơi khách tự khai hoặc nhân viên xác nhận (như PlayerSkillLevelResource của 365sport) */
export default async function PlayerSkillsPage({
  searchParams,
}: PageProps<"/admin/player-skills">) {
  const params = await searchParams;
  const requested = one(params.requested) === "1" ? ("1" as const) : undefined;
  const sportType = one(params.sport) || undefined;
  const level = one(params.level) || undefined;
  const source =
    one(params.source) === "self" || one(params.source) === "staff"
      ? one(params.source)
      : undefined;
  const page = Number(one(params.page)) || 1;
  const result = await loadSkills((api, token) =>
    api.adminList(token, { requested, sportType, level, source, page }),
  );
  const pages = Math.max(1, Math.ceil(result.total / result.limit));
  const link = (next: {
    requested?: string;
    sport?: string;
    level?: string;
    source?: string;
    page?: number;
  }) => {
    const search = new URLSearchParams();
    const merged = { requested, sport: sportType, level, source, ...next };
    for (const [key, value] of Object.entries(merged)) {
      if (value !== undefined && value !== "" && key !== "page") search.set(key, String(value));
    }
    if (next.page && next.page > 1) search.set("page", String(next.page));
    const text = search.toString();
    return text ? `${routes.adminPlayerSkills}?${text}` : routes.adminPlayerSkills;
  };
  const sportName = (type: string) =>
    result.sports.find((item) => item.sportType === type)?.name ?? type;

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Trình độ người chơi</h1>
          <p className="text-sm text-muted-foreground">
            Khách tự khai trình độ theo môn; nhân viên đánh giá để xác nhận. {result.requestedCount}{" "}
            khách đang xin đánh giá lại.
          </p>
        </div>
        <Button
          asChild
          className="h-11 rounded-full bg-foreground px-5 text-sm text-background hover:bg-foreground/90"
        >
          <Link prefetch={false} href={routes.adminPlayerSkillNew}>
            <Plus aria-hidden />
            Đánh giá khách
          </Link>
        </Button>
      </section>

      <ListCard
        label="Danh sách trình độ"
        toolbar={
          <>
            <FilterPill
              label="Yêu cầu"
              options={[
                { label: "Tất cả", href: link({ requested: "" }), active: !requested },
                { label: "Xin đánh giá lại", href: link({ requested: "1" }), active: !!requested },
              ]}
            />
            <FilterPill
              label="Môn"
              options={[
                { label: "Tất cả", href: link({ sport: "" }), active: !sportType },
                ...result.sports.map((item) => ({
                  label: item.name,
                  href: link({ sport: item.sportType }),
                  active: sportType === item.sportType,
                })),
              ]}
            />
            <FilterPill
              label="Trình độ"
              options={[
                { label: "Tất cả", href: link({ level: "" }), active: !level },
                ...result.levels.map((item) => ({
                  label: item.label,
                  href: link({ level: item.value }),
                  active: level === item.value,
                })),
              ]}
            />
            <FilterPill
              label="Nguồn"
              options={[
                { label: "Tất cả", href: link({ source: "" }), active: !source },
                {
                  label: "Khách tự khai",
                  href: link({ source: "self" }),
                  active: source === "self",
                },
                {
                  label: "Đã xác nhận",
                  href: link({ source: "staff" }),
                  active: source === "staff",
                },
              ]}
            />
          </>
        }
      >
        <TableHead cols={COLS} labels={["Khách hàng", "Môn", "Trình độ", "Nguồn", "Cập nhật"]} />
        {result.items.length === 0 ? (
          <EmptyRows>Chưa có trình độ nào khớp bộ lọc.</EmptyRows>
        ) : (
          result.items.map((skill) => (
            <TableRow key={skill.id} cols={COLS} href={routes.adminPlayerSkill(skill.id)}>
              <span className="flex min-w-0 items-center gap-3">
                <Initial name={skill.customer?.fullName ?? skill.customer?.phone ?? "?"} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">
                    {skill.customer?.fullName ?? "Khách"}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {skill.customer?.phone ?? ""}
                  </span>
                </span>
              </span>
              <span className="hidden truncate text-sm md:block">
                {skill.sportType === GENERAL_SPORT ? "Trình độ chung" : sportName(skill.sportType)}
              </span>
              <span className="hidden truncate text-sm md:block">{skill.levelLabel}</span>
              <span>
                <StatusPill tone={skill.verified ? "good" : "neutral"}>
                  {skill.verified ? "Đã xác nhận" : "Tự khai"}
                </StatusPill>
                {skill.assessmentRequestedAt && (
                  <StatusPill tone="warn" className="ml-1">
                    Xin đánh giá
                  </StatusPill>
                )}
              </span>
              <span className="hidden text-xs text-muted-foreground md:block">
                {formatDateTime(skill.updatedAt)}
              </span>
            </TableRow>
          ))
        )}
      </ListCard>

      {pages > 1 && (
        <nav aria-label="Phân trang" className="flex items-center gap-3 px-2 text-sm">
          {result.page > 1 && (
            <Link prefetch={false} href={link({ page: result.page - 1 })} className="underline">
              Trang trước
            </Link>
          )}
          <span className="text-muted-foreground">
            Trang {result.page}/{pages}
          </span>
          {result.page < pages && (
            <Link prefetch={false} href={link({ page: result.page + 1 })} className="underline">
              Trang sau
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
