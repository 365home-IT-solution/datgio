/**
 * Bỏ dấu tiếng Việt và chữ hoa để so khớp khi tìm kiếm ("Đà Nẵng" khớp "da nang").
 * `đ`/`Đ` không tách được bằng NFD nên đổi riêng.
 */
export function foldText(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}
