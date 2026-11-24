import { siteConfig } from "@/config/site";

export function SiteFooter() {
  return (
    <footer className="relative z-10 mt-auto border-t bg-background">
      <div className="mx-auto max-w-[1440px] px-4 py-8 text-sm text-muted-foreground">
        © {siteConfig.name}. Nội dung quản lý bằng WordPress.
      </div>
    </footer>
  );
}
