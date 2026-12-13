import { Check } from "lucide-react";
import type { SubscriptionPlan } from "@/types/admin";

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)}đ`;

/** Bảng gói dịch vụ đang bán, lấy từ admin (Gói dịch vụ và Tính năng theo gói); chưa có gói thì không hiện */
export function PartnerPlans({
  plans,
  className,
}: {
  plans: SubscriptionPlan[];
  className?: string;
}) {
  if (plans.length === 0) return null;
  return (
    <section aria-labelledby="partner-plans" className={className}>
      <h2 id="partner-plans" className="text-center text-2xl font-semibold sm:text-3xl">
        Gói dịch vụ
      </h2>
      <ul className="mt-8 flex flex-wrap justify-center gap-4">
        {plans.map((plan) => (
          <li
            key={plan.id}
            className={`flex w-full max-w-sm flex-col rounded-2xl border bg-card p-6 sm:w-[22rem] ${
              plan.isHighlighted ? "border-2 border-primary" : ""
            }`}
          >
            {plan.isHighlighted && (
              <p className="mb-2 self-start rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">
                Nổi bật
              </p>
            )}
            <h3 className="text-lg font-semibold">{plan.name}</h3>
            {plan.description && (
              <p className="mt-1 text-sm text-muted-foreground">{plan.description}</p>
            )}
            <p className="mt-4 border-b pb-4">
              {plan.priceVnd > 0 ? (
                <>
                  <span className="text-3xl font-bold text-primary">{money(plan.priceVnd)}</span>
                  <span className="text-sm text-muted-foreground">
                    {" "}
                    / {plan.periodMonths > 1 ? `${plan.periodMonths} tháng` : "tháng"}
                  </span>
                </>
              ) : (
                <span className="text-2xl font-bold text-primary">Liên hệ báo giá</span>
              )}
            </p>
            <ul className="mt-4 space-y-2 text-sm">
              {plan.trialMonths > 0 && (
                <li className="flex gap-2 font-medium">
                  <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
                  Dùng thử {plan.trialMonths} tháng
                </li>
              )}
              <li className="flex gap-2">
                <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
                {plan.maxBranches
                  ? `Tối đa ${plan.maxBranches} chi nhánh`
                  : "Không giới hạn chi nhánh"}
              </li>
              {plan.featureLabels?.map((label) => (
                <li key={label} className="flex gap-2">
                  <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
                  {label}
                </li>
              ))}
              {plan.extraFeatures.map((label) => (
                <li key={label} className="flex gap-2">
                  <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
                  {label}
                </li>
              ))}
              {plan.landingAddonPrice != null && plan.landingAddonPrice > 0 && (
                <li className="flex gap-2 text-muted-foreground">
                  <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
                  Trang landing riêng: thêm {money(plan.landingAddonPrice)}
                </li>
              )}
            </ul>
            <a
              href="#dang-ky"
              className="mt-6 inline-flex h-11 items-center justify-center rounded-full border text-sm font-semibold hover:bg-muted"
            >
              Đăng ký gói này
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
