---
paths:
  - "src/**"
---

# Quy tắc thiết kế giao diện

## Không dùng chấm tròn trang trí (dot)

- **Không thêm chấm nhỏ** (badge chấm, chấm trạng thái, chấm "có thay đổi", chấm thông báo) lên nút, icon,
  tab hay bất kỳ phần tử nào, kể cả khi muốn báo trạng thái "đã chọn" hoặc "có dữ liệu".
- Muốn thể hiện trạng thái thì dùng cách khác, rõ hơn: đổi màu chữ hoặc nền, gạch chân, viền, hoặc hiện
  giá trị đã chọn bằng chữ (vd tên khu vực trong ô tìm kiếm).
- Trạng thái cho người dùng đọc màn hình đặt trong `aria-label` hoặc `aria-pressed`, không cần phần tử chấm.
- **Ngoại lệ duy nhất:** hàng chấm chỉ vị trí ảnh trong carousel ảnh chỗ ở (thẻ kết quả tìm kiếm,
  `ListingPhotos` với `indicator="dots"`), theo giao diện mẫu. Không dùng chấm cho mục đích khác.
- Cách nhận biết vi phạm: phần tử `size-1.5`/`size-2`/`size-2.5` có `rounded-full` và `bg-*` đặt `absolute`
  ở góc của một nút hoặc icon. Gặp thì xoá, không sửa lại thành chấm khác.

## Dùng component có sẵn

- Nút bấm dùng `Button`, nhóm chọn một dùng `ToggleGroup` (từ `src/components/ui/`), ghi đè kiểu bằng
  `className`. Không tự viết `<button>` thường nếu đã có component phù hợp.
- Màu lấy từ token (`primary`, `muted`, `accent`...), không viết cứng mã màu. Màu chủ đạo của cả website,
  khu đối tác và khu admin là xanh teal của logo (`--primary`).

## Khu quản lý (admin, đối tác)

- **Admin** theo giao diện dashboard mẫu (đã chốt): nền xám ấm, sidebar thẻ bo tròn bên trái (mục đang mở là
  nút viên thuốc đen), thanh trên có nút Thêm phòng + menu tài khoản, nội dung là thẻ bo 24–28px nền xám
  nhạt; điện thoại ẩn sidebar, dùng thanh điều hướng dưới cùng. Trang tổng quan: thẻ số liệu, phễu tình
  trạng phòng, ba khối phòng mới / cần xử lý / lối tắt.
- **Đối tác** vẫn theo Airbnb Host: header có logo, tab ở giữa (trang đang mở gạch chân), menu tài khoản
  bên phải; điện thoại có thanh điều hướng dưới cùng. Không dùng sidebar.
- Đầu trang admin dùng `AdminPageHeader` (`src/features/admin/components/page-header.tsx`): tiêu đề lớn,
  mô tả xám, nút thao tác bên phải. Thẻ bo 16px, viền nhạt, không đổ bóng, không nền gradient.
- **Trang danh sách của admin** (đặt phòng, phòng, chi nhánh) theo giao diện mẫu, dùng khối dựng chung trong
  `src/features/admin/components/list-ui.tsx`: tiêu đề lớn nằm ở thanh trên (`AdminTopbar`), rồi thẻ trắng
  `StageStrip` (thẻ trạng thái có số lớn, thẻ đang lọc viền đen), rồi thẻ trắng `ListCard` gồm thanh lọc và
  bảng nhiều cột (`TableHead`, `TableRow`) có ảnh/chữ cái đầu, nhãn trạng thái dạng viên thuốc. Điện thoại
  chỉ giữ ô đầu và ô trạng thái. Không dùng `AdminPageHeader` ở các trang này.
- Trang tổng quan admin: thẻ trắng bo 24px trên nền xám, số liệu doanh thu và đặt phòng theo kỳ.
- Trang đăng nhập (khách, admin) dùng chung kiểu thẻ đăng nhập: ô nhập nhãn nổi (`FloatingField`), nút cao
  48px bo 12px.
