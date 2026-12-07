"use client";

import { ArrowLeft, ChevronRight, House } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { routes } from "@/constants/routes";
import { AmenitiesStep } from "@/features/partner/components/amenities-step";
import { BasicsStep } from "@/features/partner/components/basics-step";
import { DescriptionStep } from "@/features/partner/components/description-step";
import { DiscountsStep } from "@/features/partner/components/discounts-step";
import { HighlightsStep } from "@/features/partner/components/highlights-step";
import { LocationDisplayStep } from "@/features/partner/components/location-display-step";
import { PhotosStep } from "@/features/partner/components/photos-step";
import { PinStep } from "@/features/partner/components/pin-step";
import { PlaceTypeStep } from "@/features/partner/components/place-type-step";
import { PricingModeStep } from "@/features/partner/components/pricing-mode-step";
import { PricingStep } from "@/features/partner/components/pricing-step";
import { PropertyTypeStep } from "@/features/partner/components/property-type-step";
import { SafetyStep } from "@/features/partner/components/safety-step";
import { TitleStep } from "@/features/partner/components/title-step";
import { CheckInMethodSection } from "@/features/partner/dashboard/check-in-method-section";
import { CheckTimesSection } from "@/features/partner/dashboard/check-times-section";
import { ContractSection } from "@/features/partner/dashboard/contract-section";
import { EditorSection } from "@/features/partner/dashboard/editor-section";
import { EmptyState } from "@/features/partner/dashboard/empty-state";
import { GuideTextSection } from "@/features/partner/dashboard/guide-text-section";
import { HouseRulesSection } from "@/features/partner/dashboard/house-rules-section";
import { BusinessProfileSections } from "@/features/partner/dashboard/business-profile-sections";
import { InteractionSection } from "@/features/partner/dashboard/interaction-section";
import { ListingStatusBadge } from "@/features/partner/dashboard/listing-status-badge";
import { StatusSection } from "@/features/partner/dashboard/status-section";
import { WifiSection } from "@/features/partner/dashboard/wifi-section";
import {
  AMENITY_GROUPS,
  formatAddress,
  formatPrice,
  PLACE_TYPES,
  PROPERTY_TYPES,
  type StepId,
} from "@/features/partner/listing-draft";
import { ListingStoreProvider } from "@/features/partner/listing-store";
import {
  CHECK_IN_METHODS,
  INTERACTION_OPTIONS,
  isProfileComplete,
  LISTING_STATUSES,
  type Listing,
} from "@/features/partner/partner-data";
import { usePartnerStore } from "@/features/partner/partner-store";
import { APPEAR } from "@/features/partner/motion";
import { cn } from "@/lib/utils";

type Tab = "listing" | "guide" | "docs";
type Section = { id: string; title: string; summary: string; render: () => React.ReactNode };

const TABS: { id: Tab; label: string }[] = [
  { id: "listing", label: "Chỗ ở của bạn" },
  { id: "guide", label: "Hướng dẫn khi khách đến" },
  { id: "docs", label: "Hợp đồng & giấy tờ" },
];

const AMENITY_COUNT = AMENITY_GROUPS.reduce((sum, group) => sum + group.items.length, 0);

function priceSummary(listing: Listing): string {
  if (listing.pricingMode === "hourly") {
    const prices = listing.timeSlots.flatMap((slot) => (slot.price ? [slot.price] : []));
    if (prices.length === 0) return "Chưa đặt giá";
    const [min, max] = [Math.min(...prices), Math.max(...prices)];
    return `${listing.timeSlots.length} khung giờ · ${formatPrice(min)}${max > min ? ` – ${formatPrice(max)}` : ""}`;
  }
  return listing.daily.base ? `${formatPrice(listing.daily.base)} / đêm` : "Chưa đặt giá";
}

/** Các mục của từng tab; nội dung mục tab "Chỗ ở" là chính các màn hình bước khi đăng phòng. */
function sectionsFor(tab: Tab, listing: Listing, profileDone: boolean): Section[] {
  const id = listing.id;
  const guide = listing.guide;
  if (tab === "listing") {
    return [
      {
        id: "status",
        title: "Trạng thái bài đăng",
        summary: LISTING_STATUSES.find((s) => s.id === listing.status)?.label ?? "",
        render: () => <StatusSection listing={listing} />,
      },
      {
        id: "photos",
        title: "Ảnh",
        summary: `${listing.photos.length} ảnh`,
        render: () => <PhotosStep />,
      },
      {
        id: "title",
        title: "Tiêu đề",
        summary: listing.title || "Chưa có",
        render: () => <TitleStep />,
      },
      {
        id: "type",
        title: "Loại chỗ ở",
        summary: [
          PROPERTY_TYPES.find((t) => t.id === listing.propertyType)?.label,
          PLACE_TYPES.find((t) => t.id === listing.placeType)?.label,
        ]
          .filter(Boolean)
          .join(" · "),
        render: () => (
          <>
            <PropertyTypeStep />
            <PlaceTypeStep />
          </>
        ),
      },
      {
        id: "basics",
        title: "Khách và phòng",
        summary: `${listing.basics.guests} khách · ${listing.basics.bedrooms} phòng ngủ · ${listing.basics.beds} giường · ${listing.basics.bathrooms} phòng tắm`,
        render: () => <BasicsStep />,
      },
      {
        id: "description",
        title: "Mô tả",
        summary: listing.description || "Chưa có",
        render: () => (
          <>
            <HighlightsStep />
            <DescriptionStep />
          </>
        ),
      },
      {
        id: "amenities",
        title: "Tiện nghi",
        summary: `${listing.amenities.length}/${AMENITY_COUNT} tiện nghi`,
        render: () => <AmenitiesStep />,
      },
      {
        id: "location",
        title: "Vị trí",
        summary: formatAddress(listing.address, false),
        render: () => (
          <>
            <PinStep />
            <LocationDisplayStep />
          </>
        ),
      },
      {
        id: "pricing",
        title: "Mức giá",
        summary: priceSummary(listing),
        render: () => (
          <>
            <PricingModeStep />
            <PricingStep />
          </>
        ),
      },
      {
        id: "discounts",
        title: "Ưu đãi giảm giá",
        summary:
          Object.keys(listing.pricingMode === "hourly" ? listing.slotDiscounts : listing.discounts)
            .length + " ưu đãi đang bật",
        render: () => <DiscountsStep />,
      },
      {
        id: "safety",
        title: "Thông tin an toàn",
        summary: listing.safety.length ? `${listing.safety.length} mục` : "Không có",
        render: () => <SafetyStep />,
      },
    ];
  }
  if (tab === "guide") {
    return [
      listing.pricingMode === "hourly"
        ? {
            id: "check-times",
            title: "Khung giờ nhận phòng",
            summary: listing.timeSlots.map((s) => `${s.name} ${s.start}–${s.end}`).join(", "),
            render: () => <PricingStep />,
          }
        : {
            id: "check-times",
            title: "Giờ nhận và trả phòng",
            summary: `Nhận từ ${listing.daily.checkIn} · Trả trước ${listing.daily.checkOut}`,
            render: () => <CheckTimesSection />,
          },
      {
        id: "directions",
        title: "Chỉ đường",
        summary: guide.directions || "Chưa thêm",
        render: () => (
          <GuideTextSection
            listingId={id}
            guide={guide}
            field="directions"
            title="Chỉ đường"
            description="Giúp khách tìm đường tới chỗ ở: mốc dễ nhận biết, chỗ gửi xe, lối vào."
            label="Hướng dẫn chỉ đường"
          />
        ),
      },
      {
        id: "check-in",
        title: "Phương thức nhận phòng",
        summary: CHECK_IN_METHODS.find((m) => m.id === guide.checkInMethod)?.label ?? "Chưa chọn",
        render: () => <CheckInMethodSection listingId={id} guide={guide} />,
      },
      {
        id: "wifi",
        title: "Thông tin Wi-Fi",
        summary: guide.wifiName || "Chưa thêm",
        render: () => <WifiSection listingId={id} guide={guide} />,
      },
      {
        id: "manual",
        title: "Giới thiệu nhà",
        summary: guide.houseManual || "Chưa thêm",
        render: () => (
          <GuideTextSection
            listingId={id}
            guide={guide}
            field="houseManual"
            title="Giới thiệu nhà"
            description="Hướng dẫn sử dụng thiết bị, chỗ để đồ, cách vận hành trong nhà."
            label="Giới thiệu nhà"
          />
        ),
      },
      {
        id: "rules",
        title: "Nội quy",
        summary: [
          guide.rules.pets ? "Có thú cưng" : "Không thú cưng",
          `Yên tĩnh ${guide.rules.quietFrom}–${guide.rules.quietTo}`,
        ].join(" · "),
        render: () => <HouseRulesSection listingId={id} guide={guide} />,
      },
      {
        id: "interaction",
        title: "Tuỳ chọn tương tác",
        summary: INTERACTION_OPTIONS.find((o) => o.id === guide.interaction)?.label ?? "Chưa chọn",
        render: () => <InteractionSection listingId={id} guide={guide} />,
      },
    ];
  }
  return [
    {
      id: "contract",
      title: "Hợp đồng",
      summary: listing.approvedAt ? "Đã ký" : "Chờ datgio.vn xác minh",
      render: () => <ContractSection listing={listing} />,
    },
    {
      id: "business",
      title: "Thông tin doanh nghiệp",
      summary: profileDone ? "Đã đủ thông tin" : "Chưa đủ thông tin",
      render: () => (
        <EditorSection
          title="Thông tin doanh nghiệp"
          description="Dùng chung cho mọi bài đăng của bạn. Cần có để ký hợp đồng và nhận tiền."
        >
          <BusinessProfileSections />
        </EditorSection>
      ),
    },
  ];
}

/** Màn hình bước muốn chuyển tới (vd "Tạo ngày lễ ở bước đặt giá") → mục tương ứng. */
const STEP_SECTION: Partial<Record<StepId, string>> = {
  pricing: "pricing",
  "pricing-mode": "pricing",
  photos: "photos",
  title: "title",
  description: "description",
};

/** Trình chỉnh sửa bài đăng: danh sách mục bên trái, nội dung mục đang chọn bên phải. */
export function ListingEditorPage({ listingId }: { listingId: string }) {
  const listing = usePartnerStore((state) => state.listings.find((item) => item.id === listingId));
  const profileDone = usePartnerStore((state) => isProfileComplete(state.profile));
  const [tab, setTab] = useState<Tab>("listing");
  // null: điện thoại hiện danh sách mục; máy tính hiện mục đầu tiên
  const [selected, setSelected] = useState<string | null>(null);

  if (!listing) {
    return (
      <EmptyState
        icon={House}
        title="Không tìm thấy bài đăng"
        description="Bài đăng không có trên thiết bị này."
      >
        <Button asChild className="rounded-full">
          <Link href={routes.partnerListings}>Về danh sách bài đăng</Link>
        </Button>
      </EmptyState>
    );
  }

  const sections = sectionsFor(tab, listing, profileDone);
  const active = sections.find((section) => section.id === selected) ?? sections[0];
  const goTo = (step: StepId) => {
    const target = STEP_SECTION[step];
    if (!target) return;
    setTab("listing");
    setSelected(target);
  };

  return (
    <ListingStoreProvider listingId={listing.id} onGoTo={goTo}>
      <div className="grid w-full flex-1 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]">
        <aside
          className={cn(
            "flex flex-col gap-5 px-4 py-6 sm:px-6 lg:sticky lg:top-20 lg:h-[calc(100dvh-5rem)] lg:overflow-y-auto lg:border-r lg:px-8",
            selected && "hidden lg:flex",
          )}
        >
          <div className="flex items-center gap-3">
            <Button
              asChild
              variant="secondary"
              size="icon-lg"
              className="rounded-full"
              aria-label="Về danh sách bài đăng"
            >
              <Link href={routes.partnerListings}>
                <ArrowLeft />
              </Link>
            </Button>
            <div className="flex min-w-0 flex-col">
              <h1 className="truncate text-xl font-semibold tracking-tight">
                Trình chỉnh sửa bài đăng
              </h1>
              <p className="flex items-center gap-2 truncate text-sm text-muted-foreground">
                <ListingStatusBadge status={listing.status} />
                <span className="truncate">{listing.title}</span>
              </p>
            </div>
          </div>
          <ToggleGroup
            type="single"
            value={tab}
            onValueChange={(value) => {
              if (!value) return;
              setTab(value as Tab);
              setSelected(null);
            }}
            aria-label="Nhóm thông tin"
            className="grid w-full grid-cols-3 rounded-full bg-muted p-1"
          >
            {TABS.map((item) => (
              <ToggleGroupItem
                key={item.id}
                value={item.id}
                className="h-auto min-h-9 rounded-full px-2 py-1.5 text-xs whitespace-normal data-[state=on]:bg-background data-[state=on]:shadow-sm sm:text-sm"
              >
                {item.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <nav aria-label="Các mục" className="flex flex-col gap-3">
            {sections.map((section) => (
              <Button
                key={section.id}
                type="button"
                variant="outline"
                aria-current={section.id === active.id ? "true" : undefined}
                onClick={() => setSelected(section.id)}
                className={cn(
                  "h-auto w-full justify-between gap-3 rounded-2xl px-5 py-4 text-left whitespace-normal shadow-sm",
                  section.id === active.id && "lg:border-foreground lg:ring-1 lg:ring-foreground",
                )}
              >
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="font-medium">{section.title}</span>
                  <span className="line-clamp-2 text-sm font-normal text-muted-foreground">
                    {section.summary}
                  </span>
                </span>
                <ChevronRight aria-hidden className="text-muted-foreground lg:hidden" />
              </Button>
            ))}
          </nav>
        </aside>
        <section
          aria-label={active.title}
          className={cn("min-w-0 px-4 pb-10 sm:px-6 lg:px-12", !selected && "hidden lg:block")}
        >
          <Button
            type="button"
            variant="ghost"
            className="mt-4 -ml-2 lg:hidden"
            onClick={() => setSelected(null)}
          >
            <ArrowLeft />
            Các mục
          </Button>
          <div key={`${tab}-${active.id}`} className={cn("flex flex-col", APPEAR)}>
            {active.render()}
          </div>
        </section>
      </div>
    </ListingStoreProvider>
  );
}
