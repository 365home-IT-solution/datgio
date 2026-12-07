import Link from "next/link";
import { connection } from "next/server";
import { CopyButton } from "@/components/site/copy-button";
import { routes } from "@/constants/routes";
import { getPublicPromotions, type PublicPromotion } from "@/services/backend/catalog";

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;
const discount = (item: PublicPromotion) =>
  item.type === "percentage" ? `Giảm ${item.value}%` : `Giảm ${money(item.value)}`;

/** Voucher và ưu đãi đang chạy trên trang chủ (như khối Voucher của 365sport); mỗi thẻ có nút chép mã */
export async function HomeVouchers({ className }: { className?: string }) {
  await connection();
  const items = (await getPublicPromotions()).slice(0, 6);
  if (items.length === 0) return null;

  return (
    <section aria-labelledby="home-vouchers" className={className}>
      <div className="mb-4 flex items-end justify-between gap-3 sm:mb-5">
        <h2 id="home-vouchers" className="text-xl font-semibold sm:text-2xl">
          Voucher và ưu đãi
        </h2>
        <Link href={routes.promotions} className="text-sm font-medium underline underline-offset-4">
          Xem tất cả
        </Link>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <li key={item.id} className="flex flex-col gap-2 rounded-2xl border bg-card p-5">
            <p className="text-sm font-semibold text-primary">{discount(item)}</p>
            <h3 className="font-semibold">{item.name}</h3>
            {item.minOrderValue !== null && (
              <p className="text-sm text-muted-foreground">Đơn từ {money(item.minOrderValue)}</p>
            )}
            <div className="mt-auto flex items-center justify-between gap-3 pt-3">
              <span className="rounded-lg bg-muted px-2.5 py-1 font-mono text-sm font-semibold">
                {item.code}
              </span>
              <CopyButton value={item.code} label={`mã ${item.code}`} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
