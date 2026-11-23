import { StepHeading } from "@/features/partner/components/step-heading";

/** Khung một mục trong trình chỉnh sửa bài đăng (tiêu đề + nội dung). */
export function EditorSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 py-6 sm:py-10">
      <StepHeading title={title} description={description} />
      {children}
    </div>
  );
}
