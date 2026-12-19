import { connection } from "next/server";
import { FloatingContact } from "@/features/court/components/floating-contact";
import { getPublicContact } from "@/services/backend/catalog";

/** Lấy kênh liên hệ theo từng yêu cầu (không prerender), nên build không cần backend. Đặt trong Suspense ở layout. */
export async function FloatingContactLoader() {
  await connection();
  return <FloatingContact contact={await getPublicContact()} />;
}
