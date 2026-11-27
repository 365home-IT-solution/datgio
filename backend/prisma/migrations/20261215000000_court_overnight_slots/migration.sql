-- Khung giờ qua đêm (giống `over_night` của 365sport): giờ kết thúc tính tiếp từ 0 giờ của ngày bắt đầu và được
-- phép vượt 1440 phút (tối đa 2880 = hết ngày hôm sau). Đơn gắn với ngày bắt đầu; chống trùng giờ tính theo thời điểm
-- tuyệt đối (số ngày * 1440 + phút) nên đơn qua đêm của hôm trước chặn được giờ đầu ngày hôm sau.

ALTER TABLE "court_price_rows" DROP CONSTRAINT IF EXISTS "court_price_rows_time_check";
ALTER TABLE "court_price_rows" ADD CONSTRAINT "court_price_rows_time_check"
  CHECK ("start_minute" >= 0 AND "start_minute" < 1440 AND "end_minute" <= 2880 AND "start_minute" < "end_minute");

ALTER TABLE "court_booking_slots" DROP CONSTRAINT IF EXISTS "court_booking_slots_time_check";
ALTER TABLE "court_booking_slots" ADD CONSTRAINT "court_booking_slots_time_check"
  CHECK ("start_minute" >= 0 AND "start_minute" < 1440 AND "end_minute" <= 2880 AND "start_minute" < "end_minute");
ALTER TABLE "court_booking_slots" DROP CONSTRAINT IF EXISTS "court_booking_slots_no_overlap";
ALTER TABLE "court_booking_slots" ADD CONSTRAINT "court_booking_slots_no_overlap" EXCLUDE USING gist (
  int8range("unit_id", "unit_id", '[]') WITH &&,
  int4range(
    (("slot_date" - DATE '2000-01-01') * 1440 + "start_minute"),
    (("slot_date" - DATE '2000-01-01') * 1440 + "end_minute")
  ) WITH &&
) WHERE ("status" = 'active');

ALTER TABLE "court_slot_holds" DROP CONSTRAINT IF EXISTS "court_slot_holds_time_check";
ALTER TABLE "court_slot_holds" ADD CONSTRAINT "court_slot_holds_time_check"
  CHECK ("start_minute" >= 0 AND "start_minute" < 1440 AND "end_minute" <= 2880 AND "start_minute" < "end_minute");
ALTER TABLE "court_slot_holds" DROP CONSTRAINT IF EXISTS "court_slot_holds_no_overlap";
ALTER TABLE "court_slot_holds" ADD CONSTRAINT "court_slot_holds_no_overlap" EXCLUDE USING gist (
  int8range("unit_id", "unit_id", '[]') WITH &&,
  int4range(
    (("slot_date" - DATE '2000-01-01') * 1440 + "start_minute"),
    (("slot_date" - DATE '2000-01-01') * 1440 + "end_minute")
  ) WITH &&
);
