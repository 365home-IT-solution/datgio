import { parsePopupSettings } from "@/features/site-content/popup-settings";
import { SitePopup } from "@/features/site-content/site-popup";
import { getPopups } from "@/services/backend/public-content";
import { getSiteConfig } from "@/services/backend/site-config";

/** Đọc popup và cài đặt hiển thị do admin cài rồi giao cho phần chạy ở trình duyệt; tắt hoặc không có ảnh thì không vẽ gì. */
export async function SitePopupLoader() {
  const [items, config] = await Promise.all([getPopups(), getSiteConfig()]);
  const settings = parsePopupSettings(config);
  if (items.length === 0 || !settings.enabled) return null;
  return <SitePopup items={items} settings={settings} />;
}
