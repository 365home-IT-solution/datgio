// Trỏ git sang .githooks/ sau `npm install`. Bỏ qua khi không có .git (vd: build trên CI/Docker).
import { execSync } from "node:child_process";
import { existsSync } from "node:fs";

if (existsSync(".git") && existsSync(".githooks")) {
  execSync("git config core.hooksPath .githooks", { stdio: "inherit" });
}
