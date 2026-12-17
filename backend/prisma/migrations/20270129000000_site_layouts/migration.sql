-- Bố cục các trang của website khách do admin cấu hình (hiện chỉ trang chủ): danh sách khối theo thứ tự, bật hoặc tắt
CREATE TABLE "site_layouts" (
  "page" VARCHAR(50) NOT NULL,
  "sections" JSONB NOT NULL,
  "updated_by" UUID,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "site_layouts_pkey" PRIMARY KEY ("page")
);
