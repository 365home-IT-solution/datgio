import { Body, Controller, Get, Param, Post, Query, Res, StreamableFile } from "@nestjs/common";
import type { Response } from "express";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../common/values.js";
import {
  CourtInvoicesService,
  invoiceBody,
  invoiceIssueBody,
  invoiceListQuery,
  invoiceRejectBody,
} from "./court-invoices.service.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];

const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});

/** Yêu cầu hoá đơn VAT của khách đã đăng nhập (như `InvoiceRequestController` của 365sport) */
@ApiTags("court-invoices")
@ApiBearerAuth()
@Kinds("customer")
@Controller()
export class CourtInvoicesController {
  constructor(private readonly invoices: CourtInvoicesService) {}

  @Get("court-invoices")
  @ApiOperation({ summary: "Các yêu cầu hoá đơn của tôi" })
  mine(@CurrentUser() user: AuthUser) {
    return this.invoices.mine(user);
  }

  @Get("court-invoices/:id/file")
  @ApiOperation({ summary: "Tải tệp hoá đơn đã xuất của tôi (PDF, XML hoặc ảnh)" })
  async file(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(zId)) id: number,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { buffer, mime, filename } = await this.invoices.fileOf(user, id);
    res.set({
      "Content-Type": mime,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    return new StreamableFile(buffer);
  }

  @Get("court-bookings/:code/invoice")
  @ApiOperation({ summary: "Yêu cầu hoá đơn của một đơn của tôi (404 khi chưa có)" })
  forBooking(@CurrentUser() user: AuthUser, @Param("code") code: string) {
    return this.invoices.forBooking(user, code);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post("court-bookings/:code/invoice")
  @ApiBody(doc(invoiceBody))
  @ApiOperation({
    summary: "Gửi yêu cầu xuất hoá đơn VAT cho đơn đã thanh toán",
    description:
      "Mỗi đơn một yêu cầu (409 nếu đã có); yêu cầu bị từ chối thì gửi lại được trên cùng đơn.",
  })
  request(
    @CurrentUser() user: AuthUser,
    @Param("code") code: string,
    @Body(new ZodBody(invoiceBody)) body: z.infer<typeof invoiceBody>,
  ) {
    return this.invoices.request(user, code, body);
  }
}

/** Duyệt yêu cầu hoá đơn VAT (chỉ admin): xuất hoặc từ chối yêu cầu đang chờ, khách được báo */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/court-invoices")
export class CourtInvoicesAdminController {
  constructor(private readonly invoices: CourtInvoicesService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách yêu cầu hoá đơn (lọc theo trạng thái), kèm số đang chờ" })
  list(@Query(new ZodBody(invoiceListQuery)) query: z.infer<typeof invoiceListQuery>) {
    return this.invoices.list(query);
  }

  @Post(":id/issue")
  @ApiBody(doc(invoiceIssueBody))
  @ApiOperation({ summary: "Xuất hoá đơn: nhập số hoá đơn (và đường dẫn tệp), báo khách" })
  issue(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(invoiceIssueBody)) body: z.infer<typeof invoiceIssueBody>,
  ) {
    return this.invoices.issue(user, id, body);
  }

  @Post(":id/reject")
  @ApiBody(doc(invoiceRejectBody))
  @ApiOperation({ summary: "Từ chối yêu cầu kèm lý do, báo khách (khách gửi lại được)" })
  reject(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(invoiceRejectBody)) body: z.infer<typeof invoiceRejectBody>,
  ) {
    return this.invoices.reject(user, id, body);
  }
}
