-- Cách thu tiền đặt sân của đối tác (như `payment_method_preference` của 365sport):
-- payos | bank_transfer_sepay | bank_transfer_manual | bank_transfer (giá trị cũ).
-- NULL = chưa chọn: dùng tài khoản ngân hàng nếu có, không thì PayOS.
ALTER TABLE "partners" ADD COLUMN "payment_method_preference" VARCHAR(30);
