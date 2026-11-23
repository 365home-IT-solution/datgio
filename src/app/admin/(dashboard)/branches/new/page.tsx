import type { Metadata } from "next";
import { adminToken } from "@/features/admin/admin-api";
import { BranchForm } from "@/features/admin/components/branch-form";
import { AdminPageHeader } from "@/features/admin/components/page-header";

export const metadata: Metadata = { title: "Thêm chi nhánh" };

export default async function NewBranchPage() {
  await adminToken();
  return (
    <>
      <AdminPageHeader title="Thêm chi nhánh" />
      <BranchForm branch={null} />
    </>
  );
}
