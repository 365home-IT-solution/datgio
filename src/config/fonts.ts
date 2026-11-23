import { Be_Vietnam_Pro } from "next/font/google";

/**
 * Font của website công khai: hình học, nét tròn, vẽ riêng cho dấu tiếng Việt.
 * Khai báo một lần ở đây để layout và nội dung render qua portal (dropdown...) dùng chung.
 */
export const brandFont = Be_Vietnam_Pro({
  variable: "--font-be-vietnam-pro",
  weight: ["400", "500", "600", "700"],
  subsets: ["latin", "vietnamese"],
  display: "swap",
});
