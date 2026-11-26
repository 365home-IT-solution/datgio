import type { Metadata } from "next";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { CourtCleaningToggle } from "@/features/admin/components/court-cleaning-actions";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { formatDateTime } from "@/features/admin/format";
import type { CourtCleaningUnit } from "@/types/admin";

export const metadata: Metadata = { title: "Dọn sân" };

const STATUSES = [
  { value: "dirty", label: "Cần dọn" },
  { value: "all", label: "Tất cả sân" },
] as const;

const COLS = "md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.2fr)_8rem]";

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * Vệ sinh và dọn sân (như `RoomHousekeeping` của 365sport): sân chơi tự được đánh dấu cần dọn khi đơn trả sân; nhân
 * viên bấm "Đã dọn" sau khi dọn xong, hoặc tự đánh dấu một sân cần dọn.
 */
export default async function CourtCleaningPage({
  searchParams,
}: PageProps<"/admin/court-cleaning">) {
  const params = await searchParams;
  const status = STATUSES.find((item) => item.value === one(params.status))?.value ?? "dirty";

  const list = await loadAdmin((api, token) => api.courtCleaningList(token, { status }));

  const href = (value: string) =>
    value === "dirty" ? routes.adminCourtCleaning : `${routes.adminCourtCleaning}?status=${value}`;

  return (
    <>
      <section className="rounded-3xl bg-background p-5">
        <h1 className="text-xl font-semibold">Dọn sân</h1>
        <p className="text-sm text-muted-foreground">
          Sân chơi tự được đánh dấu cần dọn khi đơn trả sân. Dọn xong thì bấm &quot;Đã dọn&quot;.
          Hiện có <strong className="text-foreground tabular-nums">{list.dirty}</strong> sân cần
          dọn.
        </p>
      </section>

      <ListCard
        label="Danh sách sân cần dọn"
        toolbar={
          <FilterPill
            label="Hiển thị"
            options={STATUSES.map((item) => ({
              label: item.label,
              href: href(item.value),
              active: item.value === status,
            }))}
          />
        }
      >
        <TableHead
          cols={COLS}
          labels={["Sân chơi", "Cơ sở", "Trạng thái", "Lần dọn gần nhất", "Thao tác"]}
        />
        {list.items.length === 0 ? (
          <EmptyRows>
            {status === "dirty" ? "Không có sân nào cần dọn." : "Chưa có sân chơi nào."}
          </EmptyRows>
        ) : (
          list.items.map((unit) => <CleaningRow key={unit.unitId} unit={unit} />)
        )}
      </ListCard>
    </>
  );
}

function CleaningRow({ unit }: { unit: CourtCleaningUnit }) {
  const dirty = unit.status === "dirty";
  return (
    <TableRow cols={COLS}>
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{unit.unitName}</span>
        <span className="block truncate text-xs text-muted-foreground md:hidden">
          {unit.courtName}
        </span>
      </span>
      <span className="hidden truncate text-sm md:block">{unit.courtName}</span>
      <span className="hidden md:block">
        <StatusPill tone={dirty ? "warn" : "good"}>{dirty ? "Cần dọn" : "Sạch"}</StatusPill>
        {dirty && unit.markedAt && (
          <span className="mt-1 block text-xs text-muted-foreground tabular-nums">
            từ {formatDateTime(unit.markedAt)}
          </span>
        )}
      </span>
      <span className="hidden text-sm text-muted-foreground tabular-nums md:block">
        {unit.cleanedAt ? formatDateTime(unit.cleanedAt) : "Chưa có"}
      </span>
      <CourtCleaningToggle unitId={unit.unitId} unitName={unit.unitName} dirty={dirty} />
    </TableRow>
  );
}
