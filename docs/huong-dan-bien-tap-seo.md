# Hướng dẫn biên tập viên: đăng bài chuẩn SEO

WordPress chỉ dùng để **viết bài** và **quản lý SEO**. Giao diện website, menu, trang sản phẩm…
do đội phát triển làm trên Next.js. Bài đăng trên WordPress xuất hiện trên website **ngay sau khi
bấm Đăng / Cập nhật** (không cần chờ hay xoá cache).

## Trước khi viết

1. **Chọn 1 từ khoá chính** (vd "chọn sofa phòng khách") — cụm người đọc thực sự gõ trên Google.
2. Kiểm tra chưa có bài nào trên website nhắm cùng từ khoá (tránh các bài tự cạnh tranh nhau).

## Khi soạn bài

| Mục              | Cách làm                                                              | Vì sao                                                                     |
| ---------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Tiêu đề bài      | Rõ ràng, chứa từ khoá, ~50–60 ký tự                                   | Là H1 của trang                                                            |
| Đường dẫn (slug) | Ngắn, không dấu, chứa từ khoá: `chon-sofa-phong-khach`                | Đặt đúng **trước khi đăng**; đổi sau vẫn tự chuyển hướng nhưng nên hạn chế |
| Đoạn mở đầu      | Nhắc từ khoá trong 1–2 câu đầu                                        | Google và người đọc hiểu ngay chủ đề                                       |
| Tiêu đề phụ      | Chia bài bằng **H2**, ý nhỏ dùng **H3**. Không dùng H1 trong nội dung | Website tự tạo **mục lục** từ H2/H3                                        |
| Độ dài           | ≥ 300 từ, ưu tiên đầy đủ hơn dài dòng                                 |                                                                            |
| Liên kết nội bộ  | Ít nhất 1–3 link tới bài liên quan trên website                       | Giúp Google hiểu cấu trúc và giữ người đọc                                 |
| Ảnh trong bài    | Điền **Văn bản thay thế (alt)** mô tả ảnh                             | Truy cập & tìm kiếm hình ảnh                                               |
| Ảnh đại diện     | Bắt buộc, **rộng ≥ 1200px**, có alt                                   | Hiện khi chia sẻ Facebook/Zalo và Google Discover                          |
| Chuyên mục       | Chọn 1 chuyên mục chính (hộp SEO → _Make primary_)                    | Quyết định breadcrumb và "Bài viết liên quan"                              |
| Thẻ              | 2–5 thẻ có ý nghĩa, dùng lại thẻ có sẵn                               |                                                                            |
| Đoạn trích       | Viết 1–2 câu tóm tắt                                                  | Hiện trên thẻ bài ở trang Blog và RSS                                      |

## Hộp SEO (Yoast / Rank Math) ở cuối trang soạn bài

1. **Từ khoá chính** (Focus keyphrase): nhập từ khoá đã chọn.
2. **SEO title**: 30–60 ký tự, chứa từ khoá, có thể khác tiêu đề bài (vd thêm năm, con số).
3. **Meta description**: 120–160 ký tự, tóm tắt lợi ích + lời mời đọc. Không bỏ trống.
4. **Nâng cao** (Advanced):
   - _Cho phép hiển thị trên kết quả tìm kiếm_ → **Không** chỉ cho bài nội bộ / bài tạm (bài sẽ bị
     loại khỏi Google và sitemap).
   - _Canonical URL_: để trống (website tự đặt đúng). Chỉ điền khi bài sao chép từ nguồn khác.
   - _Breadcrumb title_: tên ngắn hiện trên breadcrumb nếu tiêu đề quá dài.
5. **Mạng xã hội**: có thể đặt tiêu đề/ảnh riêng khi chia sẻ.

## Xem trước & đăng

- Bấm **Xem trước**: mở bản nháp trên website thật (chỉ người có link xem được, không bị Google
  index). Bấm _Thoát xem trước_ trên dải vàng để quay lại chế độ bình thường.
- **Đăng** hoặc **Lên lịch**: bài hẹn giờ tự xuất hiện đúng giờ.
- Sau khi đăng, vào **Admin website → Kiểm tra SEO** (`/admin/seo/`) để xem điểm và các mục cần sửa.

## Sửa, đổi đường dẫn, gỡ bài

- **Sửa nội dung / SEO**: bấm _Cập nhật_ — website cập nhật ngay.
- **Đổi slug** bài đã đăng: đường dẫn cũ tự chuyển hướng 301 sang đường dẫn mới.
- **Gỡ bài**: đưa vào Thùng rác → trang trả 404. Nếu bài từng có nhiều lượt truy cập, nên tạo
  **chuyển hướng** (Yoast Premium → Redirects, Rank Math → Redirections, hoặc plugin Redirection)
  tới bài thay thế gần nhất thay vì để 404.

## SEO cho trang của website (không phải bài viết)

Trang chủ, trang Blog, trang sản phẩm… do Next.js dựng nhưng SEO quản lý trong WordPress:

1. Menu **SEO trang** → _Thêm SEO trang_.
2. Tiêu đề: tên dễ nhận biết (vd "Trang chủ").
3. **Đường dẫn trên website Next.js**: `/` cho trang chủ, `/blog/` cho trang Blog, `/san-pham/`…
   (đường dẫn phải đã tồn tại trên website — trang _Kiểm tra SEO_ sẽ cảnh báo nếu sai).
4. Điền hộp SEO như với bài viết (title, description, ảnh mạng xã hội, cho phép index…).
5. _Đăng_. Website dùng SEO này ngay.

**Rank Math chấm điểm trang Next.js:** khi mở một SEO trang, WordPress tự tải **nội dung thật**
của trang trên website (dòng trạng thái dưới ô đường dẫn ghi "Rank Math đang chấm điểm nội dung
thật của … (N từ)"). Điểm Rank Math và các mục như số từ, từ khoá trong nội dung / tiêu đề phụ,
ảnh có alt, link nội bộ đều tính trên trang đó. Sau khi đội phát triển sửa nội dung trang, bấm
**Tải lại nội dung trang để chấm điểm**. Nội dung trang nghiệp vụ do đội phát triển sửa trong
Next.js — gửi họ các mục Rank Math báo chưa đạt.

Công cụ **Rank Math → SEO Analysis** cũng phân tích domain website (không phải domain CMS); công
cụ này cần website đã public trên Internet.

## Thiết lập chung (quản trị viên)

| Ở đâu                                                 | Thiết lập                                                                                                 |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Cài đặt → Tổng quan                                   | **Tên site** = tên thương hiệu (plugin SEO ghép vào cuối title) · Múi giờ: Hồ Chí Minh                    |
| Cài đặt → Đọc                                         | Số bài mỗi trang (trang Blog dùng số này) · **Không** tick "Ngăn chặn công cụ tìm kiếm" trên website thật |
| Cài đặt → Đường dẫn tĩnh                              | Tuỳ chỉnh `/blog/%postname%/` · Tiền tố chuyên mục `blog/category` · Tiền tố thẻ `blog/tag`               |
| Yoast → Cài đặt → Site representation                 | Tổ chức, logo, mạng xã hội (dùng cho schema toàn website)                                                 |
| Yoast → Cài đặt → Site connections                    | Mã xác minh Google, Bing, Yandex, Baidu, Pinterest                                                        |
| Yoast → Cài đặt → Categories & tags / Author archives | Bật/tắt index trang chuyên mục, thẻ, tác giả                                                              |
| Yoast → Cài đặt → Templates                           | Sửa mẫu title tiếng Việt (vd "%%term_title%% %%sep%% %%sitename%%" thay cho "… Archives")                 |
| Rank Math → Setup Wizard                              | Hoàn tất (kết nối tài khoản miễn phí hoặc _Skip_) — chưa xong thì Rank Math không chạy                    |
| Rank Math → General → Others                          | Bật **Headless CMS Support** (nếu dùng Rank Math)                                                         |
