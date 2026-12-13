import {
  Body,
  Controller,
  Delete,
  Get,
  Ip,
  Param,
  Post,
  Put,
  Query,
  UploadedFiles,
  UseInterceptors,
} from "@nestjs/common";
import { AnyFilesInterceptor } from "@nestjs/platform-express";
import { memoryStorage } from "multer";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds, Public } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../common/values.js";
import { CmsCompanyService } from "./cms-company.service.js";
import { CmsContentService } from "./cms-content.service.js";
import { CmsFormsService } from "./cms-forms.service.js";
import { CmsMenusService } from "./cms-menus.service.js";
import {
  businessBody,
  faqBody,
  footerBody,
  formBody,
  menuBody,
  menuItemsBody,
  pageBody,
  searchQuery,
  submissionsQuery,
  submitBody,
} from "./cms.schemas.js";

type Search = z.infer<typeof searchQuery>;
const idPipe = () => new ZodBody(zId);

/** Menu, biểu mẫu và hỏi đáp cho website, app (không cần đăng nhập) */
@ApiTags("public")
@Public()
@Controller("public")
export class CmsPublicController {
  constructor(
    private readonly menus: CmsMenusService,
    private readonly forms: CmsFormsService,
    private readonly content: CmsContentService,
    private readonly company: CmsCompanyService,
  ) {}

  @Get("footer")
  @ApiOperation({
    summary: "Chân trang đang bật (cột công ty, menu đã dựng sẵn); chưa bật thì null",
  })
  footer() {
    return this.company.publicFooter();
  }

  @Get("menus/:location")
  @ApiOperation({ summary: "Menu theo vị trí (header, footer...), dạng cây" })
  menu(@Param("location") location: string) {
    return this.menus.publicMenu(location);
  }

  @Get("forms/:id")
  @ApiOperation({ summary: "Định nghĩa các trường để dựng biểu mẫu" })
  form(@Param("id", idPipe()) formId: number) {
    return this.forms.publicForm(formId);
  }

  @Post("forms/:id/submit")
  @UseInterceptors(
    AnyFilesInterceptor({
      storage: memoryStorage(),
      // +1 byte để dịch vụ báo lỗi tiếng Việt khi tệp vượt 10 MB
      limits: { fileSize: 10 * 1024 * 1024 + 1, files: 5, fields: 50 },
    }),
  )
  @ApiOperation({
    summary: "Gửi biểu mẫu: { tên_trường: giá_trị }, hoặc multipart khi có trường tệp đính kèm",
    description:
      "Tệp: PDF, ảnh, Excel, Word, tối đa 10 MB (lưu riêng tư). Mỗi IP tối đa 10 lần mỗi phút cho một biểu mẫu.",
  })
  submit(
    @Param("id", idPipe()) formId: number,
    @Body(new ZodBody(submitBody)) body: z.infer<typeof submitBody>,
    @UploadedFiles() files: Express.Multer.File[] | undefined,
    @Ip() ip: string,
  ) {
    return this.forms.submit(formId, body, files ?? [], ip);
  }

  @Get("faqs/:slug")
  @ApiOperation({ summary: "Bộ hỏi đáp đã xuất bản" })
  faq(@Param("slug") slug: string) {
    return this.content.publicFaq(slug);
  }
}

@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/cms-menus")
export class CmsMenusController {
  constructor(private readonly menus: CmsMenusService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách menu" })
  list(@Query(new ZodBody(searchQuery)) query: Search) {
    return this.menus.list(query);
  }

  @Get(":id")
  @ApiOperation({ summary: "Chi tiết menu kèm cây mục" })
  get(@Param("id", idPipe()) menuId: number) {
    return this.menus.get(menuId);
  }

  @Post()
  @ApiOperation({ summary: "Tạo menu (tên, hiển thị, vị trí)" })
  create(@Body(new ZodBody(menuBody)) body: z.infer<typeof menuBody>) {
    return this.menus.save(null, body);
  }

  @Put(":id")
  @ApiOperation({ summary: "Sửa menu" })
  update(
    @Param("id", idPipe()) menuId: number,
    @Body(new ZodBody(menuBody)) body: z.infer<typeof menuBody>,
  ) {
    return this.menus.save(menuId, body);
  }

  @Put(":id/items")
  @ApiOperation({ summary: "Lưu toàn bộ cây mục của menu" })
  items(
    @Param("id", idPipe()) menuId: number,
    @Body(new ZodBody(menuItemsBody)) body: z.infer<typeof menuItemsBody>,
  ) {
    return this.menus.saveItems(menuId, body.items);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá menu chưa gắn vị trí" })
  remove(@Param("id", idPipe()) menuId: number) {
    return this.menus.remove(menuId);
  }
}

@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/cms-forms")
export class CmsFormsController {
  constructor(private readonly forms: CmsFormsService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách biểu mẫu" })
  list(@Query(new ZodBody(searchQuery)) query: Search) {
    return this.forms.list(query);
  }

  @Get(":id")
  @ApiOperation({ summary: "Chi tiết biểu mẫu: trường, thông báo, email nhận" })
  get(@Param("id", idPipe()) formId: number) {
    return this.forms.get(formId);
  }

  @Post()
  @ApiOperation({ summary: "Tạo biểu mẫu" })
  create(@Body(new ZodBody(formBody)) body: z.infer<typeof formBody>) {
    return this.forms.save(null, body);
  }

  @Put(":id")
  @ApiOperation({ summary: "Sửa biểu mẫu" })
  update(
    @Param("id", idPipe()) formId: number,
    @Body(new ZodBody(formBody)) body: z.infer<typeof formBody>,
  ) {
    return this.forms.save(formId, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá biểu mẫu cùng các lượt gửi" })
  remove(@Param("id", idPipe()) formId: number) {
    return this.forms.remove(formId);
  }
}

@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/cms-form-submissions")
export class CmsSubmissionsController {
  constructor(private readonly forms: CmsFormsService) {}

  @Get()
  @ApiOperation({ summary: "Lượt gửi biểu mẫu, lọc theo biểu mẫu và đã xem" })
  list(@Query(new ZodBody(submissionsQuery)) query: z.infer<typeof submissionsQuery>) {
    return this.forms.submissions(query);
  }

  @Put(":id/viewed")
  @ApiOperation({ summary: "Đánh dấu đã xem hoặc chưa xem" })
  viewed(
    @CurrentUser() user: AuthUser,
    @Param("id", idPipe()) submissionId: number,
    @Body(new ZodBody(z.object({ viewed: z.boolean() }))) body: { viewed: boolean },
  ) {
    return this.forms.setViewed(user, submissionId, body.viewed);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá lượt gửi" })
  remove(@Param("id", idPipe()) submissionId: number) {
    return this.forms.removeSubmission(submissionId);
  }
}

@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/cms-faqs")
export class CmsFaqsController {
  constructor(private readonly content: CmsContentService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách bộ hỏi đáp" })
  list(@Query(new ZodBody(searchQuery)) query: Search) {
    return this.content.faqs(query);
  }

  @Post()
  @ApiOperation({ summary: "Tạo bộ hỏi đáp" })
  create(@Body(new ZodBody(faqBody)) body: z.infer<typeof faqBody>) {
    return this.content.saveFaq(null, body);
  }

  @Put(":id")
  @ApiOperation({ summary: "Sửa bộ hỏi đáp" })
  update(
    @Param("id", idPipe()) faqId: number,
    @Body(new ZodBody(faqBody)) body: z.infer<typeof faqBody>,
  ) {
    return this.content.saveFaq(faqId, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá bộ hỏi đáp" })
  remove(@Param("id", idPipe()) faqId: number) {
    return this.content.removeFaq(faqId);
  }
}

@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/cms-pages")
export class CmsPagesController {
  constructor(private readonly content: CmsContentService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách trang tĩnh" })
  list(@Query(new ZodBody(searchQuery)) query: Search) {
    return this.content.pages(query);
  }

  @Get("options")
  @ApiOperation({ summary: "Trang để chọn khi gắn vào mục menu" })
  options() {
    return this.content.pageOptions();
  }

  @Post()
  @ApiOperation({ summary: "Tạo trang" })
  create(@Body(new ZodBody(pageBody)) body: z.infer<typeof pageBody>) {
    return this.content.savePage(null, body);
  }

  @Put(":id")
  @ApiOperation({ summary: "Sửa tiêu đề trang" })
  update(
    @Param("id", idPipe()) pageId: number,
    @Body(new ZodBody(pageBody)) body: z.infer<typeof pageBody>,
  ) {
    return this.content.savePage(pageId, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá trang chưa có khối nội dung" })
  remove(@Param("id", idPipe()) pageId: number) {
    return this.content.removePage(pageId);
  }
}

@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/cms-companies")
export class CmsCompaniesController {
  constructor(private readonly company: CmsCompanyService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách công ty" })
  list(@Query(new ZodBody(searchQuery)) query: Search) {
    return this.company.listBusinesses(query);
  }

  @Get("options")
  @ApiOperation({ summary: "Công ty để chọn trong cột chân trang" })
  options() {
    return this.company.businessOptions();
  }

  @Post()
  @ApiOperation({ summary: "Thêm công ty" })
  create(@Body(new ZodBody(businessBody)) body: z.infer<typeof businessBody>) {
    return this.company.saveBusiness(null, body);
  }

  @Put(":id")
  @ApiOperation({ summary: "Sửa công ty" })
  update(
    @Param("id", idPipe()) id: number,
    @Body(new ZodBody(businessBody)) body: z.infer<typeof businessBody>,
  ) {
    return this.company.saveBusiness(id, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá công ty chưa dùng trong chân trang" })
  remove(@Param("id", idPipe()) id: number) {
    return this.company.removeBusiness(id);
  }
}

@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/cms-footers")
export class CmsFootersController {
  constructor(private readonly company: CmsCompanyService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách chân trang" })
  list() {
    return this.company.listFooters();
  }

  @Get(":id")
  @ApiOperation({ summary: "Chi tiết chân trang kèm các cột" })
  get(@Param("id", idPipe()) id: number) {
    return this.company.getFooter(id);
  }

  @Post()
  @ApiOperation({ summary: "Tạo chân trang" })
  create(@Body(new ZodBody(footerBody)) body: z.infer<typeof footerBody>) {
    return this.company.saveFooter(null, body);
  }

  @Put(":id")
  @ApiOperation({ summary: "Sửa chân trang (thay toàn bộ cột)" })
  update(
    @Param("id", idPipe()) id: number,
    @Body(new ZodBody(footerBody)) body: z.infer<typeof footerBody>,
  ) {
    return this.company.saveFooter(id, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá chân trang" })
  remove(@Param("id", idPipe()) id: number) {
    return this.company.removeFooter(id);
  }
}
