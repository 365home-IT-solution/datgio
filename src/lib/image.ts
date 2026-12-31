/** Host ảnh của chính dự án (media.datgio.vn...), khớp `remotePatterns` trong `next.config.ts` */
const OWN_IMAGE_HOST = /^https:\/\/([a-z0-9-]+\.)*datgio\.vn\//i;

/**
 * Ảnh này có cho Next.js tối ưu (thu nhỏ, đổi WebP) được không. Ảnh từ host khác (vd `http://localhost:4000/media` lúc
 * chạy ở máy) thì dùng nguyên file (`unoptimized`), vì host đó không có trong `remotePatterns`.
 */
export const canOptimizeImage = (src: string): boolean => OWN_IMAGE_HOST.test(src);
