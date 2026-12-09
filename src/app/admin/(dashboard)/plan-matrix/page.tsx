import type { Metadata } from "next";
import { Suspense } from "react";
import { loadAdmin } from "@/features/admin/admin-api";
import { PlanMatrixForm } from "@/features/admin/components/plan-matrix-form";

export const metadata: Metadata = { title: "Tính năng theo gói" };

async function Matrix() {
  const matrix = await loadAdmin((api, token) => api.planMatrix(token));
  return (
    <>
      <section className="rounded-3xl bg-background p-5">
        <h1 className="truncate text-xl font-semibold">Tính năng theo gói</h1>
        <p className="text-sm text-muted-foreground">
          Mỗi cột là một gói dịch vụ, mỗi hàng là một tính năng. Đối tác dùng gói nào thì chỉ được
          dùng các tính năng được tích ở gói đó và thêm tối đa số chi nhánh ghi bên dưới. Đối tác
          nền tảng và đối tác chưa có gói không bị giới hạn.
        </p>
      </section>
      <PlanMatrixForm
        key={JSON.stringify(matrix.plans)}
        features={matrix.features}
        plans={matrix.plans}
      />
    </>
  );
}

export default function PlanMatrixPage() {
  return (
    <Suspense>
      <Matrix />
    </Suspense>
  );
}
