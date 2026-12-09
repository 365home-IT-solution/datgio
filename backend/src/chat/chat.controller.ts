import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import {
  ChatService,
  conversationsQuery,
  sendBody,
  statusBody,
  threadQuery,
} from "./chat.service.js";

/** Tin nhắn chăm sóc khách của quản trị */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/customer-chat")
export class ChatAdminController {
  constructor(private readonly chat: ChatService) {}

  @Get()
  @ApiOperation({
    summary: "Danh sách cuộc trò chuyện, mới nhất trước; lọc chưa đọc, tìm theo khách",
  })
  list(@Query(new ZodBody(conversationsQuery)) query: z.infer<typeof conversationsQuery>) {
    return this.chat.conversations(query);
  }

  @Get(":id")
  @ApiOperation({
    summary: "Một kênh của cuộc trò chuyện (chung hoặc theo đơn) và đánh dấu tin của khách đã đọc",
  })
  thread(
    @Param("id") id: string,
    @Query(new ZodBody(threadQuery)) query: z.infer<typeof threadQuery>,
  ) {
    return this.chat.thread(id, query);
  }

  @Post(":id/messages")
  @ApiOperation({ summary: "Gửi tin nhắn cho khách" })
  send(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Body(new ZodBody(sendBody)) body: z.infer<typeof sendBody>,
  ) {
    return this.chat.send(user, id, body);
  }

  @Put(":id/status")
  @ApiOperation({ summary: "Đóng hoặc mở lại cuộc trò chuyện" })
  status(@Param("id") id: string, @Body(new ZodBody(statusBody)) body: z.infer<typeof statusBody>) {
    return this.chat.setStatus(id, body.status);
  }
}

const customerThreadQuery = z.object({
  orderCode: z.string().trim().max(50).optional(),
  beforeId: threadQuery.shape.beforeId,
  limit: threadQuery.shape.limit,
});
const customerSendBody = sendBody;

/** Khách nhắn tin cho quản trị */
@ApiTags("chat")
@ApiBearerAuth()
@Kinds("customer")
@Controller("chat")
export class ChatCustomerController {
  constructor(private readonly chat: ChatService) {}

  @Get()
  @ApiOperation({
    summary: "Mở chat (tạo nếu chưa có) và lấy tin mới nhất; ?orderCode= cho kênh của đơn",
  })
  thread(
    @CurrentUser() user: AuthUser,
    @Query(new ZodBody(customerThreadQuery)) query: z.infer<typeof customerThreadQuery>,
  ) {
    return this.chat.customerThread(user, query);
  }

  @Post("messages")
  @ApiOperation({ summary: "Khách gửi tin nhắn" })
  send(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(customerSendBody)) body: z.infer<typeof customerSendBody>,
  ) {
    return this.chat.customerSend(user, body);
  }

  @Post("read")
  @HttpCode(200)
  @ApiOperation({ summary: "Khách đã đọc hết tin của quản trị" })
  read(@CurrentUser() user: AuthUser) {
    return this.chat.customerRead(user);
  }
}
