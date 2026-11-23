import type { Heading } from "@/services/wordpress/toc";
import { cn } from "@/lib/utils";

/** Mục lục từ h2/h3 của bài. Chỉ hiện khi có từ 3 mục. */
export function TableOfContents({ headings }: { headings: Heading[] }) {
  if (headings.length < 3) return null;
  return (
    <nav aria-labelledby="toc-title" className="mt-8 rounded-3xl border bg-muted/40 p-5">
      <h2 id="toc-title" className="text-sm font-semibold">
        Nội dung bài viết
      </h2>
      <ol className="mt-3 space-y-1.5 text-sm">
        {headings.map((h) => (
          <li key={h.id} className={cn(h.level === 3 && "pl-4")}>
            <a href={`#${h.id}`} className="text-muted-foreground hover:text-primary">
              {h.text}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
