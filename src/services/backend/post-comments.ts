import "server-only";
import { backendFetch } from "./client";

export type PostComment = {
  id: number;
  name: string | null;
  text: string | null;
  pinned: boolean;
  createdAt: string | null;
  replies: { id: number; name: string | null; text: string | null; createdAt: string | null }[];
};

export type PostCommentPage = {
  items: PostComment[];
  total: number;
  page: number;
  limit: number;
};

/** Bình luận bài viết của khách (API `public/comments/post/:slug`) */
export const postCommentsApi = {
  list: (slug: string, page: number) =>
    backendFetch<PostCommentPage>(
      `/public/comments/post/${encodeURIComponent(slug)}?page=${page}&limit=10`,
      { method: "GET" },
    ),
  create: (slug: string, body: { name: string; text: string }, forwardedFor: string | null) =>
    backendFetch<{
      id: number;
      name: string | null;
      text: string | null;
      createdAt: string | null;
    }>(`/public/comments/post/${encodeURIComponent(slug)}`, { body, forwardedFor }),
};
