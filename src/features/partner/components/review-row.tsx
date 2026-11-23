/** Một dòng thông tin (nhãn – nội dung) trên thẻ xem lại bài đăng; đặt trong `<dl>`. */
export function ReviewRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-b py-3 last:border-b-0 sm:flex-row sm:gap-4">
      <dt className="shrink-0 text-sm text-muted-foreground sm:w-36">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}
