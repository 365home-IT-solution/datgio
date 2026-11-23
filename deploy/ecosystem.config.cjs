/**
 * PM2 cho bản chạy từ gói build sẵn (xem scripts/deploy-bundle.sh và README, mục "Triển khai lên VPS").
 * Cấu trúc trên VPS: <APP_DIR>/current → releases/<mã commit>/{web,backend}, <APP_DIR>/shared/{web.env,backend.env}.
 *
 * Biến môi trường khi chạy `pm2 start`:
 * - APP_DIR:  thư mục triển khai (mặc định ~/apps/365home-test)
 * - APP_NAME: tiền tố tên tiến trình PM2 (mặc định 365home-test; production dùng 365home-prod)
 * - WEB_PORT: cổng Next.js (mặc định 3000); mỗi môi trường trên cùng VPS một cổng riêng
 * - NODE_BIN: đường dẫn Node cần dùng (vd Node 24 cài bằng nvm) nếu khác Node mặc định của VPS
 */
const name = process.env.APP_NAME || "365home-test";
const webPort = process.env.WEB_PORT || "3000";
const dir = process.env.APP_DIR || `${process.env.HOME}/apps/365home-test`;
const interpreter = process.env.NODE_BIN ? { interpreter: process.env.NODE_BIN } : {};

module.exports = {
  apps: [
    {
      name: `${name}-api`,
      cwd: `${dir}/current/backend`,
      script: "dist/main.js",
      ...interpreter,
      env: { NODE_ENV: "production" },
      max_memory_restart: "512M",
      kill_timeout: 10000,
    },
    {
      name: `${name}-worker`,
      cwd: `${dir}/current/backend`,
      script: "dist/worker.js",
      ...interpreter,
      env: { NODE_ENV: "production" },
      max_memory_restart: "768M",
      // Chờ ảnh đang nén xong rồi mới tắt
      kill_timeout: 30000,
    },
    {
      name: `${name}-web`,
      cwd: `${dir}/current/web`,
      script: "server.js",
      ...interpreter,
      // server.js của bản standalone không tự đọc file .env, nên nạp bằng Node
      node_args: `--env-file=${dir}/shared/web.env`,
      env: { NODE_ENV: "production", PORT: webPort, HOSTNAME: "127.0.0.1" },
      max_memory_restart: "1G",
      kill_timeout: 10000,
    },
  ],
};
