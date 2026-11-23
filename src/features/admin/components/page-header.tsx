/**
 * Đầu trang admin kiểu Airbnb: tiêu đề lớn, mô tả xám bên dưới, nút thao tác bên phải
 * (xuống dòng dưới tiêu đề trên điện thoại).
 */
export function AdminPageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-[26px] leading-tight font-semibold tracking-tight sm:text-[32px]">
          {title}
        </h1>
        {description && (
          <p className="mt-2 max-w-3xl text-base text-pretty text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
