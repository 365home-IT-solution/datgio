-- Tài liệu của đối tác (ảnh thẻ ngân hàng, tài liệu xác minh doanh nghiệp, tệp hợp đồng đã ký): tệp riêng tư, chỉ lưu đường dẫn
CREATE TABLE "partner_documents" (
  "id" BIGSERIAL PRIMARY KEY,
  "partner_id" UUID NOT NULL,
  "kind" VARCHAR(20) NOT NULL,
  "name" VARCHAR(255) NOT NULL,
  "path" VARCHAR(255) NOT NULL,
  "uploaded_by" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "partner_documents_kind_check" CHECK ("kind" IN ('bank_card', 'verification', 'contract')),
  CONSTRAINT "partner_documents_partner_id_foreign" FOREIGN KEY ("partner_id") REFERENCES "partners"("id") ON DELETE CASCADE ON UPDATE RESTRICT
);
CREATE INDEX "partner_documents_partner_id_index" ON "partner_documents"("partner_id");
