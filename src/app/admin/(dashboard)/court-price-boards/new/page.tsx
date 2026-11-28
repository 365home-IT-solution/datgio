import type { Metadata } from "next";
import { loadAdmin } from "@/features/admin/admin-api";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { PriceBoardForm } from "@/features/admin/components/price-board-form";
import { loadBoardFormData } from "@/features/admin/price-board-data";

export const metadata: Metadata = { title: "Thêm bảng giá nâng cao" };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Tạo bảng giá nâng cao, tuỳ chọn điền sẵn từ một mẫu có sẵn (`?preset=weekend`), mặc định tắt */
export default async function NewPriceBoardPage({
  searchParams,
}: PageProps<"/admin/court-price-boards/new">) {
  const params = await searchParams;
  const code = one(params.preset);
  const [{ partners, courts, timeSlots }, presets] = await Promise.all([
    loadBoardFormData(),
    loadAdmin((api, token) => api.priceBoardPresets(token)),
  ]);
  const preset = presets.find((item) => item.code === code) ?? null;

  return (
    <>
      <AdminPageHeader
        title={preset ? `Mẫu ${preset.name}` : "Thêm bảng giá nâng cao"}
        description={
          preset
            ? `${preset.description} Bảng tạo từ mẫu mặc định tắt, kiểm tra rồi bật.`
            : "Điều chỉnh giá theo khoảng ngày, thứ và độ ưu tiên cho sân chơi, chi nhánh hoặc đối tác."
        }
      />
      <PriceBoardForm
        board={null}
        preset={preset}
        partners={partners}
        courts={courts}
        timeSlots={timeSlots}
      />
    </>
  );
}
