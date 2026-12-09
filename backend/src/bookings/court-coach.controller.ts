import { Body, Controller, Delete, Get, Param, Post, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { Kinds, Public } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import {
  CourtCoachService,
  coachBody,
  coachListQuery,
  type CoachSlot,
} from "./court-coach.service.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];
const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});
const zId = new ZodBody(z.coerce.number().int().positive());

/** Khung giờ truyền bằng chuỗi `ngày|giờ bắt đầu|giờ kết thúc` (phút từ 0 giờ), ngăn cách bằng dấu phẩy */
const publicQuery = z.object({
  courtId: z.coerce.number().int().positive(),
  slots: z
    .string()
    .max(2000)
    .optional()
    .transform((value, ctx): CoachSlot[] => {
      if (!value) return [];
      const slots: CoachSlot[] = [];
      for (const part of value.split(",")) {
        const [date, start, end] = part.split("|");
        const startMinute = Number(start);
        const endMinute = Number(end);
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(date ?? "") ||
          !Number.isInteger(startMinute) ||
          !Number.isInteger(endMinute) ||
          endMinute <= startMinute
        ) {
          ctx.addIssue({ code: "custom", message: "Khung giờ không hợp lệ." });
          return z.NEVER;
        }
        slots.push({ date, startMinute, endMinute });
      }
      return slots.slice(0, 50);
    }),
});

/** Huấn luyện viên công khai (như CoachController của 365sport): danh sách theo chi nhánh, bỏ HLV đang bận */
@ApiTags("coaches")
@Public()
@Controller("coaches")
export class CourtCoachPublicController {
  constructor(private readonly coaches: CourtCoachService) {}

  @Get()
  @ApiOperation({ summary: "HLV đang hoạt động của chi nhánh; có `slots` thì bỏ HLV bận giờ đó" })
  list(@Query(new ZodBody(publicQuery)) query: z.infer<typeof publicQuery>) {
    return this.coaches.publicList(query.courtId, query.slots);
  }

  @Get(":id")
  @ApiOperation({ summary: "Hồ sơ một huấn luyện viên" })
  get(@Param("id", zId) id: number) {
    return this.coaches.publicGet(id);
  }
}

/** Quản lý huấn luyện viên; chỉ admin */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/coaches")
export class CourtCoachAdminController {
  constructor(private readonly coaches: CourtCoachService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách huấn luyện viên kèm số đơn đã nhận" })
  list(@Query(new ZodBody(coachListQuery)) query: z.infer<typeof coachListQuery>) {
    return this.coaches.list(query);
  }

  @Get(":id")
  @ApiOperation({ summary: "Chi tiết một huấn luyện viên" })
  get(@Param("id", zId) id: number) {
    return this.coaches.get(id);
  }

  @Post()
  @ApiBody(doc(coachBody))
  @ApiOperation({ summary: "Thêm huấn luyện viên" })
  create(@Body(new ZodBody(coachBody)) body: z.infer<typeof coachBody>) {
    return this.coaches.save(null, body);
  }

  @Put(":id")
  @ApiBody(doc(coachBody))
  @ApiOperation({ summary: "Sửa huấn luyện viên" })
  update(
    @Param("id", zId) id: number,
    @Body(new ZodBody(coachBody)) body: z.infer<typeof coachBody>,
  ) {
    return this.coaches.save(id, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá huấn luyện viên (đã có đơn thì không xoá được)" })
  remove(@Param("id", zId) id: number) {
    return this.coaches.remove(id);
  }
}
