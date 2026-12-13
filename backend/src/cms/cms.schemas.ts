import { z } from "zod";
import { zPage } from "../common/values.js";

const text = (max: number, message = "Quá dài.") => z.string().trim().max(max, message);
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => value || null);

export const searchQuery = zPage.extend({ search: z.string().trim().max(100).optional() });

/* ---------------- Menu ---------------- */

export const LINK_TARGETS = ["_self", "_blank", "_parent", "_top"] as const;
const LOCATION = /^[a-z0-9][a-z0-9_-]{0,49}$/;

export const menuBody = z.object({
  name: text(255).min(1, "Vui lòng nhập tên menu."),
  isVisible: z.boolean().default(true),
  locations: z
    .array(
      z
        .string()
        .trim()
        .toLowerCase()
        .regex(
          LOCATION,
          "Vị trí gồm chữ thường, số, gạch ngang hoặc gạch dưới (vd header, footer).",
        ),
    )
    .max(10)
    .default([]),
});

export type MenuItemInput = {
  title: string;
  url?: string | null;
  target: (typeof LINK_TARGETS)[number];
  pageId?: number | null;
  children?: MenuItemInput[];
};
const menuItem: z.ZodType<MenuItemInput> = z.lazy(() =>
  z.object({
    title: text(255).min(1, "Mỗi mục menu cần có tên."),
    url: text(500)
      .regex(
        /^(\/|https?:\/\/|#|mailto:|tel:)/,
        "Liên kết bắt đầu bằng /, http(s)://, #, mailto: hoặc tel:.",
      )
      .nullish()
      .transform((value) => value || null),
    target: z.enum(LINK_TARGETS).default("_self"),
    pageId: z.number().int().positive().nullish(),
    children: z.array(menuItem).max(50).optional(),
  }),
);
export const menuItemsBody = z.object({ items: z.array(menuItem).max(100) });

/* ---------------- Biểu mẫu ---------------- */

export const FIELD_TYPES = ["text", "email", "textarea", "select", "radio", "tel", "file"] as const;

export const formBody = z.object({
  name: text(255).min(1, "Vui lòng nhập tên biểu mẫu."),
  submitButtonText: text(100).min(1, "Nhập nội dung nút Gửi."),
  successMessage: optional(1000),
  errorMessage: optional(1000),
  fields: z
    .array(
      z.object({
        id: z.number().int().positive().nullish(),
        type: z.enum(FIELD_TYPES),
        label: text(255).min(1, "Mỗi trường cần có tiêu đề."),
        name: text(100)
          .min(1, "Mỗi trường cần có tên.")
          .regex(
            /^[a-z0-9][a-z0-9_-]*$/,
            "Tên trường gồm chữ thường, số, gạch ngang hoặc gạch dưới.",
          ),
        options: optional(2000),
        isRequired: z.boolean().default(false),
        minLength: z.number().int().min(0).max(5000).nullish(),
        maxLength: z.number().int().min(1).max(5000).nullish(),
      }),
    )
    .min(1, "Thêm ít nhất một trường.")
    .max(50),
  emailSettings: z
    .array(
      z.object({
        id: z.number().int().positive().nullish(),
        toEmail: text(255).email("Email nhận chưa đúng."),
        fromEmail: text(255).email("Email gửi chưa đúng."),
        subject: text(255).min(1, "Nhập tiêu đề email."),
        additionalHeaders: optional(2000),
        messageBody: text(10000).min(1, "Nhập nội dung email."),
      }),
    )
    .max(10)
    .default([]),
});

export const submissionsQuery = zPage.extend({
  formId: z.coerce.number().int().positive().optional(),
  viewed: z.enum(["0", "1"]).optional(),
});

/** Gửi biểu mẫu công khai: `{ tên_trường: giá_trị }` */
export const submitBody = z.record(
  z.string().max(100),
  z.union([z.string().max(10000), z.array(z.string().max(500)).max(50)]).nullish(),
);

/* ---------------- Hỏi đáp và trang tĩnh ---------------- */

export const faqBody = z.object({
  name: text(255).min(1, "Vui lòng nhập tên bộ hỏi đáp."),
  slug: optional(255),
  categories: z.array(text(100).min(1)).max(20).default([]),
  status: z.enum(["draft", "published"]).default("draft"),
  items: z
    .array(
      z.object({
        question: text(500).min(1, "Mỗi mục cần có câu hỏi."),
        answer: text(10000).min(1, "Mỗi mục cần có câu trả lời."),
      }),
    )
    .max(200),
});

export const pageBody = z.object({ title: text(255).min(1, "Vui lòng nhập tiêu đề trang.") });

/* ---------------- Công ty và chân trang ---------------- */

export const businessBody = z.object({
  name: text(255).min(1, "Vui lòng nhập tên công ty."),
  slug: optional(255),
  address: text(255).min(1, "Vui lòng nhập địa chỉ."),
  phone: text(255).min(1, "Vui lòng nhập số điện thoại."),
  email: text(255).email("Email chưa đúng."),
  website: optional(255),
  taxCode: optional(255),
  description: optional(5000),
  image: optional(255),
});

export const COLUMN_TYPES = [
  "text",
  "image",
  "iframe",
  "google_map",
  "business",
  "menu",
  "social_media",
] as const;
const COLOR = /^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s.,%]+\)|[a-zA-Z]{3,20})$/;
const color = z
  .string()
  .trim()
  .regex(COLOR, "Màu chưa đúng (vd #0f766e).")
  .nullish()
  .transform((value) => value || null);

export const footerBody = z.object({
  name: text(255).min(1, "Vui lòng nhập tên chân trang."),
  isActive: z.boolean().default(false),
  titleColor: color,
  backgroundColor: color,
  baseColor: color,
  columns: z
    .array(
      z.object({
        title: text(255).min(1, "Mỗi cột cần có tiêu đề."),
        contentType: z.enum(COLUMN_TYPES),
        textContent: optional(20000),
        imageContent: optional(255),
        iframeContent: optional(5000),
        googleMap: optional(5000),
        businessId: z.number().int().positive().nullish(),
        menuId: z.number().int().positive().nullish(),
        social: z
          .array(
            z.object({
              platform: text(255).min(1, "Nhập tên mạng xã hội."),
              icon: optional(255),
              url: text(255).regex(/^https?:\/\//, "Liên kết phải bắt đầu bằng http hoặc https."),
            }),
          )
          .max(20)
          .default([]),
      }),
    )
    .max(8, "Chân trang tối đa 8 cột.")
    .default([]),
});
