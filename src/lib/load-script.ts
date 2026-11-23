const scripts = new Map<string, Promise<void>>();

/**
 * Tải script bên thứ ba một lần, mặc định với Priority Hint `fetchpriority="low"`
 * để không tranh băng thông với ảnh LCP / CSS / JS chính.
 */
export function loadScript(
  src: string,
  { fetchPriority = "low" }: { fetchPriority?: "high" | "low" | "auto" } = {},
): Promise<void> {
  const cached = scripts.get(src);
  if (cached) return cached;

  const promise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.setAttribute("fetchpriority", fetchPriority);
    script.onload = () => resolve();
    script.onerror = () => {
      scripts.delete(src);
      script.remove();
      reject(new Error(`Không tải được script: ${src}`));
    };
    document.head.appendChild(script);
  });

  scripts.set(src, promise);
  return promise;
}
