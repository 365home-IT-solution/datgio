"use server";

import { z } from "zod";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { getAccount } from "@/features/auth/session";
import { BackendError } from "@/services/backend/client";
import { type CourtRatings, type MyRating, ratingApi } from "@/services/backend/court-rating";

export type RatingResult<T = null> = { ok: true; data: T } | { ok: false; message: string };

const courtId = z.number().int().positive();

async function run<T>(work: () => Promise<T>): Promise<RatingResult<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    if (error instanceof z.ZodError) {
      return { ok: false, message: error.issues[0]?.message ?? "Dữ liệu không hợp lệ." };
    }
    throw error;
  }
}

/** Token của khách đang đăng nhập, hoặc null (đăng nhập bằng tài khoản khác loại hoặc chưa đăng nhập) */
async function customerToken() {
  const account = await getAccount();
  return account?.kind === "customer" ? await getBackendAccessToken() : null;
}

const NEED_LOGIN = "Vui lòng đăng nhập tài khoản khách hàng.";

export async function loadRatings(
  court: number,
  page: number,
): Promise<RatingResult<CourtRatings>> {
  return run(() =>
    ratingApi.list(courtId.parse(court), z.number().int().min(1).max(1000).parse(page)),
  );
}

/** Đánh giá của tôi tại chi nhánh (null khi chưa đăng nhập hoặc chưa đánh giá) */
export async function loadMyRating(court: number): Promise<RatingResult<MyRating>> {
  return run(async () => {
    const token = await customerToken();
    if (!token) return null;
    return (await ratingApi.mine(token, courtId.parse(court))).rating;
  });
}

const ratingInput = z.object({
  star: z.number().int().min(1, "Chọn từ 1 đến 5 sao.").max(5, "Chọn từ 1 đến 5 sao."),
  comment: z.string().trim().max(1000, "Nội dung tối đa 1000 ký tự.").nullable(),
});

export async function saveRating(court: number, input: unknown): Promise<RatingResult> {
  return run(async () => {
    const token = await customerToken();
    if (!token) throw new BackendError(401, "unauthorized", NEED_LOGIN);
    const body = ratingInput.parse(input);
    await ratingApi.save(token, courtId.parse(court), {
      star: body.star,
      comment: body.comment || null,
    });
    return null;
  });
}

export async function removeRating(court: number): Promise<RatingResult> {
  return run(async () => {
    const token = await customerToken();
    if (!token) throw new BackendError(401, "unauthorized", NEED_LOGIN);
    await ratingApi.remove(token, courtId.parse(court));
    return null;
  });
}

/** Chi nhánh này đã được khách yêu thích chưa (false khi chưa đăng nhập) */
export async function loadWishlisted(court: number): Promise<RatingResult<boolean>> {
  return run(async () => {
    const token = await customerToken();
    if (!token) return false;
    const { ids } = await ratingApi.wishlistIds(token);
    return ids.includes(courtId.parse(court));
  });
}

export async function toggleWishlist(court: number): Promise<RatingResult<boolean>> {
  return run(async () => {
    const token = await customerToken();
    if (!token) throw new BackendError(401, "unauthorized", NEED_LOGIN);
    return (await ratingApi.toggleWishlist(token, courtId.parse(court))).wishlisted;
  });
}
