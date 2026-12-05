import { Module } from "@nestjs/common";
import { ChatAdminController, ChatCustomerController } from "./chat.controller.js";
import { ChatService } from "./chat.service.js";

/** Tin nhắn giữa khách và quản trị (như module chat của 365sport) */
@Module({
  controllers: [ChatAdminController, ChatCustomerController],
  providers: [ChatService],
})
export class ChatModule {}
