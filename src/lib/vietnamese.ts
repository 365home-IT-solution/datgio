/**
 * Bỏ dấu tiếng Việt và đưa về chữ thường để so sánh không phân biệt dấu: "Đà Nẵng" và "da nang" khớp nhau.
 * Dùng cho ô tìm kiếm trong danh sách xổ xuống (tỉnh, phường). `\p{M}` là mọi dấu phụ (thanh, mũ, móc) sau khi
 * tách bằng NFD; "đ" không tách được nên đổi riêng.
 */
export function foldVietnamese(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase();
}
