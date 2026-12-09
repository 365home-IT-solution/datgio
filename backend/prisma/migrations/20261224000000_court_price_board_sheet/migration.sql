-- Bộ giá riêng của bảng giá nâng cao (tạo từ mẫu giá như `create-board` của 365sport): giá từng khung giờ thay giá của sân
-- chơi trong những ngày bảng thắng. Bảng không có dòng nào ở đây thì chỉ điều chỉnh theo % hoặc số tiền.
CREATE TABLE IF NOT EXISTS "court_price_board_prices" (
  "board_id"     bigint NOT NULL,
  "time_slot_id" bigint NOT NULL,
  "price"        bigint NOT NULL,
  PRIMARY KEY ("board_id", "time_slot_id"),
  CONSTRAINT "court_price_board_prices_board_foreign" FOREIGN KEY ("board_id") REFERENCES "court_price_boards" ("id") ON DELETE CASCADE,
  CONSTRAINT "court_price_board_prices_slot_foreign" FOREIGN KEY ("time_slot_id") REFERENCES "court_time_slots" ("id") ON DELETE CASCADE,
  CONSTRAINT "court_price_board_prices_price_check" CHECK ("price" >= 0)
);
