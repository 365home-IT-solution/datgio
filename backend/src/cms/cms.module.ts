import { Module } from "@nestjs/common";
import {
  CmsFaqsController,
  CmsFormsController,
  CmsMenusController,
  CmsPagesController,
  CmsPublicController,
  CmsSubmissionsController,
} from "./cms.controller.js";
import { CmsContentService } from "./cms-content.service.js";
import { CmsFormsService } from "./cms-forms.service.js";
import { CmsMenusService } from "./cms-menus.service.js";

/** Nội dung website (như các module Menu, Form, QA, Page của 365sport): menu, biểu mẫu, hỏi đáp, trang tĩnh */
@Module({
  controllers: [
    CmsPublicController,
    CmsMenusController,
    CmsFormsController,
    CmsSubmissionsController,
    CmsFaqsController,
    CmsPagesController,
  ],
  providers: [CmsMenusService, CmsFormsService, CmsContentService],
})
export class CmsModule {}
