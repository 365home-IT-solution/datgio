import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { PrintButton } from "@/features/warehouse/components/print-button";
import { idParam, loadWarehouse } from "@/features/warehouse/load";

export const metadata: Metadata = { title: "In nhãn QR vật tư" };

/**
 * Nhãn QR của vật tư (như `WarehousePrinter::qrPng` của 365sport): mã QR chứa đúng SKU, kèm tên và SKU để dán lên
 * vật tư; quét bằng điện thoại nhân viên kho để tra cứu. Trang không có khung quản trị để in gọn.
 */
async function QrLabel({ params }: Pick<PageProps<"/admin/warehouse-items/[id]/qr">, "params">) {
  const id = idParam((await params).id);
  const qr = await loadWarehouse((api, token) => api.itemQr(token, id));
  return (
    <main className="mx-auto flex w-full max-w-sm flex-col items-center gap-5 p-6">
      <div className="flex w-full flex-col items-center gap-3 rounded-2xl border p-6 text-center">
        <Image
          src={`data:image/png;base64,${qr.png}`}
          alt={`Mã QR của SKU ${qr.sku}`}
          width={240}
          height={240}
          unoptimized
        />
        <p className="text-lg font-semibold">{qr.name}</p>
        <p className="font-mono text-sm tabular-nums">{qr.sku}</p>
      </div>
      <PrintButton />
      <Link
        prefetch={false}
        href={routes.adminWarehouseItem(qr.id)}
        className="text-sm text-muted-foreground underline print:hidden"
      >
        Về vật tư
      </Link>
    </main>
  );
}

export default function WarehouseItemQrPage({
  params,
}: PageProps<"/admin/warehouse-items/[id]/qr">) {
  return (
    <Suspense fallback={<div className="h-64" aria-hidden />}>
      <QrLabel params={params} />
    </Suspense>
  );
}
