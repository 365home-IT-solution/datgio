import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Ip,
  Param,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds, Public } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../common/values.js";
import {
  PartnerContractsService,
  renewBody,
  shareBody,
  shareViewQuery,
  signBody,
  terminateBody,
  termsBody,
  versionBody,
} from "./partner-contracts.service.js";

const uuid = new ZodBody(z.string().uuid());

/** Hợp đồng của đối tác: điều khoản, phiên bản, ký, gia hạn, chấm dứt, đường dẫn chia sẻ (admin) */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/partner-profiles/:id/contract")
export class PartnerContractsAdminController {
  constructor(private readonly contracts: PartnerContractsService) {}

  @Get()
  @ApiOperation({ summary: "Điều khoản, các phiên bản và đường dẫn chia sẻ của hợp đồng" })
  get(@Param("id", uuid) id: string) {
    return this.contracts.get(id);
  }

  @Put()
  @ApiOperation({ summary: "Lưu điều khoản hợp đồng" })
  saveTerms(
    @Param("id", uuid) id: string,
    @Body(new ZodBody(termsBody)) body: z.infer<typeof termsBody>,
  ) {
    return this.contracts.saveTerms(id, body);
  }

  @Post("versions")
  @ApiOperation({ summary: "Tạo phiên bản hợp đồng (kèm mã băm nội dung và đường dẫn ký)" })
  createVersion(
    @CurrentUser() user: AuthUser,
    @Param("id", uuid) id: string,
    @Body(new ZodBody(versionBody)) body: z.infer<typeof versionBody>,
  ) {
    return this.contracts.createVersion(user, id, body);
  }

  @Post("versions/:versionId/platform-sign")
  @ApiOperation({ summary: "Nền tảng ký phiên bản đã được đối tác xác nhận" })
  platformSign(
    @CurrentUser() user: AuthUser,
    @Param("id", uuid) id: string,
    @Param("versionId", new ZodBody(zId)) versionId: number,
    @Ip() ip: string,
    @Headers("user-agent") ua?: string,
  ) {
    return this.contracts.platformSign(user, id, versionId, ip ?? null, ua ?? null);
  }

  @Post("versions/:versionId/share-links")
  @ApiOperation({ summary: "Tạo đường dẫn chia sẻ có hạn, mật khẩu và giới hạn lượt xem" })
  createShare(
    @CurrentUser() user: AuthUser,
    @Param("id", uuid) id: string,
    @Param("versionId", new ZodBody(zId)) versionId: number,
    @Body(new ZodBody(shareBody)) body: z.infer<typeof shareBody>,
  ) {
    return this.contracts.createShare(user, id, versionId, body);
  }

  @Delete("share-links/:linkId")
  @ApiOperation({ summary: "Thu hồi đường dẫn chia sẻ" })
  revokeShare(
    @CurrentUser() user: AuthUser,
    @Param("id", uuid) id: string,
    @Param("linkId", new ZodBody(zId)) linkId: number,
  ) {
    return this.contracts.revokeShare(user, id, linkId);
  }

  @Post("renew")
  @ApiOperation({ summary: "Gia hạn hợp đồng thêm số tháng" })
  renew(
    @CurrentUser() user: AuthUser,
    @Param("id", uuid) id: string,
    @Body(new ZodBody(renewBody)) body: z.infer<typeof renewBody>,
  ) {
    return this.contracts.renew(user, id, body);
  }

  @Post("terminate")
  @ApiOperation({ summary: "Chấm dứt hợp đồng kèm lý do" })
  terminate(
    @CurrentUser() user: AuthUser,
    @Param("id", uuid) id: string,
    @Body(new ZodBody(terminateBody)) body: z.infer<typeof terminateBody>,
  ) {
    return this.contracts.terminate(user, id, body);
  }
}

/** Đối tác xem và xác nhận ký, hoặc xem qua đường dẫn chia sẻ (không cần đăng nhập, có giới hạn tần suất) */
@ApiTags("public")
@Public()
@Throttle({ default: { limit: 30, ttl: 60_000 } })
@Controller("public/contracts")
export class PartnerContractsPublicController {
  constructor(private readonly contracts: PartnerContractsService) {}

  @Get("sign/:token")
  @ApiOperation({ summary: "Nội dung hợp đồng cần ký theo đường dẫn ký" })
  signingView(@Param("token") token: string) {
    return this.contracts.signingView(token);
  }

  @Post("sign/:token")
  @ApiOperation({ summary: "Đối tác xác nhận ký (ghi tên, IP, trình duyệt, mã băm nội dung)" })
  sign(
    @Param("token") token: string,
    @Body(new ZodBody(signBody)) body: z.infer<typeof signBody>,
    @Ip() ip: string,
    @Headers("user-agent") ua?: string,
  ) {
    return this.contracts.partnerSign(token, body, ip ?? null, ua ?? null);
  }

  @Get("share/:token")
  @ApiOperation({ summary: "Xem hợp đồng qua đường dẫn chia sẻ (mật khẩu nếu có)" })
  share(
    @Param("token") token: string,
    @Query(new ZodBody(shareViewQuery)) query: z.infer<typeof shareViewQuery>,
    @Ip() ip: string,
    @Headers("user-agent") ua?: string,
  ) {
    return this.contracts.shareView(token, query.password, ip ?? null, ua ?? null);
  }
}
