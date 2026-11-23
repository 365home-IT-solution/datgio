import { PillButton } from "@/components/form/pill-button";
import { cn } from "@/lib/utils";

export type FormStepState = "active" | "done" | "upcoming";

/** Thẻ nổi kiểu Airbnb (bước đang làm, khối nội dung chính): bo 24px, đổ bóng nhẹ */
export const RAISED_CARD =
  "rounded-3xl shadow-[0_0_0_1px_rgb(0_0_0/0.02),0_2px_6px_rgb(0_0_0/0.04),0_6px_20px_rgb(0_0_0/0.1)]";

/**
 * Một bước của form nhiều bước kiểu Airbnb, đặt trong `<ol>`:
 * - Đang làm (`active`): bo 24px, đổ bóng, mở nội dung.
 * - Đã xong (`done`): tóm tắt một dòng + nút "Thay đổi" (`onEdit`).
 * - Chưa tới (`upcoming`): chỉ tiêu đề, viền mảnh.
 */
export function FormStep({
  index,
  total,
  title,
  state,
  summary,
  onEdit,
  children,
}: {
  /** Số thứ tự hiện trước tiêu đề, bắt đầu từ 1 */
  index: number;
  total: number;
  title: string;
  state: FormStepState;
  /** Dòng tóm tắt khi bước đã xong, vd "Nguyễn Văn A · 0912 345 678" */
  summary?: string;
  onEdit?: () => void;
  children: React.ReactNode;
}) {
  const active = state === "active";
  return (
    <li
      aria-current={active ? "step" : undefined}
      className={cn("p-6", active ? RAISED_CARD : "rounded-[20px] border")}
    >
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">
            {index}. {title}
          </h2>
          {state === "done" && summary && (
            <p className="mt-0.5 truncate text-sm text-muted-foreground">{summary}</p>
          )}
          <span className="sr-only">
            Bước {index}/{total}
            {state === "done" && ", đã xong"}
          </span>
        </div>
        {state === "done" && onEdit && <PillButton onClick={onEdit}>Thay đổi</PillButton>}
      </div>
      {active && <div className="mt-5">{children}</div>}
    </li>
  );
}
