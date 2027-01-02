import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // Script Node thuần chạy trên VPS (không qua trình biên dịch TypeScript)
    files: ["scripts/**/*.mjs"],
    languageOptions: {
      globals: {
        ...Object.fromEntries(
          [
            "AbortSignal",
            "Blob",
            "Buffer",
            "console",
            "fetch",
            "FormData",
            "process",
            "setTimeout",
            "URL",
            "URLSearchParams",
          ].map((name) => [name, "readonly"]),
        ),
        // Đoạn code chạy trong trình duyệt (page.evaluate) của site-crawl
        document: "readonly",
        getComputedStyle: "readonly",
      },
    },
  },
);
