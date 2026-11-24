import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { BranchForm } from "@/features/admin/components/branch-form";
import { AdminPageHeader } from "@/features/admin/components/page-header";

export const metadata: Metadata = { title: "Sửa chi nhánh" };

export default async function EditBranchPage({ params }: PageProps<"/admin/branches/[id]">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const branch = await loadAdmin((api, token) => api.branch(token, id));

  return (
    <>
      <AdminPageHeader
        title={branch.name}
        description={`${branch.isActive ? "Đang hoạt động" : "Tạm ngừng"} · ${branch.roomCount} phòng`}
        actions={
          branch.roomCount > 0 && (
            <Link
              prefetch={false}
              href={`${routes.adminRooms}?branch=${branch.id}`}
              className="inline-flex items-center gap-1 text-sm font-semibold underline underline-offset-4"
            >
              Xem phòng của chi nhánh
              <ChevronRight aria-hidden className="size-4" />
            </Link>
          )
        }
      />
      <BranchForm branch={branch} />
    </>
  );
}
