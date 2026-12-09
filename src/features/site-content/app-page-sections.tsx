import Image from "next/image";
import Link from "next/link";
import { CourtCard } from "@/features/court/components/court-card";
import { isExternal, safeHref } from "@/lib/safe-url";
import type { AppPage, AppPageSection } from "@/services/backend/public-content";

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;

function Heading({ section }: { section: Exclude<AppPageSection, { type: "banner" }> }) {
  const href = safeHref(section.viewAllUrl);
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <div>
        {section.title && <h2 className="text-xl font-semibold sm:text-2xl">{section.title}</h2>}
        {section.subtitle && <p className="text-sm text-muted-foreground">{section.subtitle}</p>}
      </div>
      {href && section.showArrow && (
        <Link
          href={href}
          {...(isExternal(href) && { target: "_blank", rel: "noopener noreferrer" })}
          className="shrink-0 text-sm font-medium underline underline-offset-4"
        >
          Xem tất cả
        </Link>
      )}
    </div>
  );
}

function Section({ section }: { section: AppPageSection }) {
  if (section.type === "banner") {
    return (
      <ul className="grid gap-4 sm:grid-cols-2">
        {section.items.map((item) => {
          const href = safeHref(item.url);
          const image = (
            <Image
              src={item.imageUrl}
              alt={[item.title, item.description].filter(Boolean).join(". ") || "Ưu đãi"}
              width={1200}
              height={420}
              unoptimized
              className="aspect-20/7 w-full rounded-3xl object-cover"
            />
          );
          return (
            <li key={item.id}>
              {href ? (
                <Link
                  href={href}
                  {...(isExternal(href) && { target: "_blank", rel: "noopener noreferrer" })}
                >
                  {image}
                </Link>
              ) : (
                image
              )}
            </li>
          );
        })}
      </ul>
    );
  }
  if (section.type === "court_list") {
    return (
      <div>
        <Heading section={section} />
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {section.courts.map((court) => (
            <li key={court.id}>
              <CourtCard court={court} />
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <div>
      <Heading section={section} />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {section.promotions.map((promo) => (
          <li key={promo.id} className="flex flex-col gap-1 rounded-2xl border bg-card p-5">
            <p className="text-sm font-semibold text-primary">
              {promo.label ??
                (promo.type === "percentage"
                  ? `Giảm ${promo.value}%`
                  : `Giảm ${money(promo.value)}`)}
            </p>
            <p className="font-medium">{promo.name}</p>
            {promo.description && (
              <p className="text-sm text-muted-foreground">{promo.description}</p>
            )}
            <p className="mt-auto pt-2 text-xs text-muted-foreground">
              Đến{" "}
              {new Date(promo.endAt).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Các khối của trang ghép sẵn theo đúng thứ tự admin đã sắp. */
export function AppPageSections({ page }: { page: AppPage }) {
  return (
    <div className="space-y-10">
      {page.sections.map((section, index) => (
        <Section key={`${section.type}-${index}`} section={section} />
      ))}
    </div>
  );
}
