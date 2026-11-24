import { Building2, ChevronRight, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  ListCard,
  StageStrip,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";

export const metadata: Metadata = { title: "Chi nhánh" };

const COLS = "md:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1.2fr)_6rem_9rem_1rem]";

/** Danh sách chi nhánh theo giao diện mẫu: hàng thẻ số liệu, bảng chi nhánh bấm để sửa */
export default async function BranchesPage({ searchParams }: PageProps<"/admin/branches">) {
  const params = await searchParams;
  const status = params.status === "active" || params.status === "paused" ? params.status : "";
  const all = await loadAdmin((api, token) => api.branches(token));
  const active = all.filter((branch) => branch.isActive).length;
  const rooms = all.reduce((sum, branch) => sum + branch.roomCount, 0);
  const branches = all.filter(
    (branch) => !status || (status === "active" ? branch.isActive : !branch.isActive),
  );
  const statusHref = (value: string) =>
    value ? `${routes.adminBranches}?status=${value}` : routes.adminBranches;

  return (
    <>
      <StageStrip
        tiles={[
          {
            label: "Tất cả chi nhánh",
            value: all.length,
            hint: `${rooms} phòng`,
            href: statusHref(""),
            active: status === "",
          },
          {
            label: "Đang hoạt động",
            value: active,
            hint: "Nhận khách",
            href: statusHref("active"),
            active: status === "active",
          },
          {
            label: "Tạm ngừng",
            value: all.length - active,
            hint: "Không nhận khách",
            href: statusHref("paused"),
            active: status === "paused",
          },
          {
            label: "Chưa có phòng",
            value: all.filter((branch) => branch.roomCount === 0).length,
            hint: "Cần thêm phòng",
          },
        ]}
      />

      <ListCard
        label="Danh sách chi nhánh"
        toolbar={
          <>
            <FilterPill
              label="Trạng thái"
              options={[
                { label: "Tất cả", href: statusHref(""), active: status === "" },
                { label: "Hoạt động", href: statusHref("active"), active: status === "active" },
                { label: "Tạm ngừng", href: statusHref("paused"), active: status === "paused" },
              ]}
            />
            <Button asChild className="ml-auto h-10 rounded-full px-5 text-sm">
              <Link prefetch={false} href={routes.adminBranchNew}>
                <Plus aria-hidden />
                Thêm chi nhánh
              </Link>
            </Button>
          </>
        }
      >
        <TableHead
          cols={COLS}
          labels={["Chi nhánh", "Quản lý", "Nhận / trả phòng", "Số phòng", "Trạng thái", ""]}
        />
        {branches.length === 0 ? (
          <EmptyRows>
            Chưa có chi nhánh nào. Chi nhánh là cơ sở chứa phòng: thêm chi nhánh trước rồi gán phòng
            vào.
          </EmptyRows>
        ) : (
          branches.map((branch) => (
            <TableRow key={branch.id} cols={COLS} href={routes.adminBranch(branch.id)}>
              <span className="flex min-w-0 items-center gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted">
                  <Building2 aria-hidden className="size-5" strokeWidth={1.75} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{branch.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[branch.wardName, branch.provinceName].filter(Boolean).join(", ") ||
                      (branch.lodgingType ?? "Chưa có địa chỉ")}
                    <span className="md:hidden"> · {branch.roomCount} phòng</span>
                  </span>
                </span>
              </span>
              <span className="hidden truncate text-sm md:block">{branch.managerName ?? "—"}</span>
              <span className="hidden text-sm tabular-nums md:block">
                {branch.checkinTime ? `${branch.checkinTime} → ${branch.checkoutTime ?? "—"}` : "—"}
              </span>
              <span className="hidden text-sm tabular-nums md:block">{branch.roomCount}</span>
              <StatusPill tone={branch.isActive ? "good" : "neutral"}>
                {branch.isActive ? "Hoạt động" : "Tạm ngừng"}
              </StatusPill>
              <ChevronRight aria-hidden className="hidden size-4 text-muted-foreground md:block" />
            </TableRow>
          ))
        )}
      </ListCard>
    </>
  );
}
