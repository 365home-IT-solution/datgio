"use client";

import {
  BadgePercent,
  Camera,
  House,
  ShieldCheck,
  Sparkles,
  Star,
  Wallet,
  Wifi,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useShallow } from "zustand/react/shallow";
import { Skeleton } from "@/components/ui/skeleton";
import { AmenitiesStep } from "@/features/partner/components/amenities-step";
import { BasicsStep } from "@/features/partner/components/basics-step";
import { DescriptionStep } from "@/features/partner/components/description-step";
import { DiscountsStep } from "@/features/partner/components/discounts-step";
import { HighlightsStep } from "@/features/partner/components/highlights-step";
import { IntroStep } from "@/features/partner/components/intro-step";
import { LocationDisplayStep } from "@/features/partner/components/location-display-step";
import { PartnerHeader } from "@/features/partner/components/partner-header";
import { PartnerLoginStep } from "@/features/partner/components/partner-login-step";
import { PhotosStep } from "@/features/partner/components/photos-step";
import { PinStep } from "@/features/partner/components/pin-step";
import { PlaceTypeStep } from "@/features/partner/components/place-type-step";
import { PricingModeStep } from "@/features/partner/components/pricing-mode-step";
import { PricingStep } from "@/features/partner/components/pricing-step";
import { PropertyTypeStep } from "@/features/partner/components/property-type-step";
import { ReviewStep } from "@/features/partner/components/review-step";
import { SafetyStep } from "@/features/partner/components/safety-step";
import { WelcomeStep } from "@/features/partner/components/welcome-step";
import { StartStep } from "@/features/partner/components/start-step";
import { TitleStep } from "@/features/partner/components/title-step";
import { WizardFooter } from "@/features/partner/components/wizard-footer";
import { routes } from "@/constants/routes";
import { useDraftStore } from "@/features/partner/draft-store";
import {
  areDiscountsValid,
  isPricingComplete,
  MIN_PHOTOS,
  pickDraft,
  STEPS,
  type StepId,
} from "@/features/partner/listing-draft";
import { usePartnerStore } from "@/features/partner/partner-store";
import { APPEAR } from "@/features/partner/motion";
import { usePartnerHydrated } from "@/features/partner/use-partner-hydrated";
import { usePartnerAccount } from "@/features/auth/use-account";

const VIEWS: Partial<Record<StepId, React.ComponentType>> = {
  login: PartnerLoginStep,
  welcome: WelcomeStep,
  start: StartStep,
  "property-type": PropertyTypeStep,
  "place-type": PlaceTypeStep,
  pin: PinStep,
  "location-display": LocationDisplayStep,
  basics: BasicsStep,
  amenities: AmenitiesStep,
  photos: PhotosStep,
  title: TitleStep,
  highlights: HighlightsStep,
  description: DescriptionStep,
  "pricing-mode": PricingModeStep,
  pricing: PricingStep,
  discounts: DiscountsStep,
  safety: SafetyStep,
  review: ReviewStep,
};

/** Màn hình mở đầu mỗi phần. */
const INTROS: Partial<Record<StepId, React.ComponentProps<typeof IntroStep>>> = {
  "step1-intro": {
    phase: 1,
    title: "Chia sẻ thông tin về chỗ ở của bạn cho chúng tôi",
    description:
      "Ở bước này, chúng tôi cần biết loại chỗ ở, khách được dùng nguyên căn hay một phòng, vị trí và số lượng khách có thể ở.",
    video: "/videos/step1-intro.mp4",
  },
  "step2-intro": {
    phase: 2,
    title: "Làm cho chỗ ở của bạn trở nên nổi bật",
    description:
      "Ở bước này, bạn sẽ chọn tiện nghi, thêm ít nhất 5 bức ảnh, rồi đặt tiêu đề và viết mô tả cho chỗ ở.",
    icons: [Wifi, Camera, Sparkles, Star],
  },
  "step3-intro": {
    phase: 3,
    title: "Hoàn thiện và đăng",
    description:
      "Bạn sẽ chọn cách tính giá (theo khung giờ hoặc theo ngày), thêm ưu đãi, chia sẻ thông tin an toàn rồi đăng phòng.",
    icons: [Wallet, BadgePercent, ShieldCheck, House],
  },
};

/**
 * Trình đăng chỗ ở cho đối tác, từng bước kiểu Airbnb. Bản nháp (kể cả ảnh) lưu trong trình duyệt
 * nên đối tác thoát ra rồi vào lại vẫn tiếp tục đúng bước. Đăng phòng xong chuyển sang trang Bài đăng.
 */
export function PartnerOnboarding() {
  const hydrated = usePartnerHydrated();
  const router = useRouter();
  const { partner } = usePartnerAccount();
  const state = useDraftStore(
    useShallow((s) => ({
      step: s.step,
      propertyType: s.propertyType,
      placeType: s.placeType,
      position: s.position,
      photoCount: s.photos.length,
      pricingMode: s.pricingMode,
      hasTitle: s.title.trim() !== "",
      hasHighlights: s.highlights.length > 0,
      hasDescription: s.description.trim() !== "",
      pricingDone: isPricingComplete(s),
      discountsValid: areDiscountsValid(s),
      next: s.next,
      back: s.back,
    })),
  );
  // Chưa đăng nhập thì luôn ở màn đăng nhập, dù bản nháp đang ở bước nào
  const step: StepId = partner ? state.step : "login";
  const phase = STEPS.find((item) => item.id === step)?.phase ?? 0;

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [step]);

  const publish = () => {
    const draft = useDraftStore.getState();
    usePartnerStore.getState().addListing(pickDraft(draft), draft.photos);
    draft.reset();
    router.push(routes.partnerListings);
  };

  const canContinue: Partial<Record<StepId, boolean>> = {
    "property-type": state.propertyType !== null,
    "place-type": state.placeType !== null,
    pin: state.position !== null,
    photos: state.photoCount >= MIN_PHOTOS,
    title: state.hasTitle,
    highlights: state.hasHighlights,
    description: state.hasDescription,
    "pricing-mode": state.pricingMode !== null,
    pricing: state.pricingDone,
    discounts: state.discountsValid,
    review:
      state.photoCount >= MIN_PHOTOS && state.hasTitle && state.hasDescription && state.pricingDone,
  };

  if (!hydrated) {
    return (
      <>
        <PartnerHeader signedIn={false} />
        <div className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-12" aria-busy>
          <Skeleton className="h-9 w-2/3" />
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      </>
    );
  }

  const View = VIEWS[step];
  const intro = INTROS[step];
  const showFooter = phase > 0;

  return (
    <>
      <PartnerHeader signedIn={partner !== null} />
      <div className={showFooter ? "px-4 pb-32 sm:px-6 lg:px-12" : "px-4 pb-12 sm:px-6 lg:px-12"}>
        <div key={step} className={APPEAR}>
          {View ? <View /> : intro && <IntroStep {...intro} />}
        </div>
      </div>
      {showFooter && (
        <WizardFooter
          step={step}
          canContinue={canContinue[step] ?? true}
          nextLabel={step === "review" ? "Đăng phòng" : "Tiếp theo"}
          onBack={state.back}
          onNext={step === "review" ? publish : state.next}
        />
      )}
    </>
  );
}
