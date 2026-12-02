import type { Metadata } from "next";
import { loadAdmin } from "@/features/admin/admin-api";
import {
  EmptyRows,
  Initial,
  ListCard,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { StaffRolesDialog } from "@/features/admin/components/staff-roles-dialog";

export const metadata: Metadata = { title: "Nhân viên" };

const COLS = "md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.2fr)_10rem]";

/** Nhân viên (tài khoản không thuộc đối tác) và vai trò của từng người; gán vai trò để cấp quyền theo mô-đun */
export default async function StaffUsersPage() {
  const [users, roles] = await loadAdmin((api, token) =>
    Promise.all([api.staffUsers(token), api.roles(token)]),
  );
  return (
    <>
      <section className="rounded-3xl bg-background p-5">
        <h1 className="text-xl font-semibold">Nhân viên</h1>
        <p className="text-sm text-muted-foreground">
          Gán vai trò để nhân viên vào được đúng các mục họ cần.
        </p>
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
                </span>
              </span>
              <span className="hidden min-w-0 truncate text-sm md:block">
                {user.email ?? user.phone}
              </span>
              <span className="hidden min-w-0 truncate text-sm md:block">
                {user.roles.length > 0 ? user.roles.join(", ") : "Chưa có"}
              </span>
              <span className="flex justify-end">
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
