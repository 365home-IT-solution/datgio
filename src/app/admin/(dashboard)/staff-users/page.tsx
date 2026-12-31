import type { Metadata } from "next";
import { loadAdmin } from "@/features/admin/admin-api";
import {
  EmptyRows,
  Initial,
  ListCard,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { StaffScopeDialog } from "@/features/admin/components/staff-scope-dialog";
import { StaffAccountDialog } from "@/features/admin/components/staff-account-dialog";
import { StaffStatusButtons } from "@/features/admin/components/staff-status-buttons";
import { StaffRolesDialog } from "@/features/admin/components/staff-roles-dialog";

export const metadata: Metadata = { title: "Nhân viên" };

const COLS = "md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,40rem)]";

/** Nhân viên (tài khoản không thuộc đối tác) và vai trò của từng người; gán vai trò để cấp quyền theo mô-đun */
export default async function StaffUsersPage() {
  const [users, roles, courts] = await loadAdmin((api, token) =>
    Promise.all([
      api.staffUsers(token),
      api.roles(token),
      api.courts(token, { status: "active", limit: 100 }),
    ]),
  );
  const courtOptions = courts.items.map((court) => ({ id: court.id, name: court.name }));
  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold">Nhân viên</h1>
          <p className="text-sm text-muted-foreground">
            Tạo tài khoản nhân viên và gán vai trò để họ vào được đúng các mục cần dùng.
          </p>
        </div>
        <StaffAccountDialog user={null} roles={roles} />
      </section>

      <ListCard label="Nhân viên">
        <TableHead cols={COLS} labels={["Nhân viên", "Liên hệ", "Vai trò", ""]} />
        {users.length === 0 ? (
          <EmptyRows>Chưa có nhân viên nào.</EmptyRows>
        ) : (
          users.map((user) => (
            <TableRow key={user.id} cols={COLS}>
              <span className="flex min-w-0 items-center gap-3">
                <Initial name={user.fullName ?? user.email ?? "?"} />
                <span className="min-w-0 truncate text-sm font-medium">
                  {user.fullName ?? user.email}
                  {user.suspended && (
                    <span className="ml-2 text-xs font-normal text-destructive">Tạm ngưng</span>
                  )}
                </span>
              </span>
              <span className="hidden min-w-0 truncate text-sm md:block">
                {user.email ?? user.phone}
              </span>
              <span className="hidden min-w-0 truncate text-sm md:block">
                {user.roles.length > 0 ? user.roles.join(", ") : "Chưa có"}
              </span>
              {/* Điện thoại: các nút xuống hàng riêng để không ép mất cột tên */}
              <span className="col-span-full flex flex-wrap items-center justify-start gap-2 md:col-auto md:justify-end">
                <StaffAccountDialog
                  key={`${user.id}-${user.fullName}-${user.email}-${user.phone}`}
                  user={user}
                  roles={roles}
                />
                <StaffScopeDialog
                  key={`${user.id}-${user.courtCount}-${user.onlyOwnBookings}`}
                  user={user}
                  courts={courtOptions}
                />
                <StaffStatusButtons key={`${user.id}-${user.suspended}`} user={user} />
                <StaffRolesDialog
                  key={`${user.id}-${user.roles.join(",")}`}
                  user={user}
                  roles={roles}
                />
              </span>
            </TableRow>
          ))
        )}
      </ListCard>
    </>
  );
}
