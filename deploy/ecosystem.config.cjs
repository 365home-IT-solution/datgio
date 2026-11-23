/**
 * PM2 cho bản chạy từ gói build sẵn (xem scripts/deploy-bundle.sh và README, mục "Triển khai lên VPS").
 * Cấu trúc trên VPS: <APP_DIR>/current → releases/<mã commit>/{web,backend}, <APP_DIR>/shared/{web.env,backend.env}.
 *
 * Biến môi trường khi chạy `pm2 start`:
 * - APP_DIR:  thư mục triển khai (mặc định ~/apps/365home-test)
 * - NODE_BIN: đường dẫn Node cần dùng (vd Node 24 cài bằng nvm) nếu khác Node mặc định của VPS
 */
const dir = process.env.APP_DIR || `${process.env.HOME}/apps/365home-test`;
const interpreter = process.env.NODE_BIN ? { interpreter: process.env.NODE_BIN } : {};

module.exports = {
  apps: [
    {
      name: "365home-test-api",
      cwd: `${dir}/current/backend`,
      script: "dist/main.js",
      ...interpreter,
      env: { NODE_ENV: "production" },
      max_memory_restart: "512M",
      kill_timeout: 10000,
    },
    {
      name: "365home-test-worker",
      cwd: `${dir}/current/backend`,
      script: "dist/worker.js",
      ...interpreter,
      env: { NODE_ENV: "production" },
      max_memory_restart: "768M",
      // Chờ ảnh đang nén xong rồi mới tắt
      kill_timeout: 30000,
    },
    {
      name: "365home-test-web",
      cwd: `${dir}/current/web`,
      script: "server.js",
      ...interpreter,
      // server.js của bản standalone không tự đọc file .env, nên nạp bằng Node
      node_args: `--env-file=${dir}/shared/web.env`,
      env: { NODE_ENV: "production", PORT: "3000", HOSTNAME: "127.0.0.1" },
      max_memory_restart: "1G",
      kill_timeout: 10000,
    },
  ],
};
