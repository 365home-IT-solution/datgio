import { draftMode } from "next/headers";
import { redirect } from "next/navigation";

/** Tắt Draft Mode và quay về trang chủ. */
export async function GET() {
  (await draftMode()).disable();
  redirect("/");
}
