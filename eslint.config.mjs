import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Backend NestJS có cấu hình lint riêng (backend/eslint.config.mjs)
    "backend/**",
    // WordPress chạy trên máy (docs/wordpress-local.md): mã tải về, không thuộc dự án
    "wordpress/local/**",
  ]),
]);

export default eslintConfig;
