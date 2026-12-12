"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { BackendError } from "@/services/backend/client";
import { postCommentsApi, type PostCommentPage } from "@/services/backend/post-comments";
import { getPostBySlug } from "@/services/wordpress/api";

type Result<T> = { ok: true; data: T } | { ok: false; message: string };

const slug = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[A-Za-z0-9._~%-]+$/);

/** Đọc bình luận đang hiện của một bài viết (trang `page`, 10 bình luận mỗi trang) */
export async function loadPostComments(
  rawSlug: string,
  page: number,
): Promise<Result<PostCommentPage>> {
  const parsed = slug.safeParse(rawSlug);
  if (!parsed.success || !Number.isInteger(page) || page < 1) {
    return { ok: false, message: "Yêu cầu không hợp lệ." };
  }
  try {
    return { ok: true, data: await postCommentsApi.list(parsed.data, page) };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    throw error;
  }
}

const commentInput = z.object({
  name: z.string().trim().min(2, "Nhập tên của bạn (2 đến 50 ký tự).").max(50),
  text: z.string().trim().min(2, "Bình luận quá ngắn.").max(2000, "Bình luận tối đa 2000 ký tự."),
});

/** Gửi bình luận: chỉ cho bài viết có thật ở WordPress; backend giới hạn 10 lần mỗi phút mỗi IP */
export async function postComment(
  rawSlug: string,
  input: unknown,
): Promise<Result<{ id: number }>> {
  const parsedSlug = slug.safeParse(rawSlug);
  const body = commentInput.safeParse(input);
  if (!parsedSlug.success) return { ok: false, message: "Yêu cầu không hợp lệ." };
  if (!body.success) {
    return { ok: false, message: body.error.issues[0]?.message ?? "Dữ liệu chưa hợp lệ." };
  }
  if (!(await getPostBySlug(parsedSlug.data))) {
    return { ok: false, message: "Không tìm thấy bài viết." };
  }
  try {
    const forwardedFor = (await headers()).get("x-forwarded-for");
    const created = await postCommentsApi.create(parsedSlug.data, body.data, forwardedFor);
    return { ok: true, data: { id: created.id } };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    throw error;
  }
}
