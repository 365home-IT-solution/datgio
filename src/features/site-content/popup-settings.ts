/** Cài đặt popup (Cài đặt > Thương hiệu > Popup trang chủ) đã chuẩn hoá, dùng cho cả server và client */
export type PopupSettings = {
  enabled: boolean;
  title: string | null;
  buttonText: string | null;
  buttonUrl: string | null;
  buttonTarget: "_self" | "_blank";
  mode: "auto" | "delay" | "scroll" | "exit";
  delaySeconds: number;
  scrollPercent: number;
  frequency: "session" | "day" | "always" | "once";
};

const pick = <T extends string>(
  value: string | null | undefined,
  allowed: readonly T[],
  fallback: T,
): T => (allowed.includes(value as T) ? (value as T) : fallback);

const int = (value: string | null | undefined, min: number, max: number, fallback: number) => {
  const number = Number(value);
  return Number.isInteger(number) && number >= min && number <= max ? number : fallback;
};

/** Đọc cấu hình công khai; khoá chưa nhập hoặc sai giá trị thì dùng mặc định (bật, mỗi phiên một lần, hiện sau ~1 giây) */
export function parsePopupSettings(config: Record<string, string | null>): PopupSettings {
  return {
    enabled: config.POPUP_ENABLED !== "off",
    title: config.POPUP_TITLE?.trim() || null,
    buttonText: config.POPUP_BUTTON_TEXT?.trim() || null,
    buttonUrl: config.POPUP_BUTTON_URL?.trim() || null,
    buttonTarget: pick(config.POPUP_BUTTON_TARGET, ["_self", "_blank"], "_self"),
    mode: pick(config.POPUP_DISPLAY_MODE, ["auto", "delay", "scroll", "exit"], "auto"),
    delaySeconds: int(config.POPUP_DELAY_SECONDS, 1, 300, 5),
    scrollPercent: int(config.POPUP_SCROLL_PERCENT, 1, 100, 30),
    frequency: pick(config.POPUP_FREQUENCY, ["session", "day", "always", "once"], "session"),
  };
}
