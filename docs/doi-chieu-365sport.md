# Đối chiếu datgio với 365sport-cms

Kết quả rà soát ngày 10/12/2026 (bổ sung ngày 18/12/2026) giữa luồng khách và luồng admin của datgio với dự án gốc 365sport-cms. Quy tắc: mọi luồng
phải giống 365sport 100%; tính năng datgio có thêm mà 365sport không có ở web thì giữ nguyên. Kết luận dựa trên đọc mã hai
phía; nhóm F (18/12) có kiểm tra thêm trên trình duyệt cho phần đã sửa. Cột "Trạng thái" cập nhật khi sửa xong (PR đã merge vào `dev`).

## Khớp (đã đối chiếu)

Giới hạn đặt theo IP (3 đơn chờ, 20 giây); tính giá (khuyến mãi, giảm cả ngày, giảm theo số khung, mã giảm giá %, trước tiền
sau); mã riêng theo khách; trả lượt mã khi đơn hết hạn; gói nhiều buổi cho khách đăng nhập; huấn luyện viên; biên lai chuyển
khoản; bản đồ; huỷ đơn (mốc hoàn, 70% mặc định, chỉ gửi yêu cầu); đổi giờ (1 lần, 6 giờ); nhận sân (30 phút, mã); OTP và mật
khẩu; duyệt huỷ, hoàn tiền, thu tiền, QR, thời tiết; đối soát (sau khi hết tháng); hoá đơn; báo cáo; mã giảm giá, gói buổi,
huấn luyện viên, doanh nghiệp, kho, banner, popup, form, cài đặt, sao lưu, gói đối tác (kỳ, nhắc hạn, khoá 402).

## Nhóm A: lỗi chức năng và link cũ (khách)

| #   | Điểm lệch                                                                                                                   | Trạng thái |
| --- | --------------------------------------------------------------------------------------------------------------------------- | ---------- |
| A1  | Đơn chưa thanh toán: giao diện hiện nút Huỷ nhưng backend báo 409 (365sport không có nút)                                   | xong       |
| A2  | Thông báo "chưa đọc" không giảm (hàm đánh dấu đã đọc không được gọi), chỉ hiện 8 thông báo, không có "đọc tất cả"           | xong       |
| A3  | Link cũ của 365sport 404: `/thong-tin-dat-phong/{code}`, `/bai-viet/{slug}`, `/quy-nhom/{code}`, `/lam-doi-tac`, `/dang-ky` | xong       |
| A4  | Comment "15 phút" trong code đặt sân không khớp hằng số 60 phút                                                             | xong       |

## Nhóm B: đặt sân và thanh toán (khách)

| #                            | Điểm lệch                                                                                                                                                       | Trạng thái                                                                                                                    |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| B1                           | Hạn giữ chỗ và cách thanh toán: PayOS 15 phút và chuyển thẳng sang PayOS; chuyển khoản 60 phút; PayOS lỗi tự chuyển khoản; mỗi đối tác một phương thức hiệu lực | xong                                                                                                                          |
| B2                           | Không có trang kết quả PayOS (thành công, huỷ, đối chiếu trạng thái khi quay lại)                                                                               | xong                                                                                                                          |
| B3                           | `/s/` còn là trang tìm chỗ ở homestay; route homestay cũ (`/booking/[id]`, `/ticket-booking`, ...) vẫn mở                                                       | xong (đã dọn mã homestay, #428)                                                                                               |
| B4                           | Giảm giá khách quen (đơn thứ 2, thứ 3 trở đi, đối tác ghi đè %); dòng "Giảm giá khách quen" ở xác nhận đặt lịch                                                 | xong                                                                                                                          |
| B5                           | Mua gói nhiều buổi ngay trên trang sân; khách vãng lai mua và dùng gói theo số điện thoại                                                                       | xong                                                                                                                          |
| B6                           | Tách "Thuê vật tư" (gắn kho, hiện "Còn N", khoá khi hết) khỏi "Thêm dịch vụ"                                                                                    | xong                                                                                                                          |
| B7                           | Một đơn chỉ gồm một sân chơi (bấm ô sân khác bị bỏ qua)                                                                                                         | chưa                                                                                                                          |
| B8                           | Lưới giờ: cửa sổ 15 ngày, hôm qua còn đặt được đến 07:30, nút Sau dừng ở ngày cuối                                                                              | chưa (không sao chép quy tắc 07:30, xem ghi chú)                                                                              |
| B9                           | Thông báo trùng khung giờ nêu tên, SĐT che, trạng thái; lỗi mã giảm giá tách theo lý do                                                                         | cố ý khác: không lộ tên, số điện thoại khách khác                                                                             |
| B10                          | Xác nhận đặt lịch: popup chi tiết huấn luyện viên, khối chuyển khoản, lưu ý, nhãn "Xác nhận dùng gói"                                                           | chưa                                                                                                                          |
| B11                          | Lưới giờ: chú thích đủ (đang tư vấn, khuyến mãi, chờ thanh toán), thu phóng cột; lịch trang chủ lọc theo tỉnh                                                   | một phần (chú thích "Đang giảm giá" xong #486; đang tư vấn, chờ thanh toán, thu phóng cột, lịch trang chủ lọc theo tỉnh chưa) |
| B12                          | Chi tiết đơn công khai theo mã (`/thong-tin-dat-phong/{code}`) cho khách vãng lai, không bắt SĐT                                                                | xong                                                                                                                          |
| B13                          | Đánh giá tính theo từng sân (datgio theo chi nhánh)                                                                                                             | giữ theo chi nhánh (chủ ý)                                                                                                    |
| Ghi chú quyết định (nhóm B): |

- B8: quy tắc "hôm qua vẫn đặt được đến 07:30" của 365sport cho đặt cả khung đã qua; datgio tính theo giờ kết thúc thật của từng khung (đúng cả khung qua đêm) nên không sao chép. Giới hạn 31 ngày của lưới chưa làm.
- B9: không nêu tên và số điện thoại của khách đã đặt trong thông báo trùng giờ (quyền riêng tư).
- B12: trang xem đơn công khai che tên và số điện thoại người đặt.
- B13: đánh giá giữ theo chi nhánh (khách chọn chi nhánh khi đặt); 365sport đánh giá theo từng sân nhưng chỉ ở API app.

## Nhóm C: tài khoản và nội dung (khách)

| #   | Điểm lệch                                                                                  | Trạng thái                                                                                                              |
| --- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| C1  | Đăng nhập Google và email, liên kết email                                                  | chưa (cần khoá Google và dịch vụ email của bạn)                                                                         |
| C2  | Hồ sơ: CCCD (quét QR) và người đi cùng; thẻ hạng thành viên và tiến độ                     | một phần (thẻ hạng và tiến độ xong; CCCD, người đi cùng là kê khai lưu trú của chỗ ở, đặt sân không dùng nên không làm) |
| C3  | Mã giảm giá của tôi: liệt kê cả mã hết hạn, đã tắt, hết lượt kèm nhãn trạng thái           | xong                                                                                                                    |
| C4  | Form đăng ký đối tác: email bắt buộc, chọn tỉnh/phường, token tra trạng thái               | xong                                                                                                                    |
| C5  | Form liên hệ nhận tệp đính kèm (pdf, ảnh, xlsx, doc ≤ 10MB), giới hạn 10 lần/phút          | xong (cần nhập mã biểu mẫu ở Cài đặt)                                                                                   |
| C6  | Bình luận bài viết                                                                         | xong                                                                                                                    |
| C7  | Popup cấu hình (tiêu đề, nút, chế độ hiển thị, tần suất)                                   | một phần (tiêu đề, nút, chế độ hiển thị, tần suất xong; màu, kích thước, gradient, icon không làm)                      |
| C8  | Xoá tài khoản: 365sport chặn đăng ký lại số đã xoá                                         | cần quyết                                                                                                               |
| C9  | OTP: giới hạn ngày, hiệu lực mã đăng ký 30 phút, đầu số, thông báo lỗi, một phiên duy nhất | một phần (giới hạn ngày, phiên đăng ký 30 phút xong; một phiên duy nhất không áp dụng vì token không trạng thái)        |

## Nhóm D: admin vận hành đặt sân

| #   | Điểm lệch                                                                                                      | Trạng thái                                                                                                                                           |
| --- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Xuất Excel: 13 cột kế toán, định dạng xlsx, xuất theo dòng đã chọn                                             | xong                                                                                                                                                 |
| D2  | Sửa đơn (tên, SĐT, đội, mô tả, phương thức thanh toán, trạng thái, khung giờ, dịch vụ), tạo lại link PayOS     | xong (sửa thông tin đơn; khung giờ, dịch vụ, thu tiền, PayOS đã có thao tác riêng)                                                                   |
| D3  | Nút "Vắng mặt" chỉ hiện khi giờ nhận sân sớm nhất đã qua (UI và backend)                                       | xong                                                                                                                                                 |
| D4  | Từ chối yêu cầu huỷ bắt buộc lý do; nút Huỷ chỉ hiện với đơn đã thanh toán                                     | xong                                                                                                                                                 |
| D5  | Nhận sân: ô nhập mã nhận sân; đổi giờ mặc định cho phép chênh giá                                              | xong (đã có nút Nhận sân bằng mã)                                                                                                                    |
| D6  | Danh sách đơn: cột Phát sinh, Phương thức; lọc theo phương thức, có dịch vụ, ngày tạo, số khung giờ, chi nhánh | xong                                                                                                                                                 |
| D7  | Đơn định kỳ: huỷ chuỗi xoá hẳn các buổi chưa diễn ra; form tạo thêm nhiều khung giờ, thanh toán, dịch vụ       | một phần (dịch vụ và thu tiền xong; huỷ chuỗi giữ cách huỷ theo chính sách hoàn tiền, không xoá hẳn, chủ ý; nhiều khung giờ trong một buổi chưa làm) |
| D8  | Hoá đơn: tải tệp lên (pdf, xml, ảnh ≤ 10MB); rating bắt buộc nội dung trả lời                                  | xong                                                                                                                                                 |
| D9  | Mô hình trạng thái hai trục (thanh toán và nhận/trả sân), lọc theo failed, hoàn tiền, đang ở                   | cần quyết                                                                                                                                            |
| D10 | Đối soát: cách tính doanh thu (đơn gói có cộng hay không)                                                      | cần quyết                                                                                                                                            |

## Nhóm E: admin quản lý

| #   | Điểm lệch                                                                                                                             | Trạng thái                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| E1  | Duyệt/từ chối đối tác chỉ khi đang chờ; dùng thử một lần; gửi email tài khoản; gửi lại tài khoản; từ chối tắt hoạt động               | một phần (quy tắc duyệt, dùng thử một lần, từ chối tắt hoạt động xong; email tài khoản chưa dùng MailService)           |
| E2  | Gói dịch vụ có hiệu lực: kiểm tra đủ các khoá tính năng (mã giảm giá, gói buổi, kho, bảng giá, doanh nghiệp, báo cáo, nhân viên, ...) | xong (chặn API theo tính năng gói trong SubscriptionGuard)                                                              |
| E3  | Hồ sơ đối tác chỉ vai trò toàn quyền xem và sửa                                                                                       | xong                                                                                                                    |
| E4  | Sân: phụ thu khách vượt ngưỡng, wifi, hotline, map_url, tags, video                                                                   | một phần (wifi, hotline, bản đồ, video xong; phụ thu khách không áp dụng vì đặt sân không có số khách; tags = tiện ích) |
| E5  | Khuyến mãi có ảnh; mã giảm giá khoá ô "giảm tối đa" khi loại là số tiền                                                               | xong                                                                                                                    |
| E6  | Khách hàng: sửa SĐT, xác thực SĐT, hồ sơ người chơi, cột no-show, gán hàng loạt mã giảm giá                                           | xong                                                                                                                    |
| E7  | Nhân viên: mã, chi nhánh, ngày vào làm, phòng ban, chức danh, giới tính, địa chỉ                                                      | một phần (mã, ngày vào làm, giới tính, địa chỉ xong; phòng ban, chức danh chờ E16)                                      |
| E8  | Phạm vi dữ liệu nhân viên áp cho mã giảm giá, khuyến mãi, gói buổi, kho, bảng giá, huấn luyện viên                                    | một phần (mã giảm giá, khuyến mãi xong; gói buổi, kho, bảng giá, huấn luyện viên chưa)                                  |
| E9  | Nhật ký: lọc ngày, chi tiết cũ/mới, tên module tiếng Việt                                                                             | một phần (lọc ngày, chi tiết, tên tiếng Việt xong; giá trị cũ chưa)                                                     |
| E10 | Kho: in QR, cột dự phòng, xuất Excel phiếu nhập/xuất/kiểm kê, ngày kiểm kê chỉnh được                                                 | xong                                                                                                                    |
| E11 | Cài đặt: gửi thử email; thông báo hàng loạt theo đơn hàng                                                                             | xong (gửi thử email, thông báo theo đơn; chưa thử với SMTP thật)                                                        |
| E12 | Form hồ sơ đối tác: giảm giá khách quen, thanh toán riêng (PayOS, `payment_method_preference`), chu kỳ thanh toán, ảnh CCCD, tạo/xoá  | xong                                                                                                                    |
| E13 | Trang đối tác tự xem gói dịch vụ (`MySubscription`)                                                                                   | xong (đã có ở trang Tài khoản của khu đối tác)                                                                          |
| E14 | Gói đối tác thiếu slug, giá landing, nổi bật, tính năng quảng cáo                                                                     | xong (#433)                                                                                                             |
| E15 | Khu quản lý cho đối tác và nhân viên của họ: mã giảm giá, khuyến mãi, kho, bảng giá, camera, nhân viên, vai trò, nhật ký              | xong (#435, #437, #439, #441, #443, #445)                                                                               |
| E16 | Module Nhân sự (phòng ban, chức danh, lương, chấm công, bảng lương)                                                                   | bỏ (người dùng quyết định không làm)                                                                                    |
| E17 | Phân quyền theo từng màn (365sport: view, view_any, create, update, delete, delete_any cho mỗi resource)                              | xong (#430): 65 màn hình × 6 quyền, vai trò cũ tự quy đổi                                                               |

## Nhóm F: việc chạy nền, thanh toán, tổng quan, tìm kiếm (rà ngày 18/12/2026)

Đọc mã hai phía, đối chiếu từng lệnh định kỳ, webhook, dashboard, tìm kiếm, bảng giá, thông báo.

### Khớp (không cần sửa)

| Phần                       | Kết luận                                                                                                                                                                                                                                                   |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Việc chạy nền              | Huỷ đơn quá hạn (trả lượt mã), nhắc nhận sân 2 giờ trước, nhắc sắp hết giờ, tự trả sân, dọn giữ chỗ và khoá giờ, xử lý gói đối tác hằng ngày (nhắc 30/7/3/1 ngày, báo hết hạn, link gia hạn)                                                               |
| Bảng giá nâng cao          | Cùng cách chọn bảng thắng, chặn hai bảng ngang hàng trùng ngày, làm tròn 1.000đ. Khác nhỏ: hai bảng cùng ưu tiên và phạm vi mà một bảng không có ngày bắt đầu, datgio cho bảng đó thua (365sport cho thắng), hiếm gặp vì cả hai chặn trường hợp ngang hàng |
| Báo cáo                    | Bảy loại báo cáo (doanh thu, đặt sân, khách, sân, lễ tân, tài chính, cuối ngày), gồm lấp đầy và giờ cao điểm                                                                                                                                               |
| FAQ, trang, menu, biểu mẫu | Các trường khớp; chỉ so ở mức trường, chưa so giao diện                                                                                                                                                                                                    |
| Camera (chức năng)         | Danh sách, thêm, sửa, xoá, xem trực tiếp, bản ghi, phát lại, cảnh báo, cài đặt Frigate, proxy media khớp từng endpoint                                                                                                                                     |

### Điểm lệch đã sửa

| #   | Điểm lệch                                                                                                                                                                    | Trạng thái  |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| F1  | Webhook chuyển khoản tự xác nhận mọi giao dịch đúng mã và số tiền; 365sport chỉ tự xác nhận khi đối tác chọn SePay và gói có `sepay_auto_confirm`, và số tài khoản phải khớp | xong (#484) |
| F2  | Ô khung giờ hiện "Trống", viền màu tô theo cả hàng khung giờ; cần hiện giá phải trả, viền màu chỉ ở ô đang giảm giá đúng ngày và giờ                                         | xong (#486) |
| F3  | Tổng quan thiếu kỳ 90 ngày, năm trước, khoảng ngày tùy chọn; thiếu xếp hạng sân và khách                                                                                     | xong (#488) |
| F4  | Thiếu thông báo khách: khoản phát sinh (cần trả, đã trả), thu đủ phần còn lại, tiền về sau khi đơn đã huỷ                                                                    | xong (#491) |
| F5  | Tìm kiếm không đánh dấu và không xếp sân đang khuyến mãi lên đầu                                                                                                             | xong (#493) |
| F6  | Tổng quan thiếu hoa hồng đối tác theo tháng                                                                                                                                  | xong (#495) |
| F7  | Không lọc được sân còn trống theo ngày và khoảng giờ                                                                                                                         | xong (#497) |

### Điểm lệch còn lại

| #   | Điểm lệch                                                                                                                               | Trạng thái                         |
| --- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| F8  | Camera: Frigate chỉ có một cấu hình chung (365sport mỗi đối tác một cấu hình); cảnh báo người lạ chưa gửi thông báo cho nhân viên cơ sở | tạm gác theo yêu cầu (18/12/2026)  |
| F9  | Lọc sân trống theo cả tháng hoặc nhiều ngày (`time_type=day`, `month` của API app 365sport)                                             | chưa làm (web 365sport không dùng) |
| F10 | Thông báo đẩy FCM cho khách vãng lai và khách đăng nhập (datgio chỉ có thông báo trong ứng dụng)                                        | chờ khoá Firebase                  |
| F11 | Thống kê biểu mẫu, bài viết, Google Analytics trên tổng quan                                                                            | chưa làm                           |
| F12 | Thông báo "thu đủ phần còn lại" và "khoản phát sinh đã trả" chưa có e2e riêng                                                           | chưa làm                           |
| F13 | Lưới giờ của cổng đối tác dùng API khác nên chưa hiện giá sau khuyến mãi và viền khung giảm giá                                         | chưa làm                           |

Datgio có thêm mà 365sport không có ở web (giữ nguyên): webhook Pay2S, ghi nhận khoản hoàn khi tiền về sau lúc đơn đã huỷ, kéo thả bố cục trang website trong admin.

## Chưa rà

SEO (chạy qua WordPress, ngoài phạm vi so với 365sport), Zalo ZNS (OTP thật, cần khoá), PayOS và SePay với khoá thật, CCCD khai báo lưu trú (chỉ cho lưu trú, không áp dụng cho đặt sân).
