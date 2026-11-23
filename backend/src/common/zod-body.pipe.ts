import { Injectable, type PipeTransform } from "@nestjs/common";
import type { z } from "zod";
import { apiError } from "./errors.js";

/** Kiểm tra body bằng zod: `@Body(new ZodBody(schema)) body: z.infer<typeof schema>` */
@Injectable()
export class ZodBody<T extends z.ZodType> implements PipeTransform<unknown, z.infer<T>> {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.infer<T> {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      const first = result.error.issues[0];
      throw apiError(400, "invalid_body", first?.message ?? "Dữ liệu gửi lên không hợp lệ.", {
        field: first?.path.join("."),
      });
    }
    return result.data;
  }
}
