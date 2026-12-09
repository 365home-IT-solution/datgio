/** Chỉ cho đường dẫn nội bộ hoặc http(s): đường dẫn do admin nhập không được là `javascript:` hay lược đồ khác. */
export function safeHref(url: string | null | undefined): string | null {
  const value = url?.trim();
  if (!value) return null;
  return /^(\/(?!\/)|https?:\/\/)/i.test(value) ? value : null;
}

/** Đường dẫn ra ngoài website (cần mở tab mới) */
export const isExternal = (href: string) => /^https?:\/\//i.test(href);
