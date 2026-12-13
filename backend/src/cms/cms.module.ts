import { Module } from "@nestjs/common";
import { MediaModule } from "../media/media.module.js";
import {
  CmsCompaniesController,
  CmsFaqsController,
  CmsFootersController,
  CmsFormsController,
  CmsMenusController,
  CmsPagesController,
  CmsPublicController,
  CmsSubmissionsController,
} from "./cms.controller.js";
import { CmsCompanyService } from "./cms-company.service.js";
import { CmsContentService } from "./cms-content.service.js";
import { CmsFormsService } from "./cms-forms.service.js";
import { CmsMenusService } from "./cms-menus.service.js";

/** Nội dung website (như các module Menu, Form, QA, Page của 365sport): menu, biểu mẫu, hỏi đáp, trang tĩnh */
@Module({
  imports: [MediaModule],
  controllers: [
    CmsPublicController,
    CmsMenusController,
    CmsFormsController,
    CmsSubmissionsController,
    CmsFaqsController,
    CmsPagesController,
    CmsCompaniesController,
    CmsFootersController,
  ],
  providers: [CmsCompanyService, CmsMenusService, CmsFormsService, CmsContentService],
})
export class CmsModule {}
