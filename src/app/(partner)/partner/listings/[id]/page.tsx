import type { Metadata } from "next";
import { Suspense } from "react";
import { ListingEditorPage } from "@/features/partner/dashboard/listing-editor-page";

export const metadata: Metadata = { title: "Trình chỉnh sửa bài đăng" };

/** Nội dung chỉ có sau khi nạp dữ liệu trong trình duyệt (xem `partner/layout.tsx`). */
export const instant = false;

/** Bài đăng nằm trong trình duyệt của đối tác nên `id` chỉ biết lúc chạy → đọc trong `Suspense`. */
export default function Page(props: PageProps<"/partner/listings/[id]">) {
  return (
    <Suspense>
      <Editor params={props.params} />
    </Suspense>
  );
}

async function Editor({ params }: Pick<PageProps<"/partner/listings/[id]">, "params">) {
  const { id } = await params;
  return <ListingEditorPage listingId={decodeURIComponent(id)} />;
}
