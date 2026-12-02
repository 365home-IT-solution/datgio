import type { Metadata } from "next";
import { loadAdmin } from "@/features/admin/admin-api";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { RoleDelete, RoleDialog } from "@/features/admin/components/role-dialog";

export const metadata: Metadata = { title: "Vai trò và quyền" };

const COLS = "md:grid-cols-[minmax(0,1fr)_8rem_8rem_14rem]";

/**
 * Vai trò và quyền theo mô-đun (như Shield của 365sport). Vai trò toàn quyền (cấu hình ADMIN_ROLES ở máy chủ) vào được
 * mọi mô-đun; vai trò tuỳ chỉnh chỉ dùng được các quyền đã tick.
 */
export default async function RolesPage() {
  const [roles, catalog] = await loadAdmin((api, token) =>
    Promise.all([api.roles(token), api.permissionCatalog(token)]),
  );
  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Vai trò và quyền</h1>
          <p className="text-sm text-muted-foreground">
            Tạo vai trò cho lễ tân, kế toán... rồi gán cho nhân viên ở mục Nhân viên.
          </p>
        </div>
        <RoleDialog role={null} catalog={catalog} />
      </section>

      <ListCard label="Vai trò">
        <TableHead cols={COLS} labels={["Vai trò", "Quyền", "Nhân viên", ""]} />
        {roles.length === 0 ? (
          <EmptyRows>Chưa có vai trò nào.</EmptyRows>
        ) : (
          roles.map((role) => (
            <TableRow key={role.id} cols={COLS}>
              <span className="min-w-0 truncate text-sm font-medium">{role.name}</span>
              <span className="hidden md:block">
                {role.full ? (
                  <StatusPill tone="dark">Toàn quyền</StatusPill>
                ) : (
                  <span className="text-sm">{role.permissions.length} quyền</span>
                )}
              </span>
              <span className="hidden text-sm md:block">{role.users}</span>
              <span className="flex items-center justify-end gap-2">
                {!role.full && (
                  <RoleDialog
                    key={`${role.id}-${role.permissions.join(",")}`}
                    role={role}
                    catalog={catalog}
                  />
                )}
                {!role.full && <RoleDelete role={role} />}
              </span>
            </TableRow>
          ))
        )}
      </ListCard>
    </>
  );
}
