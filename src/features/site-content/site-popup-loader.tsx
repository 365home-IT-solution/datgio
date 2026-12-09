import { SitePopup } from "@/features/site-content/site-popup";
import { getPopups } from "@/services/backend/public-content";

/** Đọc popup do admin cài rồi giao cho phần hiển thị phía trình duyệt; không có popup thì không vẽ gì. */
export async function SitePopupLoader() {
  const items = await getPopups();
  if (items.length === 0) return null;
  return <SitePopup items={items} />;
}
