import { Injectable } from "@nestjs/common";
import type { z } from "zod";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import { RateLimiter } from "../common/rate-limiter.js";
import { PrivateFilesService } from "../media/private-files.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { formBody, searchQuery, submissionsQuery } from "./cms.schemas.js";

const stripTags = (value: string) => value.replace(/<[^>]*>/g, "").trim();
const OPTION_TYPES = ["select", "radio"];

/** Biểu mẫu liên hệ (như module Form của 365sport): trường, thông báo, email nhận và các lượt gửi */
@Injectable()
export class CmsFormsService {
  /** Mọi request tới từ server Next.js nên giới hạn theo biểu mẫu, không theo IP */
  private readonly submitLimit = new RateLimiter(60, 60_000);
  /** Mỗi IP gửi tối đa 10 lần mỗi phút cho một biểu mẫu (như 365sport) */
  private readonly ipLimit = new RateLimiter(10, 60_000);

  constructor(
    private readonly prisma: PrismaService,
    private readonly files: PrivateFilesService,
  ) {}

  async list(query: z.infer<typeof searchQuery>) {
    const where = query.search
      ? { name: { contains: query.search, mode: "insensitive" as const } }
      : {};
    const [total, rows] = await Promise.all([
      this.prisma.forms.count({ where }),
      this.prisma.forms.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        include: { _count: { select: { form_fields: true, form_submissions: true } } },
      }),
    ]);
    const unread = await this.prisma.form_submissions.groupBy({
      by: ["form_id"],
      where: { form_id: { in: rows.map((row) => row.id) }, is_viewed: false },
      _count: { _all: true },
    });
    return {
      items: rows.map((row) => ({
        id: Number(row.id),
        name: row.name,
        fieldCount: row._count.form_fields,
        submissionCount: row._count.form_submissions,
        unreadCount: unread.find((item) => item.form_id === row.id)?._count._all ?? 0,
      })),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  async get(id: number) {
    const form = await this.prisma.forms.findUnique({
      where: { id: BigInt(id) },
      include: {
        form_fields: { orderBy: [{ sort_order: "asc" }, { id: "asc" }] },
        form_notifications: { orderBy: { id: "asc" }, take: 1 },
        email_settings: { orderBy: { id: "asc" } },
      },
    });
    if (!form) throw apiError(404, "form_not_found", "Không tìm thấy biểu mẫu.");
    const notice = form.form_notifications[0];
    return {
      id: Number(form.id),
      name: form.name,
      submitButtonText: form.submit_button_text,
      successMessage: notice?.success_message ?? null,
      errorMessage: notice?.error_message ?? null,
      fields: form.form_fields.map((field) => ({
        id: Number(field.id),
        type: field.type,
        label: field.label,
        name: field.name,
        options: field.options,
        isRequired: field.is_required,
        minLength: field.min_length,
        maxLength: field.max_length,
      })),
      emailSettings: form.email_settings.map((item) => ({
        id: Number(item.id),
        toEmail: item.to_email,
        fromEmail: item.from_email,
        subject: item.subject,
        additionalHeaders: item.additional_headers,
        messageBody: item.message_body,
      })),
    };
  }

  private check(body: z.infer<typeof formBody>) {
    const names = new Set<string>();
    for (const field of body.fields) {
      if (names.has(field.name)) {
        throw apiError(
          400,
          "duplicate_field",
          `Tên trường "${field.name}" bị trùng trong biểu mẫu.`,
        );
      }
      names.add(field.name);
      if (OPTION_TYPES.includes(field.type) && !field.options) {
        throw apiError(
          400,
          "options_required",
          `Trường "${field.label}" cần nhập các tuỳ chọn dạng A|B|C.`,
        );
      }
      if (field.minLength && field.maxLength && field.minLength > field.maxLength) {
        throw apiError(
          400,
          "length_range",
          `Trường "${field.label}" có độ dài tối thiểu lớn hơn tối đa.`,
        );
      }
    }
  }

  async save(id: number | null, body: z.infer<typeof formBody>) {
    this.check(body);
    const now = new Date();
    const formId = await this.prisma.$transaction(async (tx) => {
      let target: bigint;
      if (id === null) {
        target = (
          await tx.forms.create({
            data: {
              name: body.name,
              submit_button_text: body.submitButtonText,
              created_at: now,
              updated_at: now,
            },
          })
        ).id;
      } else {
        const found = await tx.forms.findUnique({
          where: { id: BigInt(id) },
          select: { id: true },
        });
        if (!found) throw apiError(404, "form_not_found", "Không tìm thấy biểu mẫu.");
        target = found.id;
        await tx.forms.update({
          where: { id: target },
          data: { name: body.name, submit_button_text: body.submitButtonText, updated_at: now },
        });
      }

      // Thông báo sau khi gửi: một dòng cho mỗi biểu mẫu
      const notice = await tx.form_notifications.findFirst({ where: { form_id: target } });
      const noticeData = {
        success_message: body.successMessage,
        error_message: body.errorMessage,
        updated_at: now,
      };
      if (notice)
        await tx.form_notifications.update({ where: { id: notice.id }, data: noticeData });
      else
        await tx.form_notifications.create({
          data: { ...noticeData, form_id: target, created_at: now },
        });

      // Trường: giữ id cũ để lượt gửi đã có vẫn gắn đúng trường; trường bị bỏ thì xoá cả giá trị đã nhập
      const existing = await tx.form_fields.findMany({
        where: { form_id: target },
        select: { id: true },
      });
      const kept = new Set(
        body.fields.filter((field) => field.id).map((field) => BigInt(field.id as number)),
      );
      if ([...kept].some((fieldId) => !existing.some((row) => row.id === fieldId))) {
        throw apiError(400, "field_not_found", "Có trường không thuộc biểu mẫu này.");
      }
      const removed = existing.filter((row) => !kept.has(row.id)).map((row) => row.id);
      if (removed.length > 0) {
        await tx.form_field_values.deleteMany({ where: { form_field_id: { in: removed } } });
        await tx.form_fields.deleteMany({ where: { id: { in: removed } } });
      }
      for (const [index, field] of body.fields.entries()) {
        const data = {
          type: field.type,
          label: field.label,
          name: field.name,
          options: OPTION_TYPES.includes(field.type) ? field.options : null,
          is_required: field.isRequired,
          min_length: field.minLength ?? null,
          max_length: field.maxLength ?? null,
          sort_order: index,
          updated_at: now,
        };
        if (field.id) await tx.form_fields.update({ where: { id: BigInt(field.id) }, data });
        else await tx.form_fields.create({ data: { ...data, form_id: target, created_at: now } });
      }

      // Email nhận thông báo
      const mails = await tx.email_settings.findMany({
        where: { form_id: target },
        select: { id: true },
      });
      const keptMails = new Set(
        body.emailSettings.filter((item) => item.id).map((item) => BigInt(item.id as number)),
      );
      await tx.email_settings.deleteMany({
        where: { id: { in: mails.filter((row) => !keptMails.has(row.id)).map((row) => row.id) } },
      });
      for (const item of body.emailSettings) {
        const data = {
          to_email: item.toEmail,
          from_email: item.fromEmail,
          subject: item.subject,
          additional_headers: item.additionalHeaders,
          message_body: item.messageBody,
          updated_at: now,
        };
        if (item.id && mails.some((row) => row.id === BigInt(item.id as number))) {
          await tx.email_settings.update({ where: { id: BigInt(item.id) }, data });
        } else {
          await tx.email_settings.create({ data: { ...data, form_id: target, created_at: now } });
        }
      }
      return target;
    });
    return this.get(Number(formId));
  }

  async remove(id: number) {
    const form = await this.prisma.forms.findUnique({
      where: { id: BigInt(id) },
      select: { id: true },
    });
    if (!form) throw apiError(404, "form_not_found", "Không tìm thấy biểu mẫu.");
    const formId = form.id;
    await this.prisma.$transaction([
      this.prisma.form_field_values.deleteMany({
        where: { form_submissions: { form_id: formId } },
      }),
      this.prisma.form_submissions.deleteMany({ where: { form_id: formId } }),
      this.prisma.form_fields.deleteMany({ where: { form_id: formId } }),
      this.prisma.form_notifications.deleteMany({ where: { form_id: formId } }),
      this.prisma.email_settings.deleteMany({ where: { form_id: formId } }),
      this.prisma.forms.delete({ where: { id: formId } }),
    ]);
    return { id };
  }

  /* ---------------- Lượt gửi ---------------- */

  async submissions(query: z.infer<typeof submissionsQuery>) {
    const where = {
      ...(query.formId && { form_id: BigInt(query.formId) }),
      ...(query.viewed && { is_viewed: query.viewed === "1" }),
    };
    const [total, rows, unread] = await Promise.all([
      this.prisma.form_submissions.count({ where }),
      this.prisma.form_submissions.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        include: {
          forms: { select: { name: true } },
          users: { select: { full_name: true } },
          form_field_values: {
            include: { form_fields: { select: { label: true, sort_order: true } } },
          },
        },
      }),
      this.prisma.form_submissions.count({ where: { is_viewed: false } }),
    ]);
    return {
      items: rows.map((row) => ({
        id: Number(row.id),
        formId: Number(row.form_id),
        formName: row.forms.name,
        isViewed: row.is_viewed,
        viewedBy: row.users?.full_name ?? null,
        viewedAt: row.viewed_at?.toISOString() ?? null,
        createdAt: row.created_at?.toISOString() ?? null,
        values: [...row.form_field_values]
          .sort((a, b) => (a.form_fields.sort_order ?? 0) - (b.form_fields.sort_order ?? 0))
          .map((value) => ({ label: value.form_fields.label, value: value.value })),
      })),
      total,
      unread,
      page: query.page,
      limit: query.limit,
    };
  }

  async setViewed(user: AuthUser, id: number, viewed: boolean) {
    const found = await this.prisma.form_submissions.findUnique({
      where: { id: BigInt(id) },
      select: { id: true },
    });
    if (!found) throw apiError(404, "submission_not_found", "Không tìm thấy lượt gửi.");
    await this.prisma.form_submissions.update({
      where: { id: found.id },
      data: {
        is_viewed: viewed,
        viewed_by: viewed ? user.id : null,
        viewed_at: viewed ? new Date() : null,
        updated_at: new Date(),
      },
    });
    return { id, isViewed: viewed };
  }

  async removeSubmission(id: number) {
    const found = await this.prisma.form_submissions.findUnique({
      where: { id: BigInt(id) },
      select: { id: true },
    });
    if (!found) throw apiError(404, "submission_not_found", "Không tìm thấy lượt gửi.");
    await this.prisma.$transaction([
      this.prisma.form_field_values.deleteMany({ where: { form_submission_id: found.id } }),
      this.prisma.form_submissions.delete({ where: { id: found.id } }),
    ]);
    return { id };
  }

  /* ---------------- Công khai ---------------- */

  async publicForm(id: number) {
    const form = await this.get(id);
    return {
      id: form.id,
      name: form.name,
      submitButtonText: form.submitButtonText,
      successMessage: form.successMessage,
      errorMessage: form.errorMessage,
      fields: form.fields.map((field) => ({
        type: field.type,
        label: field.label,
        name: field.name,
        options: field.options,
        isRequired: field.isRequired,
        minLength: field.minLength,
        maxLength: field.maxLength,
      })),
    };
  }

  /** Khách gửi biểu mẫu: kiểm tra từng trường như 365sport, lưu giá trị đã bỏ thẻ HTML */
  async submit(
    id: number,
    raw: Record<string, string | string[] | null | undefined>,
    files: Express.Multer.File[] = [],
    ip: string | null = null,
  ) {
    this.submitLimit.consume(String(id), "Có quá nhiều lượt gửi. Vui lòng thử lại sau ít phút.");
    if (ip) {
      this.ipLimit.consume(`${id}:${ip}`, "Bạn gửi quá nhanh. Vui lòng đợi một phút rồi thử lại.");
    }
    const form = await this.prisma.forms.findUnique({
      where: { id: BigInt(id) },
      include: {
        form_fields: { orderBy: [{ sort_order: "asc" }, { id: "asc" }] },
        form_notifications: { take: 1 },
      },
    });
    if (!form) throw apiError(404, "form_not_found", "Không tìm thấy biểu mẫu.");

    const errors: Record<string, string> = {};
    const values: { fieldId: bigint; value: string | null }[] = [];
    for (const field of form.form_fields) {
      if (field.type === "file") {
        const upload = files.find((file) => file.fieldname === field.name);
        if (!upload) {
          if (field.is_required) errors[field.name] = `Vui lòng chọn tệp cho ${field.label}.`;
          values.push({ fieldId: field.id, value: null });
          continue;
        }
        try {
          const saved = await this.files.saveAttachment(upload);
          values.push({ fieldId: field.id, value: `${saved.path}|${saved.name}` });
        } catch (error) {
          errors[field.name] =
            error instanceof Error ? error.message : `Tệp ${field.label} không hợp lệ.`;
        }
        continue;
      }
      const input = raw[field.name];
      const value = stripTags(Array.isArray(input) ? input.join(", ") : (input ?? ""));
      if (!value) {
        if (field.is_required) errors[field.name] = `Vui lòng nhập ${field.label}.`;
        values.push({ fieldId: field.id, value: null });
        continue;
      }
      if (field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        errors[field.name] = `${field.label} chưa đúng định dạng email.`;
      } else if (field.type === "tel" && !/^0[1-9][0-9]{2}([- ]?[0-9]{3}){2}$/.test(value)) {
        errors[field.name] = `${field.label} chưa đúng định dạng số điện thoại.`;
      } else if (OPTION_TYPES.includes(field.type)) {
        const allowed = (field.options ?? "").split("|").map((option) => option.trim());
        if (!value.split(", ").every((part) => allowed.includes(part))) {
          errors[field.name] = `${field.label} có giá trị không hợp lệ.`;
        }
      } else if (value.length > (field.max_length ?? 5000)) {
        errors[field.name] = `${field.label} tối đa ${field.max_length ?? 5000} ký tự.`;
      } else if (field.min_length && value.length < field.min_length) {
        errors[field.name] = `${field.label} tối thiểu ${field.min_length} ký tự.`;
      }
      values.push({ fieldId: field.id, value });
    }
    if (Object.keys(errors).length === 0 && values.every((item) => item.value === null)) {
      errors.form = "Vui lòng điền ít nhất một trường.";
    }
    if (Object.keys(errors).length > 0) {
      throw apiError(422, "validation_failed", Object.values(errors)[0] as string, { errors });
    }

    const now = new Date();
    const submission = await this.prisma.form_submissions.create({
      data: {
        form_id: form.id,
        is_viewed: false,
        created_at: now,
        updated_at: now,
        form_field_values: {
          create: values.map((item) => ({
            form_field_id: item.fieldId,
            value: item.value,
            created_at: now,
            updated_at: now,
          })),
        },
      },
    });
    return {
      message:
        form.form_notifications[0]?.success_message ||
        "Cảm ơn bạn, chúng tôi đã nhận được thông tin.",
      submissionId: Number(submission.id),
    };
  }
}
