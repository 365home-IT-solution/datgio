import { Body, Controller, Delete, Get, Param, Patch, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../rooms/values.js";
import { BankAccountsService, bankAccountBody } from "./bank-accounts.service.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];

const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});

/** Tài khoản ngân hàng nhận tiền chuyển khoản (VietQR) của đối tác, cho admin */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/bank-accounts")
export class BankAccountsAdminController {
  constructor(private readonly accounts: BankAccountsService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách tài khoản ngân hàng của các đối tác" })
  list() {
    return this.accounts.list();
  }

  @Post()
  @ApiBody(doc(bankAccountBody))
  @ApiOperation({ summary: "Thêm tài khoản ngân hàng cho đối tác" })
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(bankAccountBody)) body: z.infer<typeof bankAccountBody>,
  ) {
    return this.accounts.create(user.id, body);
  }

  @Patch(":id")
  @ApiBody(doc(bankAccountBody))
  @ApiOperation({ summary: "Sửa hoặc bật tắt tài khoản ngân hàng" })
  update(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(bankAccountBody)) body: z.infer<typeof bankAccountBody>,
  ) {
    return this.accounts.update(user.id, id, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá tài khoản ngân hàng (đã có giao dịch liên kết thì chỉ tắt được)" })
  remove(@Param("id", new ZodBody(zId)) id: number) {
    return this.accounts.remove(id);
  }
}
