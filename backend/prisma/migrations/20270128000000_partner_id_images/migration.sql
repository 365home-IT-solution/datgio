-- Ảnh CCCD hai mặt của người đại diện đối tác (đường dẫn tệp riêng tư, như ảnh CCCD của khách)
ALTER TABLE "partners"
  ADD COLUMN "representative_id_front" VARCHAR(255),
  ADD COLUMN "representative_id_back" VARCHAR(255);
