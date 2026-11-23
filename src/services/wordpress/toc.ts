import { decodeEntities, stripHtml } from "./html";

export type Heading = { id: string; text: string; level: 2 | 3 };

/** "Phong thuỷ & Nội thất" → "phong-thuy-noi-that" (bỏ dấu tiếng Việt). */
export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/**
 * Gắn `id` cho thẻ h2/h3 trong nội dung (giữ id có sẵn) và trả về danh sách mục lục.
 * Giúp có link neo (#...) cho mục lục và cho Google hiển thị "Chuyển đến phần".
 */
export function addHeadingIds(html: string): { html: string; headings: Heading[] } {
  const headings: Heading[] = [];
  const used = new Set<string>();

  const out = html.replace(
    /<h([23])(\s[^>]*)?>([\s\S]*?)<\/h\1>/gi,
    (match, level: string, attrs = "", inner: string) => {
      const text = decodeEntities(stripHtml(inner));
      if (!text) return match;

      const existing = /\sid=["']([^"']+)["']/i.exec(attrs)?.[1];
      let id = existing ?? (slugify(text) || `muc-${headings.length + 1}`);
      if (!existing) {
        let n = 2;
        const base = id;
        while (used.has(id)) id = `${base}-${n++}`;
      }
      used.add(id);
      headings.push({ id, text, level: Number(level) as 2 | 3 });

      return existing ? match : `<h${level} id="${id}"${attrs}>${inner}</h${level}>`;
    },
  );

  return { html: out, headings };
}

/** Thời gian đọc (phút), ~200 từ/phút với tiếng Việt. */
export function readingMinutes(wordCount: number): number {
  return Math.max(1, Math.round(wordCount / 200));
}

export function countWords(html: string): number {
  const text = stripHtml(html);
  return text ? text.split(/\s+/u).length : 0;
}
