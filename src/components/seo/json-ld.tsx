/** Chèn JSON-LD (schema.org). Escape `<` để tránh XSS qua `</script>` theo khuyến nghị Next.js. */
export function JsonLd({ data }: { data: unknown }) {
  if (!data) return null;
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
